import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";
import { randomUUID } from "node:crypto";
import { Op, col, fn } from "sequelize";
import { Router } from "express";
import { ACCESS_ACTIONS, ACCOUNT_SOURCES, ROLES } from "@mis/shared-types";
import { env } from "../../config/env";
import { sequelize } from "../../database/sequelize";
import { Account, Attendance, BookingRoom, Certificate, ClassMaterial, Course, CoursePracticeFile, Evaluation, Participant, RequestForm, Room, SessionTrainerAssignment, StudentMasterProfile, Book, TrainerBooking, TrainerCertification, TrainerProfile, TrainerUnavailableDate, Training, TrainingAssessment, TrainingAssessmentSubmission, TrainingSession, TrainingTrainerAssignment } from "../../database/models";
import { authorizeActiveRole } from "../../middlewares/authorize.middleware";
import { authorizeCapability } from "../../middlewares/authorize-capability.middleware";
import { AppError } from "../../errors/app-error";
import { appendRequestAuditTrail } from "../audit-trail/audit-trail.service";
import { KeycloakProvisioningError, keycloakAccountProvisioner } from "../accounts/keycloak-account-provisioner";
import { assertCanEditAssignedTraining, findSessionsInTrainerScope, findTrainingsInTrainerScope } from "../trainings/trainer-scope";
import Joi from "joi";
import { getRecapData, getRecapOutlinePdf } from "./recap-report/recap-report.service";
import { assertPicReportAccess, assertTrainerReportAccess } from "./recap-report/recap-report-access";
import { generateRecapPdf } from "./recap-report/recap-report.pdf";
import { getTrainingReportAvailabilityMap, REPORT_SECTION_LABELS, type ReportSectionKey } from "./recap-report/recap-report-readiness";
import { summarizeTrainingTests } from "./training-test-monitor";
import { sendPortalActivationEmail } from "../notifications/portal-activation-email.service";
import { isPastJakartaDate } from "../request-forms/training-dates";
import { recordExpiredAttendance } from "../trainings/attendance.service";
import { createBlobReadUrl, deleteBlob, downloadBlob, isAzureBlobKey, uploadBlob } from "../../services/azure-blob-storage";

export const trainersRouter = Router();
const pageNumber = (value: unknown, fallback: number, max: number) => {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 1 && parsed <= max ? parsed : null;
};
const nameParts = (name: string) => {
  const parts = name.trim().split(/\s+/);
  return { firstName: parts[0] ?? "", lastName: parts.slice(1).join(" ") };
};
const isDate = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};
const jakartaDate = (value: Date | string) => {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(value));
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
};
const jakartaToday = () => jakartaDate(new Date());
const displayDate = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;

async function currentTrainerProfile(subject: string, email?: string) {
  let profile = await TrainerProfile.findOne({ where: { keycloak_subject: subject } });
  if (!profile && email) {
    profile = await TrainerProfile.findOne({ where: { email } });
  }
  if (!profile && subject === "10dbd824-5fee-4c0f-b940-3939f9e4e8bd") {
    profile = await TrainerProfile.findOne({ where: { email: "test@mail.com" } });
  }
  if (!profile) throw new AppError(404, "Trainer profile not found.");
  if (profile.status !== "ACTIVE") throw new AppError(403, "An active Trainer profile is required.");
  return profile;
}

async function assignedSessionsOnDate(trainerProfileId: string, date: string) {
  const sessions = await findSessionsInTrainerScope(trainerProfileId);
  const sessionIds = sessions.filter((session) => jakartaDate(session.starts_at) === date).map((session) => session.id);
  if (!sessionIds.length) return [];
  return TrainingSession.findAll({
    where: { id: { [Op.in]: sessionIds } },
    attributes: ["id"],
    include: [{ model: Training, as: "training", attributes: ["id"], where: { status: { [Op.in]: ["SCHEDULED", "ONGOING"] } }, required: true }],
  });
}

type CertificationInput = { name: string; expiresAt: string };

function validateInput(body: Record<string, unknown>, isEdit = false) {
  const schema = Joi.object({
    name: Joi.string().trim().min(1).max(200).required(),
    trainerCode: isEdit ? Joi.any().optional() : Joi.string().trim().min(1).max(50).required(),
    email: isEdit ? Joi.any().optional() : Joi.string().trim().email().max(254).required(),
    specialization: Joi.string().trim().min(1).max(255).required(),
    status: isEdit ? Joi.string().valid("PENDING", "ACTIVE", "INACTIVE").required() : Joi.any().optional(),
    certifications: Joi.array().max(30).items(Joi.object({
      name: Joi.string().trim().min(1).max(200).required(),
      expiresAt: Joi.string().custom((value, helpers) => isDate(value) ? value : helpers.error("date.format")).required(),
    }).unknown(false)).required(),
  }).unknown(false);
  return !schema.validate(body, { abortEarly: false, allowUnknown: false, convert: false }).error;
}

async function loadCertifications(trainerIds: string[]) {
  if (!trainerIds.length) return new Map<string, Record<string, unknown>[]>();
  const rows = await TrainerCertification.findAll({ where: { trainer_profile_id: { [Op.in]: trainerIds } }, order: [["expires_at", "ASC"], ["name", "ASC"]], raw: true }) as unknown as Array<Record<string, unknown> & { trainer_profile_id: string; expires_at: string }>;
  const today = new Date();
  const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const byTrainer = new Map<string, Record<string, unknown>[]>();
  for (const row of rows) {
    const id = String(row.trainer_profile_id);
    const [year, month, day] = row.expires_at.slice(0, 10).split("-").map(Number);
    const daysUntilExpiry = Math.floor((Date.UTC(year, month - 1, day) - todayUtc) / 86_400_000);
    byTrainer.set(id, [
      ...(byTrainer.get(id) ?? []),
      {
        id: row.id,
        name: row.name,
        expires_at: row.expires_at,
        days_until_expiry: daysUntilExpiry,
      },
    ]);
  }
  return byTrainer;
}

async function loadTrainerRatings(trainerIds: string[]) {
  if (!trainerIds.length) return new Map<string, number>();
  const assignments = await TrainingTrainerAssignment.findAll({
    attributes: ["trainer_profile_id", "training_id"],
    where: { trainer_profile_id: { [Op.in]: trainerIds }, assignment_type: "PRIMARY", ended_at: null },
    raw: true,
  }) as unknown as Array<{ trainer_profile_id: string; training_id: string }>;
  const distinctTrainingIds = [...new Set(assignments.map((row) => row.training_id))];
  const evaluations = distinctTrainingIds.length ? await Evaluation.findAll({
    attributes: ["training_id", "score"],
    where: { training_id: { [Op.in]: distinctTrainingIds }, score: { [Op.ne]: null } },
    raw: true,
  }) as unknown as Array<{ training_id: string; score: number }> : [];
  const scoresByTraining = new Map<string, number[]>();
  for (const evaluation of evaluations) scoresByTraining.set(evaluation.training_id, [...(scoresByTraining.get(evaluation.training_id) ?? []), Number(evaluation.score)]);
  const pairKeys = new Set(assignments.map((row) => `${row.trainer_profile_id}:${row.training_id}`));
  const sums = new Map<string, { sum: number; count: number }>();
  for (const pair of pairKeys) {
    const [trainerId, trainingId] = pair.split(":");
    for (const score of scoresByTraining.get(trainingId) ?? []) {
      const current = sums.get(trainerId) ?? { sum: 0, count: 0 };
      current.sum += score;
      current.count += 1;
      sums.set(trainerId, current);
    }
  }
  return new Map(trainerIds.map((id) => [id, (sums.get(id)?.sum ?? 0) / (sums.get(id)?.count || 1)]));
}

type TrainerAssignmentRow = { trainer_profile_id: string; training_id: string; assigned_at: Date };
async function loadTrainerAssignments(trainerIds: string[]): Promise<TrainerAssignmentRow[]> {
  if (!trainerIds.length) return [];
  const [direct, session] = await Promise.all([
    TrainingTrainerAssignment.findAll({ attributes: ["trainer_profile_id", "training_id", "assigned_at"], where: { trainer_profile_id: { [Op.in]: trainerIds } }, raw: true }),
    SessionTrainerAssignment.findAll({
      attributes: ["trainer_profile_id", "assigned_at"],
      where: { trainer_profile_id: { [Op.in]: trainerIds } },
      include: [{ model: TrainingSession, as: "session", attributes: ["training_id"], required: true }],
    }),
  ]);
  const sessionRows = session.map((assignment) => ({
    trainer_profile_id: assignment.trainer_profile_id,
    training_id: (assignment.get("session") as TrainingSession).training_id,
    assigned_at: assignment.assigned_at,
  }));
  return [...direct as unknown as TrainerAssignmentRow[], ...sessionRows];
}

async function scheduledTrainerIds(dates: string[], transaction?: import("sequelize").Transaction) {
  if (!dates.length) return new Set<string>();
  const sorted = [...dates].sort();
  const start = new Date(`${sorted[0]}T00:00:00.000Z`);
  const end = new Date(`${sorted[sorted.length - 1]}T23:59:59.999Z`);
  const candidates = await TrainingSession.findAll({
    where: { starts_at: { [Op.gte]: start, [Op.lte]: end } },
    include: [{ model: Training, as: "training", where: { status: { [Op.in]: ["SCHEDULED", "ONGOING"] } }, attributes: ["id"], required: true }],
    ...(transaction ? { transaction } : {}),
  });
  const wanted = new Set(dates);
  const sessions = candidates.filter((session) => wanted.has(new Date(session.starts_at).toISOString().slice(0, 10)));
  if (!sessions.length) return new Set<string>();
  const trainingIds = [...new Set(sessions.map((session) => session.training_id))];
  const sessionIds = sessions.map((session) => session.id);
  const [trainingAssignments, sessionAssignments] = await Promise.all([
    TrainingTrainerAssignment.findAll({ where: { training_id: { [Op.in]: trainingIds }, ended_at: null }, attributes: ["trainer_profile_id"], ...(transaction ? { transaction } : {}) }),
    SessionTrainerAssignment.findAll({ where: { session_id: { [Op.in]: sessionIds }, ended_at: null }, attributes: ["trainer_profile_id"], ...(transaction ? { transaction } : {}) }),
  ]);
  return new Set([...trainingAssignments, ...sessionAssignments].map((assignment) => assignment.trainer_profile_id));
}

