import { randomUUID } from "node:crypto";
import { createHash } from "node:crypto";
import { Router } from "express";
import Joi from "joi";
import { Op } from "sequelize";
import { v2 as cloudinary } from "cloudinary";
import { ROLES } from "@mis/shared-types";
import { sequelize } from "../../database/sequelize";
import { AppError } from "../../errors/app-error";
import { authorizeActiveRole } from "../../middlewares/authorize.middleware";
import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";
import { validateBody } from "../../utils/joi-validation";
import { Course, Participant, StudentMasterProfile, Training, TrainingAssessment, TrainingAssessmentSubmission, TrainingSession } from "../../database/models";
import { TrainerProfile } from "../../database/models/trainer-profile.model";
import { findTrainingsInTrainerScope } from "./trainer-scope";
import { appendRequestAuditTrail } from "../audit-trail/audit-trail.service";
import { env } from "../../config/env";
import { assessmentSettings, requiresPrePostTest } from "./assessment-requirement";
import { isTestOpen, publicQuestion, scoreAnswers, shuffledQuestions, withinTrainingHours } from "./assessment-policy";

export const trainingAssessmentsRouter = Router();
type Question = { id: string; prompt: string; choices: string[]; correctChoiceIndex?: number; imagePublicId?: string | null; imageFormat?: string | null };
type ScheduleInput = { title: string; opensAt: string; closesAt: string };
const imageFormatSchema = Joi.string().valid("png", "jpg", "jpeg", "webp").allow(null);
const questionsSchema = Joi.array().items(Joi.object({
  id: Joi.string().guid().required(), prompt: Joi.string().trim().min(1).max(1000).required(),
  choices: Joi.array().items(Joi.string().trim().min(1).max(500)).min(2).max(8).required(),
  correctChoiceIndex: Joi.number().integer().min(0).max(7).required(),
  imagePublicId: Joi.string().pattern(/^training-tests\/[a-zA-Z0-9_-]+$/).allow(null).optional(),
  imageFormat: imageFormatSchema.optional(),
}).unknown(false)).min(1).max(50).required();

function configureImages() {
  if (!env.cloudinaryConfigured) throw new AppError(503, "Question image storage is not configured");
  cloudinary.config({ cloud_name: env.cloudinaryCloudName, api_key: env.cloudinaryApiKey, api_secret: env.cloudinaryApiSecret, secure: true });
}
function imageUrl(question: { imagePublicId?: string | null; imageFormat?: string | null }) {
  if (!question.imagePublicId || !question.imageFormat) return null;
  configureImages();
  return cloudinary.utils.private_download_url(question.imagePublicId, question.imageFormat, { resource_type: "image", type: "authenticated", expires_at: Math.floor(Date.now() / 1000) + 3600 });
}
function trainerView(item: TrainingAssessment) {
  return { id: item.id, kind: item.kind, title: item.title, status: item.status, opensAt: item.opens_at, closesAt: item.closes_at,
    questions: item.questions.map((question) => ({ ...question, imageUrl: imageUrl(question) })) };
}
async function assignedTraining(userId: string, trainingId: string) {
  const profile = await TrainerProfile.findOne({ where: { keycloak_subject: userId } });
  if (!profile || !(await findTrainingsInTrainerScope(profile.id)).some(t => t.id === trainingId)) throw new AppError(404, "Assigned Training not found");
  const training = await Training.findByPk(trainingId);
  if (!training) throw new AppError(404, "Assigned Training not found");
  return training;
}

trainingAssessmentsRouter.get("/trainings/:id", authorizeActiveRole(ROLES.TRAINER), authorizedBusinessHandler({ roles: ["trainer"] }, async (auth, req, res) => {
  const training = await assignedTraining(auth.userId, req.params.id);
  const { required, rfRequired, trainerEnabled, hours } = await assessmentSettings(training);
  const assessments = await TrainingAssessment.findAll({ where: { training_id: req.params.id }, order: [["kind", "ASC"]] });
  return res.json({ required, rfRequired, trainerEnabled, trainingHours: hours, assessments: ["PRE_TEST", "POST_TEST"].map(kind => {
    const item = assessments.find(a => a.kind === kind);
    return item ? trainerView(item) : { id: null, kind, title: kind === "PRE_TEST" ? "Pre-Test" : "Post-Test", status: "DRAFT", opensAt: null, closesAt: null, questions: [] };
  }) });
}));

