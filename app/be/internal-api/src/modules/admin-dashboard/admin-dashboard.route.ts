import { Router } from "express";
import { Op } from "sequelize";
import { ROLES } from "@mis/shared-types";
import {
  Account,
  BookingRoom,
  Certificate,
  Course,
  Participant,
  RequestForm,
  Room,
  RoomReservation,
  SecurityAccessLog,
  SecurityAccessLogArchive,
  StudentMasterProfile,
  Training,
  TrainingSession,
  TrainingTrainerAssignment,
  TrainerProfile,
} from "../../database/models";
import { authorizeActiveRole } from "../../middlewares/authorize.middleware";
import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";

export const adminDashboardRouter = Router();

const HOUR = 60 * 60 * 1000;
const JAKARTA_OFFSET = 7 * HOUR;
const ACTIVE_TRAINING_STATUSES = ["SCHEDULED", "ONGOING"] as const;

function monthRange(year: number, monthIndex: number) {
  return {
    start: new Date(Date.UTC(year, monthIndex, 1) - JAKARTA_OFFSET),
    end: new Date(Date.UTC(year, monthIndex + 1, 1) - JAKARTA_OFFSET),
  };
}

function currentJakartaMonth(now: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "numeric",
  }).formatToParts(now);
  return {
    year: Number(parts.find((part) => part.type === "year")?.value),
    monthIndex: Number(parts.find((part) => part.type === "month")?.value) - 1,
  };
}

function validYear(value: unknown, fallback: number): number | null {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^\d{4}$/.test(value)) return null;
  const year = Number(value);
  return year >= 2000 && year <= 2100 ? year : null;
}

function sessionDateLabel(value: Date) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(value);
}