const activateRequiredActionsEmail = (subject: string, email: string, name: string) =>
  sendPortalActivationEmail({
    userId: subject,
    email,
    name,
    role: "Trainer",
    clientId: env.keycloakTrainerActivationClientId,
    redirectUri: env.keycloakTrainerActivationRedirectUri,
  });

trainersRouter.get(
  "/specializations",
  authorizeActiveRole(ROLES.ADMIN),
  authorizeCapability("TRAINER", ACCESS_ACTIONS.VIEW),
  authorizedBusinessHandler({ resourceGroup: "TRAINER", action: ACCESS_ACTIONS.VIEW, roles: ["admin"] }, async (auth, _req, res) => {
    const rows = await TrainerProfile.findAll({
      attributes: ["specialization"],
      where: { specialization: { [Op.ne]: "" } },
      group: ["specialization"],
      order: [["specialization", "ASC"]],
      raw: true,
    }) as unknown as Array<{ specialization: string }>;
    return res.json({ items: rows.map((row) => row.specialization) });
  })
);

trainersRouter.get(
  "/booking-options",
  authorizeActiveRole(ROLES.ADMIN),
  authorizeCapability("TRAINER", ACCESS_ACTIONS.VIEW),
  authorizedBusinessHandler({ resourceGroup: "TRAINER", action: ACCESS_ACTIONS.VIEW, roles: ["admin"] }, async (auth, req, res) => {
    res.set("Cache-Control", "no-store");
    const rawDates = typeof req.query.dates === "string" ? req.query.dates.split(",") : typeof req.query.date === "string" ? [req.query.date] : [];
    const dates = [...new Set(rawDates.map((date) => date.trim()))].sort();
    if (!dates.length || dates.length > 60 || dates.some((date) => !isDate(date) || isPastJakartaDate(date))) return res.status(400).json({ message: "Choose between 1 and 60 booking dates that are today or later." });
    const [busyInTraining, busyInBooking, unavailableProfiles, profiles] = await Promise.all([
      scheduledTrainerIds(dates),
      TrainerBooking.findAll({ where: { booking_date: { [Op.in]: dates }, status: "BOOKED" }, attributes: ["trainer_profile_id"] }),
      TrainerUnavailableDate.findAll({ where: { unavailable_date: { [Op.in]: dates } }, attributes: ["trainer_profile_id"] }),
      TrainerProfile.findAll({ where: { status: "ACTIVE" }, attributes: ["id", "name", "specialization", "email", "status", "rating"], order: [["name", "ASC"]], raw: true }),
    ]);
    const unavailable = new Set([...busyInTraining, ...busyInBooking.map((booking) => booking.trainer_profile_id), ...unavailableProfiles.map((item) => item.trainer_profile_id)]);
    return res.json({ items: profiles.map((trainer) => ({ ...trainer, name: trainer.name ?? trainer.email, availability: unavailable.has(trainer.id) ? "UNAVAILABLE" : "AVAILABLE" })) });
  })
);

trainersRouter.post(
  "/bookings",
  authorizeActiveRole(ROLES.ADMIN),
  authorizeCapability("TRAINER", ACCESS_ACTIONS.EDIT),
  authorizedBusinessHandler({ resourceGroup: "TRAINER", action: ACCESS_ACTIONS.EDIT, roles: ["admin"] }, async (auth, req, res) => {
    const schema = Joi.object({
      trainerId: Joi.string().guid({ version: ["uuidv4", "uuidv5"] }).required(),
      dates: Joi.array().items(Joi.string().custom((value, helpers) => isDate(value) ? value : helpers.error("date.format"))).min(1).max(60).unique().required(),
      date: Joi.string().custom((value, helpers) => isDate(value) ? value : helpers.error("date.format")),
      reason: Joi.string().valid("MEETING", "EVENTS", "WORKSHOP", "OTHERS").required(),
      reasonDetail: Joi.when("reason", { is: "OTHERS", then: Joi.string().trim().min(1).max(2000).required(), otherwise: Joi.any().forbidden() }),
      detailBooking: Joi.string().trim().min(1).max(4000).required(),
    }).xor("dates", "date").unknown(false);
    const { error: validationError, value } = schema.validate(req.body, { abortEarly: false, convert: false });
    if (validationError) return res.status(400).json({ message: "Choose a Trainer, one or more dates, Reason, and booking detail. Specify the Reason when you choose Others." });
    const dates: string[] = value.dates ?? [value.date];
    if (dates.some(isPastJakartaDate)) return res.status(400).json({ message: "Past Trainer booking dates cannot be selected." });
    await sequelize.transaction(async (transaction) => {
      const trainer = await TrainerProfile.findByPk(value.trainerId, { transaction, lock: transaction.LOCK.UPDATE });
      if (!trainer || trainer.status !== "ACTIVE") throw new AppError(409, "Choose an active Trainer.");
      const [busyInTraining, existingBookings, unavailableDates] = await Promise.all([
        scheduledTrainerIds(dates, transaction),
        TrainerBooking.findAll({ where: { trainer_profile_id: value.trainerId, booking_date: { [Op.in]: dates }, status: "BOOKED" }, transaction, lock: transaction.LOCK.UPDATE }),
        TrainerUnavailableDate.findAll({ where: { trainer_profile_id: value.trainerId, unavailable_date: { [Op.in]: dates } }, transaction, lock: transaction.LOCK.UPDATE }),
      ]);
      const unavailableDate = unavailableDates.sort((a, b) => String(a.unavailable_date).localeCompare(String(b.unavailable_date)))[0];
      if (unavailableDate) throw new AppError(409, `This Trainer is marked unavailable on ${displayDate(String(unavailableDate.unavailable_date).slice(0, 10))}: ${unavailableDate.reason}`);
      if (busyInTraining.has(value.trainerId) || existingBookings.length) {
        const conflictingBooking = existingBookings[0];
        const date = conflictingBooking ? ` ${displayDate(String(conflictingBooking.booking_date).slice(0, 10))}` : " one or more selected dates";
        throw new AppError(409, `This Trainer is already booked or assigned to a Training on${date}.`);
      }
      const reasonDetail = value.reason === "OTHERS" ? value.reasonDetail.trim() : null;
      for (const date of dates) {
        const bookingId = randomUUID();
        await TrainerBooking.create({ id: bookingId, trainer_profile_id: value.trainerId, booking_date: date, reason: value.reason, reason_detail: reasonDetail, detail_booking: value.detailBooking.trim(), status: "BOOKED", created_by_subject: req.auth!.userId, replaced_by_training_id: null }, { transaction });
        await appendRequestAuditTrail(req, { action: "CREATE", objectType: "TRAINER_BOOKING", objectId: bookingId, after: { trainer_profile_id: value.trainerId, booking_date: date, reason: value.reason, reason_detail: reasonDetail, detail_booking: value.detailBooking.trim(), status: "BOOKED" }, processName: "trainer-booking-create" }, transaction);
      }
    });
    return res.status(201).json({ item: { trainerId: value.trainerId, dates, status: "BOOKED" } });
  })
);

trainersRouter.get("/me/calendar", authorizeActiveRole(ROLES.TRAINER), authorizedBusinessHandler({ roles: ["trainer"] }, async (auth, req, res) => {
  res.set("Cache-Control", "no-store");
  const startDate = req.query.startDate;
  const endDate = req.query.endDate;
  if (typeof startDate !== "string" || typeof endDate !== "string" || !isDate(startDate) || !isDate(endDate) || endDate < startDate || (new Date(`${endDate}T00:00:00Z`).getTime() - new Date(`${startDate}T00:00:00Z`).getTime()) / 86_400_000 > 41) {
    throw new AppError(400, "Choose a valid Trainer Calendar range of up to 42 days.");
  }
  const profile = await currentTrainerProfile(req.auth!.userId, req.auth?.email);
  const scopedSessions = await findSessionsInTrainerScope(profile.id);
  const sessionIds = scopedSessions.filter((session) => {
    const date = jakartaDate(session.starts_at);
    return date >= startDate && date <= endDate;
  }).map((session) => session.id);
  const [sessionRows, unavailableDates] = await Promise.all([
    sessionIds.length ? TrainingSession.findAll({
      where: { id: { [Op.in]: sessionIds } },
      order: [["starts_at", "ASC"], ["session_number", "ASC"]],
      include: [{
        model: Training, as: "training", required: true, where: { status: { [Op.in]: ["SCHEDULED", "ONGOING", "COMPLETED"] } }, include: [
          { model: Course, as: "course", attributes: ["name"], required: true },
          { model: RequestForm, as: "requestForm", attributes: ["request_form_number"], required: true },
        ]
      }],
    }) : Promise.resolve([]),
    TrainerUnavailableDate.findAll({ where: { trainer_profile_id: profile.id, unavailable_date: { [Op.between]: [startDate, endDate] } }, order: [["unavailable_date", "ASC"]], raw: true }),
  ]);
  const trainingIds = [...new Set(sessionRows.map((session) => session.training_id))];
  const [participantRows, trainerAssignments] = trainingIds.length ? await Promise.all([
    Participant.findAll({ attributes: ["training_id", [sequelize.fn("COUNT", sequelize.col("id")), "count"]], where: { training_id: { [Op.in]: trainingIds } }, group: ["training_id"], raw: true }) as unknown as Promise<Array<{ training_id: string; count: string | number }>>,
    TrainingTrainerAssignment.findAll({ where: { training_id: { [Op.in]: trainingIds }, trainer_profile_id: profile.id, ended_at: null }, attributes: ["training_id", "assignment_type"], raw: true }),
  ]) : [[], []];
  const participantCountByTraining = new Map(participantRows.map((row) => [row.training_id, Number(row.count)]));
  const primaryTrainingIds = new Set(trainerAssignments.filter((assignment) => assignment.assignment_type === "PRIMARY").map((assignment) => assignment.training_id));
  const assistantTrainingIds = new Set(trainerAssignments.filter((assignment) => assignment.assignment_type === "ASSISTANT").map((assignment) => assignment.training_id));
  const items = sessionRows.map((session) => {
    const training = session.get("training") as Training;
    const course = training.get("course") as Course;
    const requestForm = training.get("requestForm") as RequestForm;
    return {
      sessionId: session.id,
      trainingId: training.id,
      title: training.name,
      courseName: course.name,
      sessionNumber: session.session_number,
      startsAt: session.starts_at,
      endsAt: session.ends_at,
      trainingType: training.training_type,
      status: training.status,
      canEdit: primaryTrainingIds.has(training.id) || !assistantTrainingIds.has(training.id),
      expectedStudents: training.expected_students,
      participantCount: participantCountByTraining.get(training.id) ?? 0,
      requestFormNumber: requestForm.request_form_number,
    };
  });
  return res.json({ items, unavailableDates: unavailableDates.map((item) => ({ id: item.id, date: String(item.unavailable_date).slice(0, 10), reason: item.reason })) });
}));