trainingAssessmentsRouter.put("/trainings/:id/publish", authorizeActiveRole(ROLES.TRAINER), authorizedBusinessHandler({ roles: ["trainer"] }, async (auth, req, res) => {
  const scheduleSchema = Joi.object({ title: Joi.string().trim().min(1).max(255).required(), opensAt: Joi.string().isoDate().required(), closesAt: Joi.string().isoDate().required() }).unknown(false);
  const body = validateBody<{ questions: Question[]; pre: ScheduleInput; post: ScheduleInput }>(Joi.object({ questions: questionsSchema, pre: scheduleSchema.required(), post: scheduleSchema.required() }).unknown(false), req.body);
  const scoped = await assignedTraining(auth.userId, req.params.id);
  const settings = await assessmentSettings(scoped);
  if (!settings.required) throw new AppError(409, "This Request Form does not require pre-test and post-test");
  if (body.questions.some(q => q.correctChoiceIndex === undefined || q.correctChoiceIndex >= q.choices.length || new Set(q.choices.map(choice => choice.trim().toLowerCase())).size !== q.choices.length || Boolean(q.imagePublicId) !== Boolean(q.imageFormat) || (q.imagePublicId && !q.imagePublicId.startsWith(`training-tests/${scoped.id}-`)))) throw new AppError(400, "Every question needs distinct choices, a valid answer key and image reference");
  const preOpen = new Date(body.pre.opensAt), preClose = new Date(body.pre.closesAt), postOpen = new Date(body.post.opensAt), postClose = new Date(body.post.closesAt);
  const now = new Date();
  if (preOpen >= preClose || postOpen >= postClose || postOpen < preOpen || preClose <= now || postClose <= now) throw new AppError(400, "Set valid schedules with the post-test opening at or after the pre-test opens and future closing times");
  if (settings.hours && [preOpen, preClose, postOpen, postClose].some(date => !withinTrainingHours(date, settings.hours!))) throw new AppError(400, `Test times must be within RF Training Hours (${settings.hours.start} - ${settings.hours.end} WIB)`);
  const saved = await sequelize.transaction(async transaction => {
    const training = await Training.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!training || ["COMPLETED", "CANCELLED"].includes(training.status)) throw new AppError(409, "Tests can only be managed before Training is finished");
    const existing = await TrainingAssessment.findAll({ where: { training_id: training.id }, transaction, lock: transaction.LOCK.UPDATE });
    const previousPre = existing.find(item => item.kind === "PRE_TEST");
    if (previousPre?.status === "PUBLISHED" && previousPre.opens_at && previousPre.opens_at <= now) throw new AppError(409, "Questions are locked because the pre-test has opened");
    if (existing.length && await TrainingAssessmentSubmission.count({ where: { assessment_id: { [Op.in]: existing.map(item => item.id) } }, transaction })) throw new AppError(409, "Questions are locked after a Student submits a test");
    const digest = createHash("sha256").update(JSON.stringify(body.questions)).digest("hex");
    const result: TrainingAssessment[] = [];
    for (const [kind, value, opensAt, closesAt] of [["PRE_TEST", body.pre, preOpen, preClose], ["POST_TEST", body.post, postOpen, postClose]] as const) {
      const item = existing.find(entry => entry.kind === kind);
      if (item) {
        const before = { status: item.status, title: item.title, opens_at: item.opens_at, closes_at: item.closes_at, question_count: item.questions.length, questions_digest: createHash("sha256").update(JSON.stringify(item.questions)).digest("hex") };
        const after = { status: "PUBLISHED", title: value.title, opens_at: opensAt, closes_at: closesAt, question_count: body.questions.length, questions_digest: digest };
        await item.update({ title: value.title, questions: body.questions, opens_at: opensAt, closes_at: closesAt, status: "PUBLISHED", published_at: item.published_at ?? now }, { transaction });
        if (JSON.stringify(before) !== JSON.stringify(after)) await appendRequestAuditTrail(req, { action: "UPDATE", objectType: "TRAINING_ASSESSMENT", objectId: item.id, before, after, processName: "trainer-publish-tests" }, transaction);
        result.push(item);
      } else {
        const created = await TrainingAssessment.create({ id: randomUUID(), training_id: training.id, session_id: null, kind, title: value.title, questions: body.questions, status: "PUBLISHED", opens_at: opensAt, closes_at: closesAt, published_at: now }, { transaction });
        await appendRequestAuditTrail(req, { action: "CREATE", objectType: "TRAINING_ASSESSMENT", objectId: created.id, after: { training_id: training.id, kind, title: value.title, question_count: body.questions.length, questions_digest: digest, opens_at: opensAt, closes_at: closesAt, status: "PUBLISHED" }, processName: "trainer-publish-tests" }, transaction);
        result.push(created);
      }
    }
    return result;
  });
  return res.json({ assessments: saved.map(trainerView) });
}));

