import { randomUUID } from "node:crypto";
import { createHash } from "node:crypto";
import { Router } from "express";
import Joi from "joi";
import { Op } from "sequelize";
import { ROLES } from "@mis/shared-types";
import { sequelize } from "../../database/sequelize";
import { AppError } from "../../errors/app-error";
import { authorizeActiveRole } from "../../middlewares/authorize.middleware";
import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";
import { validateBody } from "../../utils/joi-validation";
import { Course, Participant, StudentMasterProfile, Training, TrainingAssessment, TrainingAssessmentSubmission } from "../../database/models";
import { TrainerProfile } from "../../database/models/trainer-profile.model";
import { findTrainingsInTrainerScope } from "./trainer-scope";
import { appendRequestAuditTrail } from "../audit-trail/audit-trail.service";

export const trainingAssessmentsRouter = Router();
type Question = { id: string; prompt: string; choices: string[] };
const questionsSchema = Joi.array().items(Joi.object({
  id: Joi.string().guid().required(), prompt: Joi.string().trim().min(1).max(1000).required(),
  choices: Joi.array().items(Joi.string().trim().min(1).max(500)).min(2).max(8).required(),
}).unknown(false)).min(1).max(50).required();

trainingAssessmentsRouter.get("/trainings/:id", authorizeActiveRole(ROLES.TRAINER), authorizedBusinessHandler({ roles: ["trainer"] }, async (auth, req, res) => {
  const profile = await TrainerProfile.findOne({ where: { keycloak_subject: auth.userId } });
  if (!profile || !(await findTrainingsInTrainerScope(profile.id)).some(t => t.id === req.params.id)) throw new AppError(404, "Assigned Training not found");
  const assessments = await TrainingAssessment.findAll({ where: { training_id: req.params.id }, order: [["kind", "ASC"]] });
  return res.json({ assessments: ["PRE_TEST", "POST_TEST"].map(kind => {
    const item = assessments.find(a => a.kind === kind);
    return { id: item?.id ?? null, kind, title: item?.title ?? (kind === "PRE_TEST" ? "Pre-Test" : "Post-Test"), questions: item?.questions ?? [] };
  }) });
}));

trainingAssessmentsRouter.put("/trainings/:id", authorizeActiveRole(ROLES.TRAINER), authorizedBusinessHandler({ roles: ["trainer"] }, async (auth, req, res) => {
  const body = validateBody<{ assessments: { kind: "PRE_TEST" | "POST_TEST"; title: string; questions: Array<{ id: string; prompt: string; choices: string[] }> }[] }>(Joi.object({
    assessments: Joi.array().items(Joi.object({ kind: Joi.string().valid("PRE_TEST", "POST_TEST").required(), title: Joi.string().trim().max(255).required(), questions: questionsSchema }).unknown(false)).length(2).unique("kind").required(),
  }).unknown(false), req.body);
  const profile = await TrainerProfile.findOne({ where: { keycloak_subject: auth.userId } });
  if (!profile || !(await findTrainingsInTrainerScope(profile.id)).some(t => t.id === req.params.id)) throw new AppError(404, "Assigned Training not found");
  const saved = await sequelize.transaction(async transaction => {
    const training = await Training.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!training || training.status === "COMPLETED" || training.status === "CANCELLED") throw new AppError(409, "Tests can only be managed before Training is finished");
    const result = [];
    for (const value of body.assessments) {
      const item = await TrainingAssessment.findOne({ where: { training_id: training.id, kind: value.kind }, transaction, lock: transaction.LOCK.UPDATE });
      if (item) {
        const submissions = await TrainingAssessmentSubmission.count({ where: { assessment_id: item.id }, transaction });
        if (submissions) throw new AppError(409, "A test cannot be changed after a Student has submitted it");
        const digest = (questions: Question[]) => createHash("sha256").update(JSON.stringify(questions)).digest("hex");
        const before = { title: item.title, question_count: item.questions.length, questions_digest: digest(item.questions) };
        await item.update({ title: value.title, questions: value.questions }, { transaction });
        const after = { title: value.title, question_count: value.questions.length, questions_digest: digest(value.questions) };
        if (JSON.stringify(before) !== JSON.stringify(after)) await appendRequestAuditTrail(req, { action: "UPDATE", objectType: "TRAINING_ASSESSMENT", objectId: item.id, before, after }, transaction);
        result.push(item);
      } else {
        const created = await TrainingAssessment.create({ id: randomUUID(), training_id: training.id, session_id: null, kind: value.kind, title: value.title, questions: value.questions }, { transaction });
        await appendRequestAuditTrail(req, { action: "CREATE", objectType: "TRAINING_ASSESSMENT", objectId: created.id, after: { training_id: training.id, kind: value.kind, title: value.title, question_count: value.questions.length } }, transaction);
        result.push(created);
      }
    }
    return result;
  });
  return res.json({ assessments: saved.map(a => ({ id: a.id, kind: a.kind, title: a.title, questions: a.questions })) });
}));