trainersRouter.get("/me/classes", authorizeActiveRole(ROLES.TRAINER), authorizedBusinessHandler({ roles: ["trainer"] }, async (auth, req, res) => {
  res.set("Cache-Control", "no-store");
  const isDevTestUser = req.auth!.userId === "10dbd824-5fee-4c0f-b940-3939f9e4e8bd" || req.auth!.email === "test@mail.com";
  let profile = await TrainerProfile.findOne({ where: { keycloak_subject: req.auth!.userId } });
  if (!profile && req.auth!.email) {
    profile = await TrainerProfile.findOne({ where: { email: req.auth!.email } });
  }
  if (!profile && isDevTestUser) {
    profile = await TrainerProfile.findOne({ where: { email: "test@mail.com" } });
    if (!profile) {
      profile = await TrainerProfile.create({
        id: randomUUID(),
        keycloak_subject: req.auth!.userId,
        trainer_code: "TR-TEST",
        name: "Test Trainer",
        email: "test@mail.com",
        specialization: "General",
        rating: 5,
        status: "ACTIVE",
        first_login_at: new Date(),
      });
    }
  }
  if (!profile) throw new AppError(404, "Trainer profile not found.");

  const scopedTrainings = await findTrainingsInTrainerScope(profile.id);
  const trainingIds = scopedTrainings.map((t) => t.id);

  if (!trainingIds.length) {
    return res.json({
      items: [],
      totalSessionsThisMonth: 0,
      incomingClassesThisMonth: 0,
      accounts: [{ label: "All Account", value: "ALL" }],
    });
  }

  const [trainings, participantRows] = await Promise.all([
    Training.findAll({
      where: { id: { [Op.in]: trainingIds } },
      include: [
        { model: Course, as: "course", attributes: ["id", "course_code", "name"], required: true },
        { model: Account, as: "account", attributes: ["id", "name", "account_type"], required: false },
        { model: RequestForm, as: "requestForm", attributes: ["id", "request_form_number", "form_type"], required: false },
        {
          model: TrainingSession,
          as: "sessions",
          required: false,
          include: [
            {
              model: BookingRoom,
              as: "roomBookings",
              required: false,
              include: [{ model: Room, as: "room", attributes: ["id", "name"], required: false }],
            },
          ],
        },
      ],
      order: [["created_at", "DESC"]],
    }),
    Participant.findAll({
      attributes: ["training_id", [sequelize.fn("COUNT", sequelize.col("id")), "count"]],
      where: { training_id: { [Op.in]: trainingIds } },
      group: ["training_id"],
      raw: true,
    }) as unknown as Promise<Array<{ training_id: string; count: string | number }>>,
  ]);

  const participantCountMap = new Map(participantRows.map((r) => [r.training_id, Number(r.count)]));
  const trainerAssignments = await TrainingTrainerAssignment.findAll({ where: { trainer_profile_id: profile.id, training_id: { [Op.in]: trainingIds }, ended_at: null }, attributes: ["training_id", "assignment_type"], raw: true });
  const primaryTrainingIds = new Set(trainerAssignments.filter((assignment) => assignment.assignment_type === "PRIMARY").map((assignment) => assignment.training_id));
  const assistantTrainingIds = new Set(trainerAssignments.filter((assignment) => assignment.assignment_type === "ASSISTANT").map((assignment) => assignment.training_id));

  const now = new Date();
  const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  let totalSessionsThisMonth = 0;
  let incomingClassesThisMonth = 0;

  const items = trainings.map((training) => {
    const course = training.get("course") as Course;
    const account = training.get("account") as Account | null;
    const requestForm = training.get("requestForm") as RequestForm | null;
    const sessions = (training.get("sessions") as TrainingSession[] | undefined) ?? [];

    const sortedSessions = [...sessions].sort(
      (a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime()
    );

    const dateSession = sortedSessions.map((s) => {
      const d = new Date(s.starts_at);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    });

    for (const d of dateSession) {
      if (d.startsWith(currentMonthPrefix)) {
        totalSessionsThisMonth += 1;
      }
    }

    const dateSessionDisplay = (() => {
      if (!sortedSessions.length) return "-";
      const datesByMonthYear = new Map<string, number[]>();
      for (const s of sortedSessions) {
        const d = new Date(s.starts_at);
        const monthYear = d.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "Asia/Jakarta" });
        const list = datesByMonthYear.get(monthYear) ?? [];
        list.push(d.getDate());
        datesByMonthYear.set(monthYear, list);
      }
      return Array.from(datesByMonthYear.entries())
        .map(([my, days]) => `${[...new Set(days)].join(", ")} ${my}`)
        .join("; ");
    })();

    const firstRoom = sortedSessions
      .flatMap((s) => (s.get("roomBookings") as BookingRoom[] | undefined) ?? [])
      .map((rb) => (rb.get("room") as Room | undefined)?.name)
      .find(Boolean);
    const isOnline = String(training.training_type).startsWith("ONLINE");
    const roomOrPlace = firstRoom || (isOnline ? "Online (Zoom)" : "ExecuTrain Center");

    const isPublic =
      training.training_type === "PUBLIC" ||
      training.training_type === "ONLINE_PUBLIC" ||
      requestForm?.form_type === "REGISTRATION";

    const participantCount = participantCountMap.get(training.id) ?? 0;
    const status: "Running" | "Incoming" | "Finished" =
      training.status === "ONGOING"
        ? "Running"
        : training.status === "COMPLETED"
        ? "Finished"
        : "Incoming";

    if (status === "Incoming" && dateSession.some((d) => d.startsWith(currentMonthPrefix))) {
      incomingClassesThisMonth += 1;
    }

    return {
      id: training.id,
      classCode: training.class_code,
      courseCode: course.course_code || training.class_code,
      courseName: course.name,
      accountType: isPublic ? ("PUBLIC" as const) : ("PRIVATE" as const),
      accountName: isPublic ? undefined : account?.name ?? "Client Account",
      accountCount: isPublic ? 1 : undefined,
      participantCount,
      classType: isPublic ? ("Public" as const) : ("Private" as const),
      dateSession,
      dateSessionDisplay,
      roomOrPlace,
      status,
      canEdit: primaryTrainingIds.has(training.id) || !assistantTrainingIds.has(training.id),
    };
  });

  const accountNames = Array.from(
    new Set(items.map((i) => i.accountName).filter((n): n is string => Boolean(n)))
  );
  const accountOptions = [
    { label: "All Account", value: "ALL" },
    { label: "Public", value: "PUBLIC" },
    ...accountNames.map((name) => ({ label: name, value: name })),
  ];

  return res.json({
    items,
    totalSessionsThisMonth,
    incomingClassesThisMonth,
    accounts: accountOptions,
  });
}));

trainersRouter.post("/me/unavailable-dates", authorizeActiveRole(ROLES.TRAINER), authorizedBusinessHandler({ roles: ["trainer"] }, async (auth, req, res) => {
  const schema = Joi.object({ date: Joi.string().custom((value, helpers) => isDate(value) ? value : helpers.error("date.format")).required(), reason: Joi.string().trim().min(1).max(2000).required() }).unknown(false);
  const { error, value } = schema.validate(req.body, { abortEarly: false, convert: false });
  if (error) throw new AppError(400, "Choose a valid date and enter a reason (maximum 2,000 characters).");
  if (value.date < jakartaToday()) throw new AppError(400, "Only today or a future date can be marked unavailable.");
  const profile = await currentTrainerProfile(req.auth!.userId, req.auth?.email);
  const id = randomUUID();
  await sequelize.transaction(async (transaction) => {
    const lockedProfile = await TrainerProfile.findByPk(profile.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!lockedProfile || lockedProfile.status !== "ACTIVE") throw new AppError(403, "An active Trainer profile is required.");
    const conflicts = await assignedSessionsOnDate(profile.id, value.date);
    if (conflicts.length) throw new AppError(409, `You already have an assigned training session on ${displayDate(value.date)}; this date cannot be marked unavailable.`);
    const existing = await TrainerUnavailableDate.findOne({ where: { trainer_profile_id: profile.id, unavailable_date: value.date }, transaction, lock: transaction.LOCK.UPDATE });
    if (existing) throw new AppError(409, "This date is already marked unavailable.");
    await TrainerUnavailableDate.create({ id, trainer_profile_id: profile.id, unavailable_date: value.date, reason: value.reason.trim(), marked_by_subject: req.auth!.userId }, { transaction });
    await appendRequestAuditTrail(req, { action: "CREATE", objectType: "TRAINER_UNAVAILABLE_DATE", objectId: id, after: { trainer_profile_id: profile.id, unavailable_date: value.date, reason: value.reason.trim() }, processName: "trainer-unavailable-date-create" }, transaction);
  });
  return res.status(201).json({ item: { id, date: value.date, reason: value.reason.trim() } });
}));

