import { randomUUID } from "node:crypto";
import { Router } from "express";
import Joi from "joi";
import { Op } from "sequelize";
import { ROLES } from "@mis/shared-types";
import { sequelize } from "../../database/sequelize";
import { Account, Attendance, BookingRoom, Certificate, Course, Participant, Room, SessionTrainerAssignment, StudentMasterProfile, TrainerProfile, Training, TrainingSession, TrainingTrainerAssignment } from "../../database/models";
import { AppError } from "../../errors/app-error";
import { authorizeActiveRole } from "../../middlewares/authorize.middleware";
import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";
import { validateBody } from "../../utils/joi-validation";
import { appendRequestAuditTrail } from "../audit-trail/audit-trail.service";
import { recordExpiredAttendance } from "./attendance.service";

export const attendanceRouter = Router();

const classCodeBody = Joi.object({
  classCode: Joi.string().pattern(/^E\d{3}$/).required(),
}).unknown(false);

attendanceRouter.get("/me", authorizeActiveRole(ROLES.STUDENT), authorizedBusinessHandler({ roles: [ROLES.STUDENT] }, async (auth, _req, res) => {
  res.set("Cache-Control", "no-store");
  const profile = await StudentMasterProfile.findOne({ where: { keycloak_subject: auth.userId, portal_enabled: true }, include: [{ model: Account, as: "account", attributes: ["name"], required: false }] });
  if (!profile) throw new AppError(404, "Student profile not found");
  const profileData = { accountName: (profile.get("account") as Account | null)?.name ?? null,
    companyRole: profile.company_role, createdAt: profile.created_at };
  const emptySummary = { finishedCourses: 0, certificates: 0, attendedSessions: 0, totalSessions: 0 };

  const participants = await Participant.findAll({
    where: { student_subject: auth.userId },
    attributes: ["id", "training_id"],
  });
  if (!participants.length) return res.json({ items: [], summary: emptySummary, profile: profileData });

  const participantIds = participants.map(item => item.id);
  const trainingIds = [...new Set(participants.map(item => item.training_id))];
  await recordExpiredAttendance();
  const trainings = await Training.findAll({
    where: { id: { [Op.in]: trainingIds }, status: { [Op.notIn]: ["DRAFT", "CANCELLED"] } },
    order: [["created_at", "DESC"]],
  });
  if (!trainings.length) return res.json({ items: [], summary: emptySummary, profile: profileData });

  const actualTrainingIds = trainings.map(item => item.id);
  const [sessions, courses, trainerAssignments, certificateCount] = await Promise.all([
    TrainingSession.findAll({ where: { training_id: { [Op.in]: actualTrainingIds } }, order: [["starts_at", "ASC"], ["session_number", "ASC"]] }),
    Course.findAll({ where: { id: { [Op.in]: [...new Set(trainings.map(item => item.course_id))] } }, attributes: ["id", "name"] }),
    TrainingTrainerAssignment.findAll({ where: { training_id: { [Op.in]: actualTrainingIds }, ended_at: null }, attributes: ["training_id", "trainer_profile_id", "assignment_type"], order: [["assigned_at", "DESC"]] }),
    Certificate.count({ where: { participant_id: { [Op.in]: participantIds }, publish_date: { [Op.ne]: null } } }),
  ]);
  const sessionIds = sessions.map(item => item.id);
  const [sessionTrainerAssignments, bookings] = await Promise.all([
    sessionIds.length ? SessionTrainerAssignment.findAll({ where: { session_id: { [Op.in]: sessionIds }, ended_at: null }, attributes: ["session_id", "trainer_profile_id", "assignment_type"], order: [["assigned_at", "DESC"]] }) : [],
    sessionIds.length ? BookingRoom.findAll({ where: { session_id: { [Op.in]: sessionIds } }, attributes: ["session_id", "room_id"] }) : [],
  ]);
  const trainerIds = [...new Set([...trainerAssignments, ...sessionTrainerAssignments].map(item => item.trainer_profile_id))];
  const trainers = trainerIds.length ? await TrainerProfile.findAll({ where: { id: { [Op.in]: trainerIds } }, attributes: ["id", "name"] }) : [];
  const rooms = bookings.length ? await Room.findAll({ where: { id: { [Op.in]: [...new Set(bookings.map(item => item.room_id))] } }, attributes: ["id", "name"] }) : [];
  const attendances = sessions.length ? await Attendance.findAll({
    where: { participant_id: { [Op.in]: participantIds }, session_id: { [Op.in]: sessions.map(item => item.id) } },
    attributes: ["participant_id", "session_id", "status", "checkin_time"],
  }) : [];
  const courseNames = new Map(courses.map(item => [item.id, item.name]));
  const trainerNames = new Map(trainers.map(item => [item.id, item.name]));
  const primaryTrainerByTraining = new Map<string, string>();
  for (const assignment of trainerAssignments) {
    if (assignment.assignment_type === "PRIMARY" && !primaryTrainerByTraining.has(assignment.training_id)) {
      primaryTrainerByTraining.set(assignment.training_id, trainerNames.get(assignment.trainer_profile_id) ?? "");
    }
  }
  const substituteBySession = new Map<string, string>();
  for (const assignment of sessionTrainerAssignments) {
    if (assignment.assignment_type === "SUBSTITUTE" && !substituteBySession.has(assignment.session_id)) {
      substituteBySession.set(assignment.session_id, trainerNames.get(assignment.trainer_profile_id) ?? "");
    }
  }
  const roomNames = new Map(rooms.map(item => [item.id, item.name]));
  const roomBySession = new Map<string, string | null>();
  for (const booking of bookings) {
    if (!roomBySession.has(booking.session_id)) roomBySession.set(booking.session_id, roomNames.get(booking.room_id) ?? null);
  }
  const participantByTraining = new Map(participants.map(item => [item.training_id, item.id]));
  const attendanceBySession = new Map(attendances.map(item => [`${item.participant_id}:${item.session_id}`, item]));
  const completedSessions = sessions.filter(session => new Date(session.ends_at).getTime() <= Date.now());
  const attendedSessions = completedSessions.filter(session => {
    const participantId = participantByTraining.get(session.training_id);
    const status = attendanceBySession.get(`${participantId}:${session.id}`)?.status;
    return status === "PRESENT" || status === "LATE";
  }).length;

  return res.json({ summary: { finishedCourses: trainings.filter(training => training.status === "COMPLETED").length,
    certificates: certificateCount, attendedSessions, totalSessions: completedSessions.length }, profile: profileData,
    items: trainings.map(training => ({
    trainingId: training.id,
    name: training.name,
    courseName: courseNames.get(training.course_id) ?? training.name,
    year: training.class_code_year,
    trainingType: training.training_type,
    trainerName: primaryTrainerByTraining.get(training.id) || sessions.filter(session => session.training_id === training.id).map(session => substituteBySession.get(session.id)).find(Boolean) || null,
    roomName: sessions.filter(session => session.training_id === training.id).map(session => roomBySession.get(session.id)).find(Boolean) ?? null,
    status: training.status,
    sessions: sessions.filter(session => session.training_id === training.id).map(session => {
      const attendance = attendanceBySession.get(`${participantByTraining.get(training.id)}:${session.id}`);
      return {
        id: session.id,
        number: session.session_number,
        startsAt: session.starts_at,
        endsAt: session.ends_at,
        trainerName: substituteBySession.get(session.id) || primaryTrainerByTraining.get(training.id) || null,
        roomName: roomBySession.get(session.id) ?? null,
        status: attendance?.status ?? "WAITING",
        checkInAt: attendance?.checkin_time ?? null,
      };
    }),
  })) });
}));