trainingAssessmentsRouter.get("/me", authorizeActiveRole(ROLES.STUDENT), authorizedBusinessHandler({ roles: ["student"] }, async (auth, _req, res) => {
  const profile = await StudentMasterProfile.findOne({ where: { keycloak_subject: auth.userId, portal_enabled: true } });
  if (!profile) throw new AppError(404, "Student profile not found");
  const enrollments = await Participant.findAll({ where: { student_subject: auth.userId }, attributes: ["id", "training_id", "full_name"] });
  if (!enrollments.length) return res.json({ items: [] });
  const trainingIds = enrollments.map(p => p.training_id);
  const trainings = await Training.findAll({ where: { id: { [Op.in]: trainingIds } }, attributes: ["id", "class_code", "class_code_year", "status", "course_id"] });
  const courses = await Course.findAll({ where: { id: { [Op.in]: [...new Set(trainings.map(t => t.course_id))] } }, attributes: ["id", "name"] });
  const assessments = await TrainingAssessment.findAll({ where: { training_id: { [Op.in]: trainingIds } }, order: [["created_at", "ASC"]] });
  const submitted = await TrainingAssessmentSubmission.findAll({ where: { participant_id: { [Op.in]: enrollments.map(p => p.id) }, assessment_id: { [Op.in]: assessments.map(a => a.id) } }, attributes: ["assessment_id"] });
  const submittedIds = new Set(submitted.map(s => s.assessment_id));
  return res.json({ items: assessments.map(a => {
    const training = trainings.find(t => t.id === a.training_id)!;
    return { id: a.id, trainingId: training.id, classCode: training.class_code, year: training.class_code_year,
      courseName: courses.find(c => c.id === training.course_id)?.name ?? "", status: training.status, kind: a.kind, title: a.title,
      questions: a.questions, submitted: submittedIds.has(a.id) };
  }) });
}));

trainingAssessmentsRouter.post("/me/:id/submission", authorizeActiveRole(ROLES.STUDENT), authorizedBusinessHandler({ roles: ["student"] }, async (auth, req, res) => {
  const body = validateBody<{ answers: Record<string, string> }>(Joi.object({ answers: Joi.object().pattern(Joi.string().guid(), Joi.string().min(1).max(500)).min(1).required() }).unknown(false), req.body);
  const profile = await StudentMasterProfile.findOne({ where: { keycloak_subject: auth.userId, portal_enabled: true } });
  if (!profile) throw new AppError(404, "Student profile not found");
  const assessment = await TrainingAssessment.findByPk(req.params.id);
  if (!assessment) throw new AppError(404, "Test not found");
  const participant = await Participant.findOne({ where: { training_id: assessment.training_id, student_subject: auth.userId } });
  if (!participant) throw new AppError(404, "Training enrollment not found");
  const submittedAt = new Date();
  await sequelize.transaction(async transaction => {
    const locked = await TrainingAssessment.findByPk(assessment.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!locked || !locked.questions.length) throw new AppError(409, "This test is not ready yet");
    const existing = await TrainingAssessmentSubmission.findOne({ where: { assessment_id: locked.id, participant_id: participant.id }, transaction, lock: transaction.LOCK.UPDATE });
    if (existing) throw new AppError(409, "This test has already been submitted");
    const questionIds = locked.questions.map(q => q.id);
    if (Object.keys(body.answers).length !== questionIds.length || questionIds.some(id => !body.answers[id])) throw new AppError(400, "Answer every question before submitting");
    for (const q of locked.questions) if (!q.choices.some(c => c === body.answers[q.id])) throw new AppError(400, "Choose a listed answer for every question");
    const submission = await TrainingAssessmentSubmission.create({ id: randomUUID(), assessment_id: locked.id, participant_id: participant.id, submitted_at: submittedAt, answers: body.answers }, { transaction });
    await appendRequestAuditTrail(req, { action: "CREATE", objectType: "TRAINING_ASSESSMENT_SUBMISSION", objectId: submission.id, after: { assessment_id: locked.id, participant_id: participant.id, submitted_at: submittedAt.toISOString(), answer_count: Object.keys(body.answers).length } }, transaction);
  });
  return res.status(201).json({ submitted: true });
}));

