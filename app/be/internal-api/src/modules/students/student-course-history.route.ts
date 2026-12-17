import { Router } from "express";
import { Op } from "sequelize";
import { ROLES } from "@mis/shared-types";
import { Attendance, Certificate, Course, CourseCategory, Evaluation, Participant, StudentMasterProfile, TrainerProfile, Training, TrainingSession, TrainingTrainerAssignment } from "../../database/models";
import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";
import { scheduledStatus } from "../trainings/training-completion.policy";

export const studentCourseHistoryRouter = Router();

studentCourseHistoryRouter.get("/me", authorizedBusinessHandler({ roles: [ROLES.STUDENT] }, async (auth, _req, res) => {
  res.set("Cache-Control", "private, no-store");
  const profile = await StudentMasterProfile.findOne({ where: { keycloak_subject: auth.userId }, attributes: ["student_id"] });
  const participantWhere = profile?.student_id
    ? { [Op.or]: [{ student_subject: auth.userId }, { student_id: profile.student_id }] }
    : { student_subject: auth.userId };
  const participants = await Participant.findAll({
    where: participantWhere,
    attributes: ["id", "training_id"],
  });
  if (!participants.length) return res.json({ items: [] });

  const participantByTraining = new Map(participants.map((participant) => [participant.training_id, participant.id]));
  const trainings = await Training.findAll({
    where: { id: { [Op.in]: [...participantByTraining.keys()] }, status: { [Op.notIn]: ["DRAFT", "CANCELLED"] } },
    order: [["created_at", "DESC"]],
  });
  if (!trainings.length) return res.json({ items: [] });

  const trainingIds = trainings.map((training) => training.id);
  const courseIds = [...new Set(trainings.map((training) => training.course_id))];
  const participantIds = trainingIds.map((id) => participantByTraining.get(id)).filter((id): id is string => Boolean(id));
  const [sessions, courses, assignments, attendances, certificates, evaluations] = await Promise.all([
    TrainingSession.findAll({ where: { training_id: { [Op.in]: trainingIds } }, order: [["starts_at", "ASC"], ["session_number", "ASC"]] }),
    Course.findAll({ where: { id: { [Op.in]: courseIds } }, attributes: ["id", "name", "category_id", "duration_minutes"] }),
    TrainingTrainerAssignment.findAll({ where: { training_id: { [Op.in]: trainingIds }, assignment_type: "PRIMARY", ended_at: null }, attributes: ["training_id", "trainer_profile_id"], order: [["assigned_at", "DESC"]] }),
    Attendance.findAll({ where: { participant_id: { [Op.in]: participantIds } }, attributes: ["participant_id", "session_id", "status"] }),
    Certificate.findAll({ where: { participant_id: { [Op.in]: participantIds }, publish_date: { [Op.ne]: null } }, attributes: ["id", "participant_id", "serial_number", "publish_date"] }),
    Evaluation.findAll({ where: { participant_id: { [Op.in]: participantIds } }, attributes: ["participant_id"] }),
  ]);
  const categories = await CourseCategory.findAll({ where: { id: { [Op.in]: [...new Set(courses.map((course) => course.category_id).filter((id): id is string => Boolean(id)))] } }, attributes: ["id", "product_type"] });
  const trainerIds = [...new Set(assignments.map((assignment) => assignment.trainer_profile_id))];
  const trainers = trainerIds.length ? await TrainerProfile.findAll({ where: { id: { [Op.in]: trainerIds } }, attributes: ["id", "name"] }) : [];
  const courseById = new Map(courses.map((course) => [course.id, course]));
  const categoryById = new Map(categories.map((category) => [category.id, category.product_type]));
  const trainerById = new Map(trainers.map((trainer) => [trainer.id, trainer.name]));
  const evaluatedParticipantIds = new Set(evaluations.map((evaluation) => evaluation.participant_id));
  const trainerByTraining = new Map<string, string>();
  for (const assignment of assignments) {
    if (!trainerByTraining.has(assignment.training_id)) trainerByTraining.set(assignment.training_id, trainerById.get(assignment.trainer_profile_id) ?? "");
  }
  const sessionsByTraining = new Map<string, TrainingSession[]>();
  for (const session of sessions) sessionsByTraining.set(session.training_id, [...(sessionsByTraining.get(session.training_id) ?? []), session]);
  const now = new Date();
  const historyTrainings = trainings.filter((training) =>
    scheduledStatus(training.status, sessionsByTraining.get(training.id) ?? [], now) !== "SCHEDULED"
  );
  if (!historyTrainings.length) return res.json({ items: [] });

  return res.json({ items: historyTrainings.map((training) => {
    const participantId = participantByTraining.get(training.id)!;
    const trainingSessions = sessionsByTraining.get(training.id) ?? [];
    const attendedCount = trainingSessions.filter((session) => {
      const attendance = attendances.find((item) => item.participant_id === participantId && item.session_id === session.id);
      return attendance?.status === "PRESENT" || attendance?.status === "LATE";
    }).length;
    const course = courseById.get(training.course_id);
    const certificate = certificates.find((item) => item.participant_id === participantId);
    const effectiveTrainingStatus = scheduledStatus(training.status, trainingSessions, now);
    const status = effectiveTrainingStatus !== "COMPLETED"
      ? "Running"
      : trainingSessions.length > 0 && attendedCount * 4 >= trainingSessions.length * 3 ? "Finished" : "Not Pass";
    return {
      id: training.id,
      courseName: course?.name ?? training.name,
      category: course?.category_id ? categoryById.get(course.category_id) ?? "-" : "-",
      trainer: trainerByTraining.get(training.id) || "-",
      sessionCount: trainingSessions.length,
      sessionDates: trainingSessions.map((session) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" }).format(new Date(session.starts_at))).join(", "),
      type: training.training_type === "PUBLIC" || training.training_type === "ONLINE_PUBLIC"
        ? "Public"
        : training.training_type === "INHOUSE" ? "In-House" : "Private",
      attendance: `${attendedCount}/${trainingSessions.length}`,
      trainingHours: course?.duration_minutes == null ? null : course.duration_minutes / 60,
      status,
      evaluationSubmitted: evaluatedParticipantIds.has(participantId),
      certificate: certificate ? { id: certificate.id, serialNumber: certificate.serial_number, date: certificate.publish_date } : null,
    };
  }) });
}));
