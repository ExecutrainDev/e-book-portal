import { Router } from "express";
import Joi from "joi";
import { Op } from "sequelize";
import { Account, CourseOutline, Course, Participant, RequestForm, TrainerParticipantAssessment, Training, TrainingSession } from "../../database/models";
import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";
import { validateBody } from "../../utils/joi-validation";
import { hasCompleteTrainerAssessments } from "./recap-report/recap-report-readiness";

export const picTrainingReportsServiceRouter = Router();

const bodySchema = Joi.object({ accountIds: Joi.array().items(Joi.string().guid().required()).unique().max(500).required() }).unknown(false);

picTrainingReportsServiceRouter.post("/me", authorizedBusinessHandler({ roles: ["pic"] }, async (_auth, req, res) => {
  const { accountIds } = validateBody<{ accountIds: string[] }>(bodySchema, req.body);
  if (!accountIds.length) return res.json({ items: [] });
  const trainings = await Training.findAll({
    where: { account_id: { [Op.in]: accountIds }, status: "COMPLETED" },
    order: [["updated_at", "DESC"], ["class_code", "ASC"]],
  });
  if (!trainings.length) return res.json({ items: [] });
  const trainingIds = trainings.map(training => training.id);
  const [participants, assessments] = await Promise.all([
    Participant.findAll({ where: { training_id: { [Op.in]: trainingIds } }, attributes: ["id", "training_id"] }),
    TrainerParticipantAssessment.findAll({ where: { training_id: { [Op.in]: trainingIds } }, attributes: ["training_id", "participant_id", "scores"] }),
  ]);
  const assessmentReady = trainings.filter(training => hasCompleteTrainerAssessments(
    participants.filter(participant => participant.training_id === training.id).map(participant => participant.id),
    assessments.filter(assessment => assessment.training_id === training.id),
  ));
  const courseIds = [...new Set(assessmentReady.map(training => training.course_id))];
  const outlinedCourses = courseIds.length ? await CourseOutline.findAll({ where: { course_id: { [Op.in]: courseIds } }, attributes: ["course_id", "book_id"] }) : [];
  const outlinedBookKeys = new Set(outlinedCourses.map(outline => `${outline.course_id}:${outline.book_id ?? ""}`));
  const ready = assessmentReady.filter(training => training.book_id
    ? outlinedBookKeys.has(`${training.course_id}:${training.book_id}`)
    : outlinedCourses.some(outline => outline.course_id === training.course_id));
  if (!ready.length) return res.json({ items: [] });
  const [courses, forms, sessions, accounts] = await Promise.all([
    Course.findAll({ where: { id: { [Op.in]: [...new Set(ready.map(training => training.course_id))] } }, attributes: ["id", "name"] }),
    RequestForm.findAll({ where: { id: { [Op.in]: [...new Set(ready.map(training => training.request_form_id).filter(Boolean))] } }, attributes: ["id", "request_form_number"] }),
    TrainingSession.findAll({ where: { training_id: { [Op.in]: ready.map(training => training.id) } }, attributes: ["training_id", "starts_at", "ends_at"], order: [["starts_at", "ASC"]] }),
    Account.findAll({ where: { id: { [Op.in]: [...new Set(ready.map(training => training.account_id).filter(Boolean))] } }, attributes: ["id", "name"] }),
  ]);
  const courseNames = new Map(courses.map(course => [course.id, course.name]));
  const formNumbers = new Map(forms.map(form => [form.id, form.request_form_number]));
  const accountNames = new Map(accounts.map(account => [account.id, account.name]));
  return res.json({ items: ready.map(training => ({
    trainingId: training.id,
    classCode: training.class_code,
    year: training.class_code_year,
    courseName: courseNames.get(training.course_id) ?? training.name,
    requestFormNumber: formNumbers.get(training.request_form_id) ?? null,
    trainerNote: training.trainer_report_note?.trim() ?? "",
    accountName: training.account_id ? accountNames.get(training.account_id) ?? null : null,
    sessions: sessions.filter(session => session.training_id === training.id).map(session => ({ startsAt: session.starts_at, endsAt: session.ends_at })),
  })) });
}));