trainersRouter.delete("/me/unavailable-dates/:id", authorizeActiveRole(ROLES.TRAINER), authorizedBusinessHandler({ roles: ["trainer"] }, async (auth, req, res) => {
  const profile = await currentTrainerProfile(req.auth!.userId, req.auth?.email);
  await sequelize.transaction(async (transaction) => {
    const item = await TrainerUnavailableDate.findOne({ where: { id: req.params.id, trainer_profile_id: profile.id }, transaction, lock: transaction.LOCK.UPDATE });
    if (!item) throw new AppError(404, "Unavailable date not found.");
    const before = { unavailable_date: item.unavailable_date, reason: item.reason };
    await item.destroy({ transaction });
    await appendRequestAuditTrail(req, { action: "DELETE", objectType: "TRAINER_UNAVAILABLE_DATE", objectId: item.id, before, processName: "trainer-unavailable-date-remove" }, transaction);
  });
  return res.status(204).end();
}));

trainersRouter.get("/me/trainings/:id/detail", authorizeActiveRole(ROLES.TRAINER), authorizedBusinessHandler({ roles: ["trainer"] }, async (auth, req, res) => {
  res.set("Cache-Control", "no-store");
  const isDevTestUser = req.auth!.userId === "10dbd824-5fee-4c0f-b940-3939f9e4e8bd" || req.auth!.email === "test@mail.com";
  let profile = await TrainerProfile.findOne({ where: { keycloak_subject: req.auth!.userId } });
  if (!profile && req.auth!.email) {
    profile = await TrainerProfile.findOne({ where: { email: req.auth!.email } });
  }
  if (!profile && isDevTestUser) {
    profile = await TrainerProfile.findOne({ where: { email: "test@mail.com" } });
  }
  if (!profile) throw new AppError(404, "Trainer profile not found.");
  const scopedTrainings = await findTrainingsInTrainerScope(profile.id);
  if (!scopedTrainings.some((training) => training.id === req.params.id)) throw new AppError(404, "Assigned Training not found.");
  await recordExpiredAttendance();

  const training = await Training.findByPk(req.params.id, {
    include: [
      { model: Course, as: "course", attributes: ["id", "course_code", "name"], required: true },
      { model: Account, as: "account", attributes: ["id", "name", "account_type"], required: false },
      {
        model: TrainingSession,
        as: "sessions",
        required: false,
        order: [["session_number", "ASC"]],
        include: [
          {
            model: BookingRoom,
            as: "roomBookings",
            required: false,
            include: [{ model: Room, as: "room", attributes: ["id", "name", "capacity"], required: false }],
          },
        ],
      },
    ],
  });
  if (!training) throw new AppError(404, "Assigned Training not found.");
  const primaryAssignment = await TrainingTrainerAssignment.findOne({
    where: { trainer_profile_id: profile.id, training_id: training.id, assignment_type: "PRIMARY", ended_at: null },
    attributes: ["id"],
  });

  const course = training.get("course") as Course;
  const account = training.get("account") as Account | null;

  // The Book selected during approval is the sole Book for this Training.
  const bookRow = training.book_id
    ? await Book.findOne({ where: { id: training.book_id, course_id: training.course_id } })
    : null;
  let book: { id: string; name: string } | null = null;
  if (bookRow) {
    const d = new Date(bookRow.created_at);
    const version = `V ${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`;
    const rawName = bookRow.file_url.split("/").pop() || "book.pdf";
    const displayName = rawName.includes(".pdf") ? `Book ${version}.pdf` : `Book ${version}`;
    book = {
      id: bookRow.id,
      name: displayName,
    };
  }

  // Resolve Practice File (assigned from CoursePracticeFile / ClassMaterial)
  const classMaterials = await ClassMaterial.findAll({ where: { training_id: training.id } });
  let practiceFileRow: CoursePracticeFile | null = null;
  if (classMaterials.length > 0) {
    const materialUrls = classMaterials.map((m) => m.material_url);
    practiceFileRow = await CoursePracticeFile.findOne({
      where: { file_url: { [Op.in]: materialUrls } },
    });
  }
  if (!practiceFileRow && training.course_id) {
    practiceFileRow = await CoursePracticeFile.findOne({
      where: { course_id: training.course_id },
      order: [["created_at", "DESC"]],
    });
  }
  let practiceFile: { id: string; name: string; url: string } | null = null;
  if (practiceFileRow) {
    practiceFile = {
      id: practiceFileRow.id,
      name: practiceFileRow.file_name,
      url: isAzureBlobKey(practiceFileRow.azure_blob_key) ? createBlobReadUrl(practiceFileRow.azure_blob_key) : practiceFileRow.file_url,
    };
  } else if (classMaterials.length > 0) {
    const matUrl = classMaterials[0].material_url;
    practiceFile = {
      id: classMaterials[0].id,
      name: matUrl.split("/").pop() || "practice-file.pdf",
      url: isAzureBlobKey(classMaterials[0].azure_blob_key) ? createBlobReadUrl(classMaterials[0].azure_blob_key) : matUrl,
    };
  }

  // Resolve Real Enrolled Participants & Accounts
  const participants = await Participant.findAll({
    where: { training_id: training.id },
    order: [["full_name", "ASC"]],
  });

  const subjects = participants.map((p) => p.student_subject).filter(Boolean);
  const studentIds = participants.map((p) => p.student_id).filter(Boolean);

  const studentProfiles = subjects.length || studentIds.length
    ? await StudentMasterProfile.findAll({
        where: {
          [Op.or]: [
            ...(subjects.length ? [{ keycloak_subject: { [Op.in]: subjects } }] : []),
            ...(studentIds.length ? [{ student_id: { [Op.in]: studentIds } }] : []),
          ],
        },
        include: [{ model: Account, as: "account", attributes: ["id", "name"] }],
      })
    : [];

  const profileMapBySubject = new Map(studentProfiles.map((p) => [p.keycloak_subject, p]));
  const profileMapByStudentId = new Map(studentProfiles.map((p) => [p.student_id, p]));

  const accountMap = new Map<string, Array<{ name: string; email: string; role?: string }>>();
  const defaultAccountName = account?.name || (training.training_type === "PUBLIC" ? "Public Enrolled" : "Training Account");

  for (const p of participants) {
    const profile = (p.student_subject ? profileMapBySubject.get(p.student_subject) : undefined)
      || (p.student_id ? profileMapByStudentId.get(p.student_id) : undefined);
    const accName = (profile?.get("account") as Account | null)?.name || defaultAccountName;
    const list = accountMap.get(accName) || [];
    list.push({
      name: p.full_name,
      email: profile?.email || `${p.full_name.toLowerCase().replace(/\s+/g, ".")}@mail.com`,
      role: profile?.company_role || undefined,
    });
    accountMap.set(accName, list);
  }

  const accounts = Array.from(accountMap.entries()).map(([name, participants]) => ({
    name,
    participants,
  }));

  const sessionList = ((training.get("sessions") as TrainingSession[] | undefined) ?? [])
    .slice()
    .sort((a, b) => a.session_number - b.session_number);
  const sessionIds = sessionList.map((s) => s.id);

  const [attendances, evaluations, assessments] = await Promise.all([
    sessionIds.length ? Attendance.findAll({ where: { session_id: { [Op.in]: sessionIds } } }) : [],
    Evaluation.findAll({ where: { training_id: training.id } }),
    TrainingAssessment.findAll({ where: { training_id: training.id, status: "PUBLISHED" }, attributes: ["id", "kind", "status"] }),
  ]);
  const submissions = assessments.length && participants.length
    ? await TrainingAssessmentSubmission.findAll({
        where: { assessment_id: { [Op.in]: assessments.map((item) => item.id) }, participant_id: { [Op.in]: participants.map((item) => item.id) } },
        attributes: ["assessment_id", "participant_id", "score"],
      })
    : [];
  const testResults = summarizeTrainingTests(participants.map((item) => item.id), assessments, submissions);
  const publishedCertificates = participants.length ? await Certificate.findAll({
    where: { participant_id: { [Op.in]: participants.map((participant) => participant.id) }, publish_date: { [Op.ne]: null } },
    attributes: ["participant_id"],
  }) : [];
  const publishedCertificateParticipantIds = new Set(publishedCertificates.map((certificate) => certificate.participant_id));

  const attendanceMap = new Map<string, string>();
  for (const a of attendances) {
    attendanceMap.set(`${a.participant_id}:${a.session_id}`, a.status);
  }

  const evaluationMap = new Map<string, Evaluation>();
  for (const ev of evaluations) {
    evaluationMap.set(ev.participant_id, ev);
  }

  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const todaySession = sessionList.find((s) => {
    const d = new Date(s.starts_at);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` === todayStr;
  });
  const currentSessionNumber = todaySession ? todaySession.session_number : (sessionList[0]?.session_number ?? 1);
  const currentSessionId = todaySession?.id ?? sessionList[0]?.id;

  let currentSessionPresentCount = 0;
  let currentSessionAbsentCount = 0;

  const participantRows = participants.map((p) => {
    const profile = (p.student_subject ? profileMapBySubject.get(p.student_subject) : undefined)
      || (p.student_id ? profileMapByStudentId.get(p.student_id) : undefined);
    const accName = (profile?.get("account") as Account | null)?.name || defaultAccountName;
    const ev = evaluationMap.get(p.id);

    const sessionAttendance = sessionList.map((s) => {
      const recorded = attendanceMap.get(`${p.id}:${s.id}`);
      let status: "Present" | "Late" | "Absent" | "-";
      if (recorded === "PRESENT") status = "Present";
      else if (recorded === "LATE") status = "Late";
      else if (recorded === "ABSENT") status = "Absent";
      else status = "-";

      if (s.id === currentSessionId) {
        if (status === "Present" || status === "Late") currentSessionPresentCount += 1;
        else if (status === "Absent") currentSessionAbsentCount += 1;
      }

      return {
        sessionId: s.id,
        sessionNumber: s.session_number,
        date: s.starts_at,
        status,
        canMarkPresent: status === "Absent" && new Date(s.ends_at).getTime() <= now.getTime() &&
          training.status !== "CANCELLED" && !publishedCertificateParticipantIds.has(p.id),
      };
    });

    return {
      id: p.id,
      name: p.full_name,
      email: profile?.email || `${p.full_name.toLowerCase().replace(/\s+/g, ".")}@mail.com`,
      companyRole: profile?.company_role || "Student",
      account: accName,
      sessionAttendance,
      evaluation: ev ? ("Taken" as const) : ("Not Taken" as const),
      evaluationScore: ev?.score ?? null,
      ...testResults.byParticipant.get(p.id)!,
    };
  });

  const totalParticipants = participants.length;
  const evaluationCount = participantRows.filter((r) => r.evaluation === "Taken").length;

  const summaryMetrics = {
    totalParticipants,
    accountName: defaultAccountName,
    currentSessionNumber,
    presentCount: currentSessionPresentCount,
    notCheckOutCount: currentSessionAbsentCount,
    evaluationCount,
    preTestCount: testResults.preTestCount,
    postTestCount: testResults.postTestCount,
    averagePreTest: testResults.averagePreTest,
    averagePostTest: testResults.averagePostTest,
    averageGain: testResults.averageGain,
  };

  const sessions = sessionList.map((session) => ({
    id: session.id,
    sessionNumber: session.session_number,
    startsAt: session.starts_at,
    endsAt: session.ends_at,
    agenda: session.agenda,
    classLocation: session.class_location,
    zoomUrl: session.zoom_url,
    roomBookings: ((session.get("roomBookings") as Array<{ start_time: string; end_time: string; get: (key: string) => unknown }>) ?? []).map((booking) => {
      const room = booking.get("room") as { name: string; capacity: number } | null;
      return { roomName: room?.name ?? null, roomCapacity: room?.capacity ?? null, startTime: booking.start_time, endTime: booking.end_time };
    }),
  }));

  return res.json({
    training: {
      id: training.id,
      name: training.name,
      courseName: course.name,
      courseCode: course.course_code,
      classCode: training.class_code,
      trainingType: training.training_type,
      status: training.status,
      expectedStudents: training.expected_students,
      accountName: account?.name ?? null,
      canEdit: Boolean(primaryAssignment),
    },
    book,
    practiceFile,
    accounts,
    sessions,
    participantRows,
    summaryMetrics,
    remoteLabUrl: training.remote_lab_url || "https://lab.executrain.co.id/session/powerbi-fund-01",
    trainerTestsEnabled: Boolean(training.trainer_tests_enabled),
  });
}));

trainersRouter.patch("/me/trainings/:trainingId/sessions/:sessionId/participants/:participantId/attendance", authorizeActiveRole(ROLES.TRAINER), authorizedBusinessHandler({ roles: ["trainer"] }, async (auth, req, res) => {
  for (const id of [req.params.trainingId, req.params.sessionId, req.params.participantId]) {
    if (Joi.string().guid({ version: ["uuidv4", "uuidv5"] }).required().validate(id).error) {
      throw new AppError(400, "Choose a valid Training, session, and Student.");
    }
  }
  const profile = await currentTrainerProfile(auth.userId, auth.email);
  await assertCanEditAssignedTraining(profile.id, req.params.trainingId);
  const assignedSessions = await findSessionsInTrainerScope(profile.id);
  if (!assignedSessions.some((session) => session.id === req.params.sessionId && session.training_id === req.params.trainingId)) {
    throw new AppError(404, "Assigned Training session not found.");
  }

  const now = new Date();
  // The absent worker materializes ABSENT records after sessions end. Run it before
  // opening the correction transaction so it does not contend with our session lock.
  await recordExpiredAttendance(now);
  const result = await sequelize.transaction(async (transaction) => {
    const session = await TrainingSession.findOne({
      where: { id: req.params.sessionId, training_id: req.params.trainingId },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!session) throw new AppError(404, "Training session not found.");
    if (new Date(session.ends_at).getTime() > now.getTime()) throw new AppError(409, "Attendance can be corrected after this session has ended.");

    const training = await Training.findByPk(req.params.trainingId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!training || training.status === "CANCELLED" || training.status === "DRAFT") throw new AppError(409, "Attendance cannot be corrected for this Training.");

    const participant = await Participant.findOne({
      where: { id: req.params.participantId, training_id: training.id },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!participant) throw new AppError(404, "Student is not enrolled in this Training.");

    const issuedCertificate = await Certificate.findOne({
      where: { participant_id: participant.id, publish_date: { [Op.ne]: null } },
      attributes: ["id"],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (issuedCertificate) throw new AppError(409, "Attendance cannot be changed after the Student's certificate has been issued.");

    const attendance = await Attendance.findOne({
      where: { participant_id: participant.id, session_id: session.id },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!attendance || attendance.status !== "ABSENT") {
      throw new AppError(409, "Only an Absent attendance record can be changed to Present.");
    }

    const before = { status: attendance.status };
    attendance.status = "PRESENT";
    await attendance.save({ transaction });
    await appendRequestAuditTrail(req, {
      action: "UPDATE",
      objectType: "ATTENDANCE",
      objectId: attendance.id,
      before,
      after: { status: attendance.status },
      processName: "trainer-attendance-mark-present",
    }, transaction);
    return { status: attendance.status, sessionId: session.id, participantId: participant.id };
  });

  return res.json(result);
}));

trainersRouter.put("/me/trainings/:id/remote-lab", authorizeActiveRole(ROLES.TRAINER), authorizedBusinessHandler({ roles: ["trainer"] }, async (auth, req, res) => {
  let profile = await TrainerProfile.findOne({ where: { keycloak_subject: auth.userId } });
  if (!profile && auth.email) profile = await TrainerProfile.findOne({ where: { email: auth.email } });
  if (!profile) throw new AppError(404, "Trainer profile not found");
  if (profile.status !== "ACTIVE") throw new AppError(403, "Active Trainer profile is required");
  await assertCanEditAssignedTraining(profile.id, req.params.id);

  const assignedTrainings = await findTrainingsInTrainerScope(profile.id);
  if (!assignedTrainings.some((t) => t.id === req.params.id)) {
    throw new AppError(404, "Assigned Training not found");
  }

  const rawUrl = typeof req.body?.remoteLabUrl === "string" ? req.body.remoteLabUrl.trim() : "";
  const updatePayload: Record<string, unknown> = {
    remote_lab_url: rawUrl || null,
  };
  if (typeof req.body?.trainerTestsEnabled === "boolean") {
    updatePayload.trainer_tests_enabled = req.body.trainerTestsEnabled;
  }
  await Training.update(
    updatePayload,
    { where: { id: req.params.id } }
  );

  // Sync to student-api / student_db if student-api is reachable
  try {
    await fetch(`http://student-api:4001/api/v1/internal-service/remote-labs/${req.params.id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "x-service-secret": env.serviceSharedSecret,
        "x-actor-user-id": auth.userId,
        "x-actor-user-email": auth.email ?? "",
        "x-actor-roles": auth.roles.join(","),
        "x-actor-active-role": auth.activeRole,
      },
      body: JSON.stringify({ labUrl: rawUrl }),
    });
  } catch (err) {
    console.warn("Could not sync remote lab to student-api:", err);
  }

  return res.json({
    success: true,
    trainingId: req.params.id,
    remoteLabUrl: rawUrl,
    trainerTestsEnabled: updatePayload.trainer_tests_enabled,
  });
}));

