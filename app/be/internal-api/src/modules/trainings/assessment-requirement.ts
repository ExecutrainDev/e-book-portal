import { RequestFormCourse, Training } from "../../database/models";
import { rfRequestsPrePostTest, trainingHours } from "./assessment-policy";

export async function assessmentSettings(training: Pick<Training, "request_form_id" | "course_id">) {
  const courses = await RequestFormCourse.findAll({
    where: { request_form_id: training.request_form_id, course_id: training.course_id },
    attributes: ["special_instruction"],
  });
  const required = courses.some(course => rfRequestsPrePostTest(course.special_instruction));
  const hours = courses.map(course => trainingHours(course.special_instruction)).find(Boolean) ?? null;
  return { required, hours };
}

export async function requiresPrePostTest(training: Pick<Training, "request_form_id" | "course_id">): Promise<boolean> {
  return (await assessmentSettings(training)).required;
}