trainingAssessmentsRouter.post("/trainings/:id/question-image", authorizeActiveRole(ROLES.TRAINER), authorizedBusinessHandler({ roles: ["trainer"] }, async (auth, req, res) => {
  const training = await assignedTraining(auth.userId, req.params.id);
  if (!(await requiresPrePostTest(training))) throw new AppError(409, "This Request Form does not require pre-test and post-test");
  const pre = await TrainingAssessment.findOne({ where: { training_id: training.id, kind: "PRE_TEST" } });
  if (pre?.status === "PUBLISHED" && pre.opens_at && pre.opens_at <= new Date()) throw new AppError(409, "Questions are locked because the pre-test has opened");
  const body = validateBody<{ contentBase64: string; mimeType: "image/png" | "image/jpeg" | "image/webp" }>(Joi.object({
    contentBase64: Joi.string().max(4_200_000).required(),
    mimeType: Joi.string().valid("image/png", "image/jpeg", "image/webp").required(),
  }).unknown(false), req.body);
  const buffer = Buffer.from(body.contentBase64, "base64");
  if (!buffer.length || buffer.length > 3 * 1024 * 1024) throw new AppError(400, "Question image must be 3 MB or smaller");
  configureImages();
  const publicId = `training-tests/${training.id}-${randomUUID()}`;
  const uploaded = await new Promise<{ public_id: string; format: string }>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({ resource_type: "image", type: "authenticated", access_mode: "authenticated", public_id: publicId, overwrite: false }, (error, result) => {
      if (error || !result) reject(error ?? new Error("Image upload failed"));
      else resolve({ public_id: result.public_id, format: result.format });
    });
    stream.end(buffer);
  });
  return res.status(201).json({ imagePublicId: uploaded.public_id, imageFormat: uploaded.format, imageUrl: imageUrl({ imagePublicId: uploaded.public_id, imageFormat: uploaded.format }) });
}));

trainingAssessmentsRouter.get("/me", authorizeActiveRole(ROLES.STUDENT), authorizedBusinessHandler({ roles: ["student"] }, async (auth, _req, res) => {
  const profile = await StudentMasterProfile.findOne({ where: { keycloak_subject: auth.userId, portal_enabled: true } });
  if (!profile) throw new AppError(404, "Student profile not found");
  const enrollments = await Participant.findAll({ where: { student_subject: auth.userId }, attributes: ["id", "training_id", "full_name"] });
  if (!enrollments.length) return res.json({ items: [] });
  const trainingIds = enrollments.map(p => p.training_id);
  const trainings = await Training.findAll({ where: { id: { [Op.in]: trainingIds }, status: { [Op.in]: ["SCHEDULED", "ONGOING", "COMPLETED"] } }, attributes: ["id", "class_code", "class_code_year", "status", "course_id", "request_form_id", "training_type"] });
  if (!trainings.length) return res.json({ items: [] });
  const sessions = await TrainingSession.findAll({ where: { training_id: { [Op.in]: trainings.map(training => training.id) } }, attributes: ["training_id", "starts_at", "ends_at"], order: [["starts_at", "ASC"]] });
  const courses = await Course.findAll({ where: { id: { [Op.in]: [...new Set(trainings.map(t => t.course_id))] } }, attributes: ["id", "name"] });
  const required = await Promise.all(trainings.map(async training => ({ id: training.id, required: await requiresPrePostTest(training) })));
  const requiredIds = required.filter(item => item.required).map(item => item.id);
  const assessments = requiredIds.length ? await TrainingAssessment.findAll({ where: { training_id: { [Op.in]: requiredIds }, status: "PUBLISHED" }, order: [["created_at", "ASC"]] }) : [];
  const submitted = assessments.length ? await TrainingAssessmentSubmission.findAll({ where: { participant_id: { [Op.in]: enrollments.map(p => p.id) }, assessment_id: { [Op.in]: assessments.map(a => a.id) } }, attributes: ["assessment_id", "score"] }) : [];
  const submittedById = new Map(submitted.map(s => [s.assessment_id, s]));
  const enrollmentByTraining = new Map(enrollments.map(item => [item.training_id, item]));
  const now = Date.now();
  const items = assessments.map(a => {
    const training = trainings.find(t => t.id === a.training_id)!;
    const trainingSessions = sessions.filter(session => session.training_id === training.id);
    const firstSessionAt = trainingSessions[0]?.starts_at ?? null;
    const lastSessionAt = trainingSessions.length ? trainingSessions[trainingSessions.length - 1].ends_at : null;
    const open = isTestOpen(a.status, a.opens_at, a.closes_at, new Date(now));
    const preTest = a.kind === "POST_TEST" ? assessments.find(item => item.training_id === a.training_id && item.kind === "PRE_TEST") : null;
    const preSubmitted = Boolean(preTest && submittedById.has(preTest.id));
    const preWindowMissed = Boolean(preTest?.closes_at && preTest.closes_at.getTime() <= now && !preSubmitted);
    const blockedByPreTest = a.kind === "POST_TEST" && !preSubmitted && !preWindowMissed;
    const available = open && !submittedById.has(a.id) && !blockedByPreTest;
    return { id: a.id, published: true, trainingId: training.id, year: training.class_code_year,
      courseName: courses.find(c => c.id === training.course_id)?.name ?? "", classType: training.training_type.includes("PUBLIC") ? "Public" : "Private", status: training.status, firstSessionAt, lastSessionAt, kind: a.kind, title: a.title,
      opensAt: a.opens_at, closesAt: a.closes_at, available, blockedByPreTest,
      questions: available ? shuffledQuestions(a.questions, a.id, enrollmentByTraining.get(a.training_id)!.id).map(q => publicQuestion(q, imageUrl(q))) : [],
      submitted: submittedById.has(a.id), score: submittedById.get(a.id)?.score ?? null };
  });
  const visibleItems = items.sort((left, right) => {
    const rank = (item: typeof left) => item.status === "ONGOING" ? 0 : item.status === "SCHEDULED" ? 1 : 2;
    const rankDiff = rank(left) - rank(right);
    if (rankDiff) return rankDiff;
    const leftDate = left.firstSessionAt?.getTime() ?? Number.MAX_SAFE_INTEGER;
    const rightDate = right.firstSessionAt?.getTime() ?? Number.MAX_SAFE_INTEGER;
    return rank(left) === 2 ? rightDate - leftDate : leftDate - rightDate;
  });
  return res.json({ items: visibleItems });
}));