trainersRouter.put("/me/trainings/:id/trainer-tests", authorizeActiveRole(ROLES.TRAINER), authorizedBusinessHandler({ roles: ["trainer"] }, async (auth, req, res) => {
  let profile = await TrainerProfile.findOne({ where: { keycloak_subject: auth.userId } });
  if (!profile && auth.email) profile = await TrainerProfile.findOne({ where: { email: auth.email } });
  if (!profile) throw new AppError(404, "Trainer profile not found");
  if (profile.status !== "ACTIVE") throw new AppError(403, "Active Trainer profile is required");
  await assertCanEditAssignedTraining(profile.id, req.params.id);

  const assignedTrainings = await findTrainingsInTrainerScope(profile.id);
  if (!assignedTrainings.some((t) => t.id === req.params.id)) {
    throw new AppError(404, "Assigned Training not found");
  }

  const enabled = Boolean(req.body?.enabled);
  await Training.update(
    { trainer_tests_enabled: enabled },
    { where: { id: req.params.id } }
  );

  return res.json({
    success: true,
    trainingId: req.params.id,
    trainerTestsEnabled: enabled,
  });
}));

trainersRouter.put("/me/trainings/:id/documentation", authorizeActiveRole(ROLES.TRAINER), authorizedBusinessHandler({ roles: ["trainer"] }, async (auth, req, res) => {
  let profile = await TrainerProfile.findOne({ where: { keycloak_subject: auth.userId } });
  if (!profile && auth.email) profile = await TrainerProfile.findOne({ where: { email: auth.email } });
  if (!profile) throw new AppError(404, "Trainer profile not found");
  if (profile.status !== "ACTIVE") throw new AppError(403, "Active Trainer profile is required");
  await assertCanEditAssignedTraining(profile.id, req.params.id);

  const assignedTrainings = await findTrainingsInTrainerScope(profile.id);
  if (!assignedTrainings.some((item) => item.id === req.params.id)) throw new AppError(404, "Assigned Training not found");

  const fileName = typeof req.body?.fileName === "string" ? req.body.fileName.trim() : "";
  const contentBase64 = typeof req.body?.contentBase64 === "string" ? req.body.contentBase64 : "";
  if (!fileName || fileName.length > 255 || !contentBase64 || contentBase64.length > 14_000_000) {
    throw new AppError(400, "Choose a JPG or PNG photo up to 10 MB");
  }
  const extension = fileName.toLowerCase().split(".").pop();
  if (extension !== "jpg" && extension !== "jpeg" && extension !== "png") throw new AppError(400, "Only JPG and PNG photos are allowed");
  const buffer = Buffer.from(contentBase64, "base64");
  if (!buffer.length || buffer.length > 10 * 1024 * 1024 || buffer.toString("base64").replace(/=+$/, "") !== contentBase64.replace(/=+$/, "")) {
    throw new AppError(400, "Photo must be a valid file up to 10 MB");
  }
  const isPng = buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isJpeg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if ((extension === "png" && !isPng) || ((extension === "jpg" || extension === "jpeg") && !isJpeg)) {
    throw new AppError(400, "Photo contents do not match its file type");
  }

  const training = await Training.findByPk(req.params.id);
  if (!training) throw new AppError(404, "Assigned Training not found");
  const blob = await uploadBlob({
    container: "image",
    blobName: `training-documentation/${training.id}/${randomUUID()}.${extension === "jpeg" ? "jpg" : extension}`,
    buffer,
    contentType: isPng ? "image/png" : "image/jpeg",
    downloadName: fileName,
  });
  const oldBlobKey = training.documentation_photo_blob_key;
  try {
    await training.update({ documentation_photo_blob_key: blob.blobKey });
  } catch (error) {
    await deleteBlob(blob.blobKey).catch(() => undefined);
    throw error;
  }
  if (oldBlobKey && isAzureBlobKey(oldBlobKey)) await deleteBlob(oldBlobKey).catch((error) => console.warn("Could not delete replaced training documentation photo", error));
  return res.json({ success: true, trainingId: training.id });
}));

