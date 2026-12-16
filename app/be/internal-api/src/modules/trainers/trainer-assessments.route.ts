import { randomUUID } from "node:crypto";
import { Router } from "express";
import Joi from "joi";
import { ROLES } from "@mis/shared-types";
import { Op } from "sequelize";
import { sequelize } from "../../database/sequelize";
import { Participant, TrainerParticipantAssessment, TrainerProfile, Training } from "../../database/models";
import { AppError } from "../../errors/app-error";
import { authorizeActiveRole } from "../../middlewares/authorize.middleware";
import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";
import { validateBody } from "../../utils/joi-validation";
import { appendRequestAuditTrail } from "../audit-trail/audit-trail.service";
import { assertCanEditAssignedTraining, findTrainingsInTrainerScope } from "../trainings/trainer-scope";
import { TRAINER_ASSESSMENT_CRITERIA } from "./recap-report/recap-report-readiness";

export const trainerAssessmentsRouter = Router();

const criteria = TRAINER_ASSESSMENT_CRITERIA;
const scoresSchema = Joi.object(Object.fromEntries(criteria.map(key => [key, Joi.number().integer().min(1).max(5).required()]))).length(criteria.length).unknown(false);
const bodySchema = Joi.object({
  assessments: Joi.array().items(Joi.object({ participantId: Joi.string().guid().required(), scores: scoresSchema.required(), note: Joi.string().allow("").max(5000).optional() }).unknown(false)).max(500).unique("participantId").optional(),
  trainerReportNote: Joi.string().allow("").max(10_000).optional(),
  trainerReportSuggestions: Joi.string().allow("").max(10_000).optional(),
}).min(1).unknown(false);

async function assignedTrainer(subject: string, email: string | undefined, trainingId: string) {
  let profile = await TrainerProfile.findOne({ where: { keycloak_subject: subject } });
  if (!profile && email) profile = await TrainerProfile.findOne({ where: { email } });
  if (!profile || !(await findTrainingsInTrainerScope(profile.id)).some(item => item.id === trainingId)) throw new AppError(404, "Assigned Training not found");
  return profile;
}

trainerAssessmentsRouter.get("/trainings/:id", authorizeActiveRole(ROLES.TRAINER), authorizedBusinessHandler({ roles: ["trainer"] }, async (auth, req, res) => {
  res.set("Cache-Control", "no-store");
  const profile = await assignedTrainer(auth.userId, auth.email, req.params.id);
  const training = await Training.findByPk(req.params.id);
  if (!training) throw new AppError(404, "Assigned Training not found");
  const [participants, rows] = await Promise.all([
    Participant.findAll({ where: { training_id: training.id }, attributes: ["id"] }),
    TrainerParticipantAssessment.findAll({ where: { training_id: training.id }, order: [["assessed_at", "ASC"]] }),
  ]);
  const participantIds = new Set(participants.map(item => item.id));
  return res.json({
    trainerReportNote: training.trainer_report_note,
    trainerReportSuggestions: training.trainer_report_suggestions,
    assessments: rows.filter(row => participantIds.has(row.participant_id)).map(row => ({ participantId: row.participant_id, scores: row.scores, note: row.note, assessedAt: row.assessed_at })),
    canAssess: training.status === "ONGOING" || training.status === "COMPLETED",
  });
}));

trainerAssessmentsRouter.put("/trainings/:id", authorizeActiveRole(ROLES.TRAINER), authorizedBusinessHandler({ roles: ["trainer"] }, async (auth, req, res) => {
  const body = validateBody<{ assessments?: Array<{ participantId: string; scores: Record<(typeof criteria)[number], number>; note?: string }>; trainerReportNote?: string; trainerReportSuggestions?: string }>(bodySchema, req.body);
  const profile = await assignedTrainer(auth.userId, auth.email, req.params.id);
  await assertCanEditAssignedTraining(profile.id, req.params.id);
  const saved = await sequelize.transaction(async transaction => {
    const training = await Training.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!training) throw new AppError(404, "Assigned Training not found");
    if (training.status !== "ONGOING" && training.status !== "COMPLETED") throw new AppError(409, "Participant assessments are available for ongoing and completed Training");

    const ids = body.assessments?.map(item => item.participantId) ?? [];
    if (ids.length) {
      const participants = await Participant.findAll({ where: { id: { [Op.in]: ids }, training_id: training.id }, attributes: ["id"], transaction, lock: transaction.LOCK.UPDATE });
      if (participants.length !== ids.length) throw new AppError(404, "One or more participants are not enrolled in this Training");
    }

    const results = [];
    for (const input of body.assessments ?? []) {
      let row = await TrainerParticipantAssessment.findOne({ where: { training_id: training.id, participant_id: input.participantId }, transaction, lock: transaction.LOCK.UPDATE });
      const before = row ? { scores: row.scores, note: row.note } : undefined;
      const note = input.note === undefined ? row?.note ?? null : input.note.trim() || null;
      if (row) await row.update({ scores: input.scores, note, trainer_profile_id: profile.id, assessed_at: new Date() }, { transaction });
      else row = await TrainerParticipantAssessment.create({ id: randomUUID(), training_id: training.id, participant_id: input.participantId, trainer_profile_id: profile.id, scores: input.scores, note, assessed_at: new Date() }, { transaction });
      await appendRequestAuditTrail(req, { action: before ? "UPDATE" : "CREATE", objectType: "TRAINER_PARTICIPANT_ASSESSMENT", objectId: row.id, before, after: { training_id: training.id, participant_id: input.participantId, scores: input.scores, note } }, transaction);
      results.push(row);
    }

    if (body.trainerReportNote !== undefined || body.trainerReportSuggestions !== undefined) {
      const before = { note: training.trainer_report_note, suggestions: training.trainer_report_suggestions };
      const note = body.trainerReportNote === undefined ? training.trainer_report_note : (body.trainerReportNote.trim() || null);
      const suggestions = body.trainerReportSuggestions === undefined ? training.trainer_report_suggestions : (body.trainerReportSuggestions.trim() || null);
      await training.update({ trainer_report_note: note, trainer_report_suggestions: suggestions }, { transaction });
      if (before.note !== note || before.suggestions !== suggestions) {
        await appendRequestAuditTrail(req, { action: "UPDATE", objectType: "TRAINING_REPORT_NOTE", objectId: training.id, before, after: { note, suggestions }, processName: "trainer-training-report-note" }, transaction);
      }
    }
    return {
      assessments: results.map(row => ({ participantId: row.participant_id, scores: row.scores, note: row.note, assessedAt: row.assessed_at })),
      trainerReportNote: body.trainerReportNote === undefined ? training.trainer_report_note : (body.trainerReportNote.trim() || null),
      trainerReportSuggestions: body.trainerReportSuggestions === undefined ? training.trainer_report_suggestions : (body.trainerReportSuggestions.trim() || null),
    };
  });
  return res.json(saved);
}));