trainingAssessmentsRouter.post("/me/:id/submission", authorizeActiveRole(ROLES.STUDENT), authorizedBusinessHandler({ roles: ["student"] }, async (auth, req, res) => {
  const body = validateBody<{ answers: Record<string, string> }>(Joi.object({ answers: Joi.object().pattern(Joi.string().guid(), Joi.string().min(1).max(500)).min(1).required() }).unknown(false), req.body);
  const profile = await StudentMasterProfile.findOne({ where: { keycloak_subject: auth.userId, portal_enabled: true } });
  if (!profile) throw new AppError(404, "Student profile not found");
  const assessment = await TrainingAssessment.findByPk(req.params.id);
  if (!assessment) throw new AppError(404, "Test not found");
  const submittedAt = new Date();
  const training = await Training.findByPk(assessment.training_id);
  if (!training || !(await requiresPrePostTest(training))) throw new AppError(404, "Test not found");
  if (!isTestOpen(assessment.status, assessment.opens_at, assessment.closes_at, submittedAt)) throw new AppError(409, "This test is not open for submissions");
  const participant = await Participant.findOne({ where: { training_id: assessment.training_id, student_subject: auth.userId } });
  if (!participant) throw new AppError(404, "Training enrollment not found");
  let score = 0;
  await sequelize.transaction(async transaction => {
    const locked = await TrainingAssessment.findByPk(assessment.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!locked || !locked.questions.length) throw new AppError(409, "This test is not ready yet");
    const existing = await TrainingAssessmentSubmission.findOne({ where: { assessment_id: locked.id, participant_id: participant.id }, transaction, lock: transaction.LOCK.UPDATE });
    if (existing) throw new AppError(409, "This test has already been submitted");
    if (locked.kind === "POST_TEST") {
      const preTest = await TrainingAssessment.findOne({ where: { training_id: locked.training_id, kind: "PRE_TEST" }, transaction, lock: transaction.LOCK.UPDATE });
      const preSubmission = preTest
        ? await TrainingAssessmentSubmission.findOne({ where: { assessment_id: preTest.id, participant_id: participant.id }, transaction, lock: transaction.LOCK.UPDATE })
        : null;
      const preWindowMissed = Boolean(preTest?.closes_at && preTest.closes_at <= submittedAt);
      if (!preSubmission && !preWindowMissed) throw new AppError(409, "Complete the pre-test before starting the post-test");
    }
    const questionIds = locked.questions.map(q => q.id);
    if (Object.keys(body.answers).length !== questionIds.length || questionIds.some(id => !body.answers[id])) throw new AppError(400, "Answer every question before submitting");
    for (const q of locked.questions) if (!q.choices.some(c => c === body.answers[q.id])) throw new AppError(400, "Choose a listed answer for every question");
    score = scoreAnswers(locked.questions, body.answers);
    const submission = await TrainingAssessmentSubmission.create({ id: randomUUID(), assessment_id: locked.id, participant_id: participant.id, submitted_at: submittedAt, answers: body.answers, score }, { transaction });
    await appendRequestAuditTrail(req, { action: "CREATE", objectType: "TRAINING_ASSESSMENT_SUBMISSION", objectId: submission.id, after: { assessment_id: locked.id, participant_id: participant.id, submitted_at: submittedAt.toISOString(), answer_count: Object.keys(body.answers).length } }, transaction);
  });
  return res.status(201).json({ submitted: true, score });
}));