trainersRouter.get(
  "/me/trainings/:id/recap-pdf",
  authorizeActiveRole(ROLES.TRAINER, ROLES.ADMIN, ROLES.PIC),
  authorizedBusinessHandler({ roles: ["trainer", "admin", "pic"] }, async (auth, req, res) => {
    try {
      res.set("Cache-Control", "no-store");
      const training = await Training.findByPk(req.params.id);
      if (!training) throw new AppError(404, "Training not found");
      await assertPicReportAccess(auth, training.id, training.account_id, training.status);
      await assertTrainerReportAccess(auth, training.id, training.status);

      const lang = (req.query.lang as string)?.toLowerCase() === "id" ? "id" : "en";
      let sections: {
        executiveSummary?: boolean;
        prePostResults?: boolean;
        courseOutline?: boolean;
        attendanceList?: boolean;
        individualEvaluation?: boolean;
        classEvaluation?: boolean;
      } | undefined = undefined;
      if (req.query.sections) {
        const parts = String(req.query.sections).split(",");
        sections = {
          executiveSummary: parts.includes("executiveSummary"),
          prePostResults: parts.includes("prePostResults"),
          courseOutline: parts.includes("courseOutline"),
          attendanceList: parts.includes("attendanceList"),
          individualEvaluation: parts.includes("individualEvaluation"),
          classEvaluation: parts.includes("classEvaluation"),
        };
      }
      const publishedTest = await TrainingAssessment.findOne({
        where: { training_id: training.id, status: "PUBLISHED", kind: { [Op.in]: ["PRE_TEST", "POST_TEST"] } },
        attributes: ["id"],
      });
      if (!publishedTest) sections = { ...(sections ?? {}), prePostResults: false };
      const availabilityMap = await getTrainingReportAvailabilityMap([training]);
      const availability = availabilityMap.get(training.id);
      if (availability) {
        const requestedKeys = (Object.keys(REPORT_SECTION_LABELS) as ReportSectionKey[]).filter(
          (key) => !sections || sections[key] !== false,
        );
        const missingSections = requestedKeys.filter((key) => !availability[key]).map((key) => REPORT_SECTION_LABELS[key]);
        if (missingSections.length > 0) {
          throw new AppError(409, `Cannot download report: missing data for ${missingSections.join(", ")}. Uncheck missing sections or wait until data is inputted.`);
        }
      }
      const recapData = await getRecapData(req.params.id);
      const includeCourseOutline = !sections || sections.courseOutline !== false;
      const outlinePdf = includeCourseOutline ? await getRecapOutlinePdf(req.params.id) : undefined;
      const coverPhoto = training.documentation_photo_blob_key && isAzureBlobKey(training.documentation_photo_blob_key)
        ? await downloadBlob(training.documentation_photo_blob_key)
        : undefined;
      const pdfBuffer = await generateRecapPdf(recapData, lang, sections, outlinePdf, coverPhoto);

      const safeFilename = `Training_Report_${lang.toUpperCase()}_${recapData.courseName.replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`;
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${safeFilename}"`);
      res.setHeader("Content-Length", pdfBuffer.length);
      return res.end(pdfBuffer);
    } catch (err) {
      console.error("RECAP PDF ERROR:", err);
      throw err;
    }
  })
);

trainersRouter.get(
  "/me/trainings/:id/recap-data",
  authorizeActiveRole(ROLES.TRAINER, ROLES.ADMIN, ROLES.PIC),
  authorizedBusinessHandler({ roles: ["trainer", "admin", "pic"] }, async (auth, req, res) => {
    try {
      res.set("Cache-Control", "no-store");
      const training = await Training.findByPk(req.params.id);
      if (!training) throw new AppError(404, "Training not found");
      await assertPicReportAccess(auth, training.id, training.account_id, training.status);
      await assertTrainerReportAccess(auth, training.id, training.status);

      const recapData = await getRecapData(req.params.id);
      return res.json(recapData);
    } catch (err) {
      console.error("RECAP DATA ERROR:", err);
      throw err;
    }
  })
);

trainersRouter.get(
  "/",
  authorizeActiveRole(ROLES.ADMIN),
  authorizeCapability("TRAINER", ACCESS_ACTIONS.VIEW),
  authorizedBusinessHandler({ resourceGroup: "TRAINER", action: ACCESS_ACTIONS.VIEW, roles: ["admin"] }, async (auth, req, res) => {
    res.set("Cache-Control", "no-store");
    const page = pageNumber(req.query.page, 1, 1_000_000);
    const pageSize = pageNumber(req.query.pageSize, 8, 100);
    if (!page || !pageSize) return res.status(400).json({ message: "Invalid pagination" });
    const search = req.query.search;
    const specialization = req.query.specialization;
    const status = req.query.status ?? "ALL";
    if (search !== undefined && (typeof search !== "string" || search.length > 150))
      return res.status(400).json({ message: "Invalid search" });
    if (
      specialization !== undefined &&
      (typeof specialization !== "string" || specialization.length > 255)
    )
      return res.status(400).json({ message: "Invalid specialization filter" });
    if (!["ALL", "PENDING", "ACTIVE", "INACTIVE"].includes(String(status)))
      return res.status(400).json({ message: "Invalid status filter" });
    const pattern = search ? `%${String(search).replace(/[\\%_]/g, "\\$&")}%` : undefined;
    const where = {
      ...(pattern ? {
        [Op.or]: [
          { trainer_code: { [Op.iLike]: pattern } },
          { name: { [Op.iLike]: pattern } },
          { email: { [Op.iLike]: pattern } },
          { specialization: { [Op.iLike]: pattern } },
        ]
      } : {}),
      ...(specialization ? { specialization } : {}),
      ...(status !== "ALL" ? { status: String(status) } : {}),
    };
    const { count: total, rows: profiles } = await TrainerProfile.findAndCountAll({
      where,
      order: [["trainer_code", "ASC"], ["name", "ASC"]],
      limit: pageSize,
      offset: (page - 1) * pageSize,
    });
    const trainerIds = profiles.map((row) => row.id);
    const assignments = await loadTrainerAssignments(trainerIds);
    const now = new Date();
    const currentYear = now.getUTCFullYear();
    const currentMonth = now.getUTCMonth();
    const stats = new Map<string, { yearly: Set<string>; monthly: Set<string>; history: Set<string> }>();
    for (const assignment of assignments) {
      const value = stats.get(assignment.trainer_profile_id) ?? { yearly: new Set<string>(), monthly: new Set<string>(), history: new Set<string>() };
      value.history.add(assignment.training_id);
      const assignedAt = new Date(assignment.assigned_at);
      if (assignedAt.getUTCFullYear() === currentYear) {
        value.yearly.add(assignment.training_id);
        if (assignedAt.getUTCMonth() === currentMonth) value.monthly.add(assignment.training_id);
      }
      stats.set(assignment.trainer_profile_id, value);
    }
    const [certificationMap, ratingMap] = await Promise.all([
      loadCertifications(trainerIds),
      loadTrainerRatings(trainerIds),
    ]);
    const keycloakTrainers = await keycloakAccountProvisioner.listRoleMembers(ROLES.TRAINER, true);
    const identities = new Map(keycloakTrainers.map((user) => [user.userId, user]));
    const items = profiles.map((profile) => {
      const row = profile.get({ plain: true }) as Record<string, unknown>;
      const identity = identities.get(String(row.keycloak_subject));
      const counts = stats.get(profile.id);
      return {
        ...row,
        name:
          row.name ??
          ([identity?.firstName, identity?.lastName].filter(Boolean).join(" ") ||
            identity?.username ||
            null),
        email: row.email ?? identity?.email ?? null,
        rating: ratingMap.get(String(row.id)) || Number(row.rating ?? 0),
        yearly_class_count: counts?.yearly.size ?? 0,
        monthly_class_count: counts?.monthly.size ?? 0,
        training_history_count: counts?.history.size ?? 0,
        certifications: certificationMap.get(String(row.id)) ?? [],
      };
    });
    return res.json({ items, page, pageSize, total });
  })
);

