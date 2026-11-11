import { Router } from "express";
import Joi from "joi";
import { Op } from "sequelize";
import { Course, RequestForm, Training } from "../../database/models";
import { AppError } from "../../errors/app-error";
import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";
import { validateBody } from "../../utils/joi-validation";

export const picTrainingReportsServiceRouter = Router();

const bodySchema = Joi.object({ accountIds: Joi.array().items(Joi.string().guid().required()).unique().max(500).required() }).unknown(false);

picTrainingReportsServiceRouter.post("/me", authorizedBusinessHandler({ roles: ["pic"] }, async (_auth, req, res) => {
  const { accountIds } = validateBody<{ accountIds: string[] }>(bodySchema, req.body);
  if (!accountIds.length) return res.json({ items: [] });
  const trainings = await Training.findAll({
    where: { account_id: { [Op.in]: accountIds }, status: "COMPLETED", trainer_report_note: { [Op.not]: null }, training_type: { [Op.notLike]: "%PUBLIC%" } },
    order: [["updated_at", "DESC"], ["class_code", "ASC"]],
  });
  const completed = trainings.filter(training => Boolean(training.trainer_report_note?.trim()));
  if (!completed.length) return res.json({ items: [] });
  const [courses, forms] = await Promise.all([
    Course.findAll({ where: { id: { [Op.in]: [...new Set(completed.map(training => training.course_id))] } }, attributes: ["id", "name"] }),
    RequestForm.findAll({ where: { id: { [Op.in]: [...new Set(completed.map(training => training.request_form_id))] } }, attributes: ["id", "request_form_number"] }),
  ]);
  const courseNames = new Map(courses.map(course => [course.id, course.name]));
  const formNumbers = new Map(forms.map(form => [form.id, form.request_form_number]));
  return res.json({ items: completed.map(training => ({
    trainingId: training.id,
    classCode: training.class_code,
    year: training.class_code_year,
    courseName: courseNames.get(training.course_id) ?? training.name,
    requestFormNumber: formNumbers.get(training.request_form_id) ?? null,
    trainerNote: training.trainer_report_note!.trim(),
  })) });
}));
