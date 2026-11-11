import { randomUUID } from "node:crypto";
import { Router } from "express";
import Joi from "joi";
import { Op } from "sequelize";
import { ROLES } from "@mis/shared-types";
import { sequelize } from "../../database/sequelize";
import { Attendance, Course, Participant, StudentMasterProfile, Training, TrainingSession } from "../../database/models";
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
  const profile = await StudentMasterProfile.findOne({ where: { keycloak_subject: auth.userId, portal_enabled: true }, attributes: ["id"] });
  if (!profile) throw new AppError(404, "Student profile not found");

  const participants = await Participant.findAll({
    where: { student_subject: auth.userId },
    attributes: ["id", "training_id"],
  });
  if (!participants.length) return res.json({ items: [] });

  const participantIds = participants.map(item => item.id);
  const trainingIds = [...new Set(participants.map(item => item.training_id))];
  await recordExpiredAttendance();
  const trainings = await Training.findAll({
    where: { id: { [Op.in]: trainingIds }, status: { [Op.notIn]: ["DRAFT", "CANCELLED"] } },
    order: [["created_at", "DESC"]],
  });
  if (!trainings.length) return res.json({ items: [] });

  const actualTrainingIds = trainings.map(item => item.id);
  const [sessions, courses] = await Promise.all([
    TrainingSession.findAll({ where: { training_id: { [Op.in]: actualTrainingIds } }, order: [["starts_at", "ASC"], ["session_number", "ASC"]] }),
    Course.findAll({ where: { id: { [Op.in]: [...new Set(trainings.map(item => item.course_id))] } }, attributes: ["id", "name"] }),
  ]);
  const attendances = sessions.length ? await Attendance.findAll({
    where: { participant_id: { [Op.in]: participantIds }, session_id: { [Op.in]: sessions.map(item => item.id) } },
    attributes: ["participant_id", "session_id", "status", "checkin_time"],
  }) : [];
  const courseNames = new Map(courses.map(item => [item.id, item.name]));
  const participantByTraining = new Map(participants.map(item => [item.training_id, item.id]));
  const attendanceBySession = new Map(attendances.map(item => [`${item.participant_id}:${item.session_id}`, item]));

  return res.json({ items: trainings.map(training => ({
    trainingId: training.id,
    name: training.name,
    courseName: courseNames.get(training.course_id) ?? training.name,
    year: training.class_code_year,
    trainingType: training.training_type,
    status: training.status,
    sessions: sessions.filter(session => session.training_id === training.id).map(session => {
      const attendance = attendanceBySession.get(`${participantByTraining.get(training.id)}:${session.id}`);
      return {
        id: session.id,
        number: session.session_number,
        startsAt: session.starts_at,
        endsAt: session.ends_at,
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