trainersRouter.post(
  "/portal-login",
  authorizeActiveRole(ROLES.TRAINER),
  authorizedBusinessHandler({ roles: ["trainer"] }, async (auth, req, res) => {
    await TrainerProfile.update({
      first_login_at: fn("COALESCE", col("first_login_at"), fn("NOW")),
      status: "ACTIVE",
    }, { where: { keycloak_subject: req.auth!.userId, status: { [Op.ne]: "INACTIVE" } } });
    return res.status(204).end();
  })
);

trainersRouter.post(
  "/",
  authorizeActiveRole(ROLES.ADMIN),
  authorizeCapability("TRAINER", ACCESS_ACTIONS.CREATE),
  authorizedBusinessHandler({ resourceGroup: "TRAINER", action: ACCESS_ACTIONS.CREATE, roles: ["admin"] }, async (auth, req, res) => {
    const body = req.body ?? {};
    if (!validateInput(body))
      return res
        .status(400)
        .json({
          message:
            "Trainer code, name, valid email, specialization, and valid certifications are required.",
        });
    const trainerCode = String(body.trainerCode).trim();
    const name = String(body.name).trim();
    const email = String(body.email).trim().toLowerCase();
    const specialization = String(body.specialization).trim();
    const rating = 0;
    const certifications = body.certifications as CertificationInput[];
    const existingCode = await TrainerProfile.findOne({ attributes: ["id"], where: { trainer_code: trainerCode } });
    if (existingCode)
      return res.status(409).json({ message: "Trainer code is already in use." });
    const matchingIdentities = await keycloakAccountProvisioner.findUsersByEmail(email);
    if (matchingIdentities.length > 1)
      return res.status(409).json({ message: "Multiple Keycloak accounts use this email address; resolve the duplicate accounts first." });
    const existingIdentity = matchingIdentities[0] ?? null;
    if (existingIdentity && !existingIdentity.enabled)
      return res.status(409).json({ message: "The existing Keycloak account is disabled. Enable it before linking it as a Trainer." });
    if (existingIdentity) {
      const existingProfile = await TrainerProfile.findOne({
        attributes: ["id"],
        where: { [Op.or]: [{ keycloak_subject: existingIdentity.userId }, { email }] },
      });
      if (existingProfile)
        return res.status(409).json({ message: "A Trainer profile is already linked to this account or email." });
    }
    const { firstName, lastName } = nameParts(name);
    let subject: string | null = null;
    let createdKeycloakAccount = false;
    let addedTrainerRole = false;
    try {
      let status: TrainerProfile["status"];
      let firstLoginAt: Date | null;
      let expiresAt: Date | null;
      if (existingIdentity) {
        subject = existingIdentity.userId;
        const roles = await keycloakAccountProvisioner.getBusinessRoles(subject);
        if (!roles.includes(ROLES.TRAINER)) {
          await keycloakAccountProvisioner.setBusinessRole(subject, ROLES.TRAINER, true);
          addedTrainerRole = true;
        }
        // Reuse the existing login as-is: do not reset its password or send a
        // new activation email when an Admin links a pre-existing account.
        status = "ACTIVE";
        firstLoginAt = new Date();
        expiresAt = null;
      } else {
        const identity = await keycloakAccountProvisioner.createAccount({
          username: email,
          email,
          firstName,
          lastName,
          role: ROLES.TRAINER,
          source: ACCOUNT_SOURCES.AUTOMATIC,
        });
        subject = identity.userId;
        createdKeycloakAccount = true;
        await keycloakAccountProvisioner.updateIdentity(subject, {
          username: email,
          email,
          firstName,
          lastName,
        });
        await keycloakAccountProvisioner.setRequiredActions(subject, ["UPDATE_PASSWORD"]);
        await keycloakAccountProvisioner.ensureAccountSource(subject, ACCOUNT_SOURCES.AUTOMATIC);
        const activation = await activateRequiredActionsEmail(subject, email, name);
        status = "PENDING";
        firstLoginAt = null;
        expiresAt = activation.expiresAt;
      }
      const transaction = await sequelize.transaction();
      try {
        const profile = await TrainerProfile.create(
          {
            id: randomUUID(),
            keycloak_subject: subject,
            trainer_code: trainerCode,
            name,
            email,
            specialization,
            rating,
            certification_expired: null,
            status,
            first_login_at: firstLoginAt,
            activation_expires_at: expiresAt,
          },
          { transaction }
        );
        await TrainerCertification.bulkCreate(certifications.map((certification) => ({
          id: randomUUID(),
          trainer_profile_id: profile.id,
          name: certification.name.trim(),
          expires_at: certification.expiresAt,
        })), { transaction });
        await appendRequestAuditTrail(
          req,
          {
            action: "CREATE",
            objectType: "TRAINER_PROFILE",
            objectId: profile.id,
            after: {
              trainer_code: trainerCode,
              name,
              email,
              specialization,
              rating,
              status,
              certifications,
            },
            processName: "trainer-create",
          },
          transaction
        );
        await transaction.commit();
        return res
          .status(201)
          .json({
            item: {
              id: profile.id,
              trainer_code: trainerCode,
              name,
              email,
              specialization,
              rating,
              status,
              first_login_at: firstLoginAt,
              activation_expires_at: expiresAt,
              certifications,
            },
          });
      } catch (error) {
        await transaction.rollback();
        throw error;
      }
    } catch (error) {
      if (subject && createdKeycloakAccount) {
        await keycloakAccountProvisioner
          .setBusinessRole(subject, ROLES.TRAINER, false)
          .catch(() => undefined);
        await keycloakAccountProvisioner.deleteAccount(subject).catch(() => undefined);
      } else if (subject && addedTrainerRole) {
        await keycloakAccountProvisioner.setBusinessRole(subject, ROLES.TRAINER, false).catch(() => undefined);
      }
      if ((error as { name?: string }).name === "SequelizeUniqueConstraintError")
        return res.status(409).json({ message: "Trainer code or email is already in use." });
      throw error;
    }
  })
);

trainersRouter.get(
  "/:id",
  authorizeActiveRole(ROLES.ADMIN),
  authorizeCapability("TRAINER", ACCESS_ACTIONS.VIEW),
  authorizedBusinessHandler({ resourceGroup: "TRAINER", action: ACCESS_ACTIONS.VIEW, roles: ["admin"] }, async (auth, req, res) => {
    const profile = await TrainerProfile.findByPk(req.params.id);
    if (!profile) return res.status(404).json({ message: "Trainer not found." });
    const [trainingRows, certificationMap, ratingMap] = await Promise.all([
      (async () => {
        const [direct, session] = await Promise.all([
          TrainingTrainerAssignment.findAll({ attributes: ["training_id", "assigned_at"], where: { trainer_profile_id: profile.id, ended_at: null } }),
          SessionTrainerAssignment.findAll({
            attributes: ["assigned_at"],
            where: { trainer_profile_id: profile.id, ended_at: null },
            include: [{ model: TrainingSession, as: "session", attributes: ["training_id"], required: true }],
          }),
        ]);
        const latestAssignedAt = new Map<string, Date>();
        for (const row of direct) {
          const previous = latestAssignedAt.get(row.training_id);
          if (!previous || row.assigned_at > previous) latestAssignedAt.set(row.training_id, row.assigned_at);
        }
        for (const row of session) {
          const trainingId = (row.get("session") as TrainingSession).training_id;
          const previous = latestAssignedAt.get(trainingId);
          if (!previous || row.assigned_at > previous) latestAssignedAt.set(trainingId, row.assigned_at);
        }
        if (!latestAssignedAt.size) return [];
        const trainings = await Training.findAll({
          attributes: ["id", "name", "status"],
          where: { id: { [Op.in]: [...latestAssignedAt.keys()] }, status: { [Op.in]: ["SCHEDULED", "ONGOING"] } },
          include: [{ model: Course, as: "course", attributes: ["name"], required: true }],
        });
        return trainings.map((training) => ({
          id: training.id,
          name: training.name,
          course_name: (training.get("course") as Course).name,
          status: training.status,
          assigned_at: latestAssignedAt.get(training.id),
        })).sort((left, right) => new Date(right.assigned_at!).getTime() - new Date(left.assigned_at!).getTime());
      })(),
      loadCertifications([profile.id]),
      loadTrainerRatings([profile.id]),
    ]);
    const [identity, assignmentHistory] = await Promise.all([
      keycloakAccountProvisioner.getIdentity(profile.keycloak_subject),
      loadTrainerAssignments([profile.id]),
    ]);
    const historyCount = new Set(assignmentHistory.map((row) => row.training_id)).size;
    return res.json({
      item: {
        id: profile.id,
        trainer_code: profile.trainer_code,
        name:
          profile.name ??
          ([identity.firstName, identity.lastName].filter(Boolean).join(" ") || identity.username),
        email: profile.email ?? identity.email ?? null,
        specialization: profile.specialization,
        rating: ratingMap.get(profile.id) || Number(profile.rating ?? 0),
        status: profile.status,
        first_login_at: profile.first_login_at,
        activation_expires_at: profile.activation_expires_at,
        training_history_count: historyCount,
        certifications: certificationMap.get(profile.id) ?? [],
      },
      trainings: trainingRows,
    });
  })
);

