import { RequestFormCourse, Training, TrainingAssessment } from "../../database/models";
import { rfRequestsPrePostTest, trainingHours } from "./assessment-policy";

export async function assessmentSettings(training: Pick<Training, "request_form_id" | "course_id"> & { id?: string }) {
  const [courses, trainingRow] = await Promise.all([
    RequestFormCourse.findAll({
      where: { request_form_id: training.request_form_id, course_id: training.course_id },
      attributes: ["special_instruction"],
    }),
    training.id ? Training.findByPk(training.id, { attributes: ["id", "trainer_tests_enabled"] }) : null,
  ]);
  const rfRequired = courses.some(course => rfRequestsPrePostTest(course.special_instruction));
  const trainerEnabled = Boolean(trainingRow?.trainer_tests_enabled);
  const required = rfRequired || trainerEnabled;
  const hours = courses.map(course => trainingHours(course.special_instruction)).find(Boolean) ?? null;
  return { required, rfRequired, trainerEnabled, hours };
}

export async function requiresPrePostTest(training: Pick<Training, "request_form_id" | "course_id"> & { id?: string }): Promise<boolean> {
  return (await assessmentSettings(training)).required;
}