adminDashboardRouter.get(
  "/",
  authorizeActiveRole(ROLES.ADMIN),
  authorizedBusinessHandler({ roles: [ROLES.ADMIN] }, async (_auth, req, res) => {
    const now = new Date();
    const current = currentJakartaMonth(now);
    const year = validYear(req.query.year, current.year);
    if (!year) return res.status(400).json({ message: "Invalid year" });

    const currentRange = monthRange(current.year, current.monthIndex);
    const currentMonthStartDate = `${current.year}-${String(current.monthIndex + 1).padStart(2, "0")}-01`;
    const nextMonthDate = new Date(Date.UTC(current.year, current.monthIndex + 1, 1));
    const currentMonthEndDate = `${nextMonthDate.getUTCFullYear()}-${String(nextMonthDate.getUTCMonth() + 1).padStart(2, "0")}-01`;
    const previousRange = monthRange(
      current.monthIndex === 0 ? current.year - 1 : current.year,
      (current.monthIndex + 11) % 12,
    );
    const selectedYearStart = monthRange(year, 0).start;
    const selectedYearEnd = monthRange(year, 11).end;

    const [
      managedStudentCount,
      newStudentThisMonth,
      roomReservationsThisMonth,
      completedTrainingRows,
      certificatesThisMonth,
      certificatesPreviousMonth,
      waitingRequests,
      activeStudentProfiles,
      activeTrainings,
      runningTrainingRows,
    ] = await Promise.all([
      StudentMasterProfile.count({ where: { portal_enabled: true } }),
      StudentMasterProfile.count({
        where: { portal_enabled: true, created_at: { [Op.gte]: currentRange.start, [Op.lt]: currentRange.end } },
      }),
      RoomReservation.count({
        where: { status: "BOOKED", booking_date: { [Op.gte]: currentMonthStartDate, [Op.lt]: currentMonthEndDate } },
      }),
      Training.findAll({
        where: { status: "COMPLETED" },
        attributes: ["id"],
        include: [{ model: TrainingSession, as: "sessions", attributes: ["ends_at"], required: true }],
      }),
      Certificate.count({ where: { publish_date: { [Op.ne]: null }, created_at: { [Op.gte]: currentRange.start, [Op.lt]: currentRange.end } } }),
      Certificate.count({ where: { publish_date: { [Op.ne]: null }, created_at: { [Op.gte]: previousRange.start, [Op.lt]: previousRange.end } } }),
      RequestForm.findAll({
        where: { status: "WAITING" },
        attributes: ["id", "request_form_number", "training_title", "account_id", "created_at"],
        include: [{ model: Account, as: "account", attributes: ["name"], required: false }],
        order: [["created_at", "ASC"]],
        limit: 5,
      }),
      StudentMasterProfile.findAll({ where: { portal_enabled: true }, attributes: ["id", "name", "email", "account_id", "keycloak_subject"], raw: true }),
      Training.findAll({ where: { status: { [Op.in]: ACTIVE_TRAINING_STATUSES } }, attributes: ["account_id"], raw: true }),
      Training.findAll({
        where: { status: "ONGOING" },
        attributes: ["id", "class_code", "class_code_year", "name", "training_type", "expected_students"],
        include: [
          { model: Course, as: "course", attributes: ["name"], required: false },
          { model: TrainingSession, as: "sessions", attributes: ["id", "starts_at"], required: false, include: [{ model: BookingRoom, as: "roomBookings", attributes: ["room_id"], required: false, include: [{ model: Room, as: "room", attributes: ["name"], required: false }] }] },
          { model: TrainingTrainerAssignment, as: "trainerAssignments", where: { ended_at: null }, required: false, include: [{ model: TrainerProfile, as: "trainerProfile", attributes: ["name"], required: false }] },
        ],
        order: [["class_code", "ASC"]],
        limit: 6,
      }),
    ]);

    const lastCompletionByTraining = new Map<string, Date>();
    for (const training of completedTrainingRows) {
      const sessions = training.get("sessions") as TrainingSession[];
      const lastSession = sessions.reduce<Date | null>((latest, session) =>
        !latest || session.ends_at > latest ? session.ends_at : latest, null);
      if (lastSession) lastCompletionByTraining.set(training.id, lastSession);
    }
    const completedThisMonth = [...lastCompletionByTraining.values()].filter((date) => date >= currentRange.start && date < currentRange.end).length;
    const completedPreviousMonth = [...lastCompletionByTraining.values()].filter((date) => date >= previousRange.start && date < previousRange.end).length;

    const trainingRoomSessionIds = await TrainingSession.findAll({
      where: { starts_at: { [Op.gte]: currentRange.start, [Op.lt]: currentRange.end } },
      attributes: ["id"],
      include: [
        { model: Training, as: "training", attributes: ["id"], where: { status: { [Op.ne]: "CANCELLED" } }, required: true },
        { model: BookingRoom, as: "roomBookings", attributes: ["id"], required: true },
      ],
    });
    const trainingRoomBookingCount = trainingRoomSessionIds.reduce(
      (total, session) => total + (session.get("roomBookings") as BookingRoom[]).length,
      0,
    );

    const profileSubjects = activeStudentProfiles.map((profile) => profile.keycloak_subject);
    const loginEvents = profileSubjects.length
      ? await Promise.all([
          SecurityAccessLog.findAll({
            where: { actor_subject: { [Op.in]: profileSubjects }, event_type: "LOGIN", outcome: "SUCCESS", occurred_at: { [Op.gte]: selectedYearStart, [Op.lt]: selectedYearEnd } },
            attributes: ["actor_subject", "occurred_at"], raw: true,
          }),
          SecurityAccessLogArchive.findAll({
            where: { actor_subject: { [Op.in]: profileSubjects }, event_type: "LOGIN", outcome: "SUCCESS", occurred_at: { [Op.gte]: selectedYearStart, [Op.lt]: selectedYearEnd } },
            attributes: ["actor_subject", "occurred_at"], raw: true,
          }),
        ])
      : [[], []];
    const studentsBySubject = new Set(profileSubjects);
    const monthlyActiveSubjects = Array.from({ length: 12 }, () => new Set<string>());
    for (const event of loginEvents.flat()) {
      if (!event.actor_subject || !studentsBySubject.has(event.actor_subject)) continue;
      const date = new Date(event.occurred_at);
      const month = Number(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jakarta", month: "numeric" }).format(date)) - 1;
      if (month >= 0 && month < 12) monthlyActiveSubjects[month].add(event.actor_subject);
    }

    const activeTrainingAccountIds = new Set(activeTrainings.map((training) => training.account_id));
    const studentsWithoutTraining = activeStudentProfiles
      .filter((student) => !activeTrainingAccountIds.has(student.account_id))
      .slice(0, 5)
      .map((student) => ({ id: student.id, name: student.name, email: student.email }));

    const trainingIds = runningTrainingRows.map((training) => training.id);
    const participantRows = trainingIds.length
      ? await Participant.findAll({ where: { training_id: { [Op.in]: trainingIds } }, attributes: ["training_id"], raw: true })
      : [];
    const runningTrainings = runningTrainingRows.map((training) => {
      const sessions = (training.get("sessions") as TrainingSession[]).slice().sort((a, b) => a.starts_at.getTime() - b.starts_at.getTime());
      const dates = [...new Set(sessions.map((session) => sessionDateLabel(session.starts_at)))];
      const room = sessions.flatMap((session) => (session.get("roomBookings") as BookingRoom[]).map((booking) => booking.get("room") as Room | null)).find(Boolean);
      const trainerAssignment = (training.get("trainerAssignments") as TrainingTrainerAssignment[])[0];
      const trainer = trainerAssignment?.get("trainerProfile") as TrainerProfile | null | undefined;
      const course = training.get("course") as Course | null;
      return {
        id: training.id,
        code: `${training.class_code} / ${training.class_code_year}`,
        courseName: course?.name ?? training.name,
        trainerName: trainer?.name ?? "-",
        type: training.training_type,
        sessionDates: dates,
        sessionCount: sessions.length,
        roomName: room?.name ?? "-",
        participantCount: participantRows.filter((participant) => participant.training_id === training.id).length,
        status: training.status,
      };
    });

    return res.json({
      year,
      metrics: {
        managedStudents: managedStudentCount,
        newStudentsThisMonth: newStudentThisMonth,
        roomBooked: roomReservationsThisMonth + trainingRoomBookingCount,
        finishedTraining: completedThisMonth,
        finishedTrainingChange: completedThisMonth - completedPreviousMonth,
        certificatesGenerated: certificatesThisMonth,
        certificatesGeneratedChange: certificatesThisMonth - certificatesPreviousMonth,
      },
      monthlyActiveStudents: monthlyActiveSubjects.map((subjects) => subjects.size),
      needsAction: {
        trainingRequests: waitingRequests.map((form) => ({
          id: form.id,
          requestFormNumber: form.request_form_number,
          title: form.training_title ?? form.request_form_number,
          accountName: (form.get("account") as Account | null)?.name ?? "Account",
        })),
        studentsWithoutTraining,
      },
      runningTrainings,
    });
  }),
);