trainersRouter.post(
  "/:id/resend-activation",
  authorizeActiveRole(ROLES.ADMIN),
  authorizeCapability("TRAINER", ACCESS_ACTIONS.EDIT),
  authorizedBusinessHandler({ resourceGroup: "TRAINER", action: ACCESS_ACTIONS.EDIT, roles: ["admin"] }, async (auth, req, res) => {
    const profile = await TrainerProfile.findByPk(req.params.id);
    if (!profile) return res.status(404).json({ message: "Trainer not found." });
    if (profile.status !== "PENDING" || profile.first_login_at)
      return res
        .status(409)
        .json({
          message: "An activation email can only be resent to a Trainer who has not logged in.",
        });
    if (profile.activation_expires_at && profile.activation_expires_at.getTime() > Date.now())
      return res.status(409).json({ message: "The current activation link is still valid." });
    const identity = await keycloakAccountProvisioner.getIdentity(profile.keycloak_subject);
    const activationEmail = profile.email ?? identity.email;
    if (!activationEmail)
      return res.status(409).json({ message: "The Trainer account has no email address for activation." });
    await keycloakAccountProvisioner.setRequiredActions(profile.keycloak_subject, [
      "UPDATE_PASSWORD",
    ]);
    const trainerName =
      profile.name ??
      ([identity.firstName, identity.lastName].filter(Boolean).join(" ") || identity.username);
    const activation = await activateRequiredActionsEmail(profile.keycloak_subject, activationEmail, trainerName);
    const expiresAt = activation.expiresAt;
    const before = { activation_expires_at: profile.activation_expires_at?.toISOString() ?? null };
    await profile.update({ activation_expires_at: expiresAt });
    await appendRequestAuditTrail(req, {
      action: "UPDATE",
      objectType: "TRAINER_PROFILE",
      objectId: profile.id,
      before,
      after: { activation_expires_at: expiresAt?.toISOString() ?? null },
      processName: "trainer-activation-resend",
    });
    return res.status(202).json({ message: activation.sent ? "Activation email sent" : "Activation email template is inactive", expiresAt });
  })
);

trainersRouter.put(
  "/:id",
  authorizeActiveRole(ROLES.ADMIN),
  authorizeCapability("TRAINER", ACCESS_ACTIONS.EDIT),
  authorizedBusinessHandler({ resourceGroup: "TRAINER", action: ACCESS_ACTIONS.EDIT, roles: ["admin"] }, async (auth, req, res) => {
    const body = req.body ?? {};
    if (!validateInput(body, true))
      return res
        .status(400)
        .json({
          message: "Trainer name, specialization, status, and valid certifications are required.",
        });
    const profile = await TrainerProfile.findByPk(req.params.id);
    if (!profile) return res.status(404).json({ message: "Trainer not found." });
    if (profile.status === "PENDING" && body.status !== "PENDING")
      return res
        .status(409)
        .json({ message: "Pending status is managed by the portal activation flow." });
    if (profile.status !== "PENDING" && body.status === "PENDING")
      return res
        .status(400)
        .json({ message: "Pending status is managed by the portal activation flow." });
    const name = String(body.name).trim();
    const specialization = String(body.specialization).trim();
    const nextStatus = String(body.status) as "PENDING" | "ACTIVE" | "INACTIVE";
    const certifications = body.certifications as CertificationInput[];
    const previousCertifications = await TrainerCertification.findAll({
      attributes: ["name", "expires_at"],
      where: { trainer_profile_id: profile.id },
      order: [["expires_at", "ASC"], ["name", "ASC"]],
      raw: true,
    }) as unknown as Array<{ name: string; expires_at: string | Date }>;
    const before = {
      name: profile.name,
      specialization: profile.specialization,
      status: profile.status,
      certifications: previousCertifications.map((item) => ({
        name: item.name,
        expiresAt: String(item.expires_at).slice(0, 10),
      })),
    };
    const nextCertifications = certifications.map((item) => ({
      name: item.name.trim(),
      expiresAt: item.expiresAt,
    }));
    const after = { name, specialization, status: nextStatus, certifications: nextCertifications };
    if (JSON.stringify(before) === JSON.stringify(after)) {
      const ratingMap = await loadTrainerRatings([profile.id]);
      return res.json({
        item: {
          id: profile.id,
          trainer_code: profile.trainer_code,
          name,
          email: profile.email,
          specialization,
          rating: ratingMap.get(profile.id) || Number(profile.rating ?? 0),
          status: nextStatus,
          first_login_at: profile.first_login_at,
        },
      });
    }
    const identity = await keycloakAccountProvisioner.getIdentity(profile.keycloak_subject);
    const changes = { name, specialization, status: nextStatus };
    const changeStatus = profile.status !== nextStatus;
    if (changeStatus)
      await keycloakAccountProvisioner.setBusinessRole(
        profile.keycloak_subject,
        ROLES.TRAINER,
        nextStatus === "ACTIVE"
      );
    const { firstName, lastName } = nameParts(name);
    try {
      await keycloakAccountProvisioner.updateIdentity(profile.keycloak_subject, {
        username: identity.username,
        email: profile.email ?? identity.email ?? identity.username,
        firstName,
        lastName,
      });
      const transaction = await sequelize.transaction();
      try {
        await profile.update(changes, { transaction });
        await TrainerCertification.destroy({ where: { trainer_profile_id: profile.id }, transaction });
        await TrainerCertification.bulkCreate(certifications.map((certification) => ({
          id: randomUUID(),
          trainer_profile_id: profile.id,
          name: certification.name.trim(),
          expires_at: certification.expiresAt,
        })), { transaction });
        await appendRequestAuditTrail(
          req,
          {
            action: "UPDATE",
            objectType: "TRAINER_PROFILE",
            objectId: profile.id,
            before,
            after,
            processName: "trainer-update",
          },
          transaction
        );
        await transaction.commit();
      } catch (error) {
        await transaction.rollback();
        throw error;
      }
    } catch (error) {
      if (changeStatus)
        await keycloakAccountProvisioner
          .setBusinessRole(profile.keycloak_subject, ROLES.TRAINER, profile.status === "ACTIVE")
          .catch(() => undefined);
      await keycloakAccountProvisioner
        .updateIdentity(profile.keycloak_subject, {
          username: identity.username,
          email: profile.email ?? identity.email ?? identity.username,
          firstName: identity.firstName ?? "",
          lastName: identity.lastName ?? "",
        })
        .catch(() => undefined);
      throw error;
    }
    const ratingMap = await loadTrainerRatings([profile.id]);
    return res.json({
      item: {
        id: profile.id,
        trainer_code: profile.trainer_code,
        name,
        email: profile.email,
        specialization,
        rating: ratingMap.get(profile.id) || Number(profile.rating ?? 0),
        status: nextStatus,
        first_login_at: profile.first_login_at,
      },
    });
  })
);

trainersRouter.delete(
  "/:id",
  authorizeActiveRole(ROLES.ADMIN),
  authorizeCapability("TRAINER", ACCESS_ACTIONS.DELETE),
  authorizedBusinessHandler({ resourceGroup: "TRAINER", action: ACCESS_ACTIONS.DELETE, roles: ["admin"] }, async (auth, req, res) => {
    const profile = await TrainerProfile.findByPk(req.params.id);
    if (!profile) return res.status(404).json({ message: "Trainer not found." });
    if (await TrainerBooking.count({ where: { trainer_profile_id: profile.id } }))
      return res.status(409).json({ message: "Trainer cannot be deleted because this Trainer has booking history. Deactivate the Trainer instead." });
    const assignments = await loadTrainerAssignments([profile.id]);
    const historyCount = new Set(assignments.map((row) => row.training_id)).size;
    if (historyCount > 0)
      return res
        .status(409)
        .json({
          message: `Trainer cannot be deleted because this Trainer has ${historyCount} training record${historyCount === 1 ? "" : "s"}. Deactivate the Trainer instead.`,
        });
    let keycloakAccountMissing = false;
    try {
      const roles = await keycloakAccountProvisioner.getBusinessRoles(profile.keycloak_subject);
      if (roles.some((role) => role !== ROLES.TRAINER))
        return res
          .status(409)
          .json({
            message:
              "The account has another business role and cannot be permanently deleted as a Trainer.",
          });
    } catch (error) {
      if (error instanceof KeycloakProvisioningError && error.upstreamStatusCode === 404) {
        // An administrator may have removed the identity directly in Keycloak.
        // The MIS profile is now an orphan and should still be removable.
        keycloakAccountMissing = true;
      } else {
        throw error;
      }
    }

    // Keycloak deletion is idempotent (404 is accepted), so a failed DB transaction can be retried.
    if (!keycloakAccountMissing) await keycloakAccountProvisioner.deleteAccount(profile.keycloak_subject);
    const transaction = await sequelize.transaction();
    try {
      await appendRequestAuditTrail(
        req,
        {
          action: "DELETE",
          objectType: "TRAINER_PROFILE",
          objectId: profile.id,
          before: {
            trainer_code: profile.trainer_code,
            name: profile.name,
            email: profile.email,
            specialization: profile.specialization,
            status: profile.status,
            keycloak_subject: profile.keycloak_subject,
            keycloak_account_deleted: true,
          },
          processName: "trainer-delete",
        },
        transaction
      );
      await profile.destroy({ transaction });
      await transaction.commit();
      return res.status(204).end();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  })
);