attendanceRouter.post("/me/sessions/:sessionId/check-in", authorizeActiveRole(ROLES.STUDENT), authorizedBusinessHandler({ roles: [ROLES.STUDENT] }, async (auth, req, res) => {
  res.set("Cache-Control", "no-store");
  const { error: idError } = Joi.string().guid({ version: ["uuidv4", "uuidv5"] }).required().validate(req.params.sessionId);
  if (idError) throw new AppError(400, "Choose a valid Training session");
  const { classCode } = validateBody<{ classCode: string }>(classCodeBody, req.body);
  const profile = await StudentMasterProfile.findOne({ where: { keycloak_subject: auth.userId, portal_enabled: true }, attributes: ["id"] });
  if (!profile) throw new AppError(404, "Student profile not found");

  const checkedInAt = await sequelize.transaction(async transaction => {
    const session = await TrainingSession.findByPk(req.params.sessionId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!session) throw new AppError(404, "Training session not found");
    const training = await Training.findByPk(session.training_id, { transaction });
    if (!training || ["DRAFT", "CANCELLED"].includes(training.status)) throw new AppError(404, "Training session is not available");

    const participant = await Participant.findOne({
      where: { training_id: training.id, student_subject: auth.userId },
      attributes: ["id"],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!participant) throw new AppError(404, "You are not enrolled in this Training");

    const now = new Date();
    if (now.getTime() < new Date(session.starts_at).getTime() || now.getTime() >= new Date(session.ends_at).getTime()) {
      throw new AppError(409, "Attendance check-in is available only during the scheduled session time");
    }
    if (!/^E\d{3}$/.test(training.class_code) || classCode !== training.class_code) {
      throw new AppError(400, "The Class Code does not match this Training");
    }

    const existing = await Attendance.findOne({ where: { participant_id: participant.id, session_id: session.id }, transaction, lock: transaction.LOCK.UPDATE });
    if (existing) throw new AppError(409, existing.status === "PRESENT" ? "You have already checked in for this session" : "Attendance for this session is closed");

    const attendance = await Attendance.create({
      id: randomUUID(),
      participant_id: participant.id,
      session_id: session.id,
      status: "PRESENT",
      checkin_time: now,
    }, { transaction });
    await appendRequestAuditTrail(req, {
      action: "CREATE",
      objectType: "ATTENDANCE",
      objectId: attendance.id,
      after: { participant_id: participant.id, training_id: training.id, session_id: session.id, status: "PRESENT", checkin_time: now.toISOString() },
      processName: "student-attendance-check-in",
    }, transaction);
    return now;
  });

  return res.status(201).json({ status: "PRESENT", checkInAt: checkedInAt.toISOString() });
}));
