import { Router } from "express";
import { Op } from "sequelize";
import { Account, Attendance, BookingRoom, Certificate, Course, CourseCategory, Evaluation, Participant, Room, StudentMasterProfile, Training, TrainingSession } from "../../database/models";
import { AppError } from "../../errors/app-error";
import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";

export const picTrainingAccountServiceRouter = Router();

picTrainingAccountServiceRouter.post("/me", authorizedBusinessHandler({ roles: ["pic"] }, async (_auth, req, res) => {
  const accountId = req.body?.accountId;
  if (typeof accountId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(accountId)) {
    throw new AppError(400, "A valid assigned Account is required");
  }
  const account = await Account.findByPk(accountId, { attributes: ["id", "name"] });
  if (!account) throw new AppError(404, "Assigned Account not found");
  const students = await StudentMasterProfile.findAll({ where: { account_id: accountId }, attributes: ["id", "keycloak_subject", "name", "company_role"] });
  if (!students.length) return res.json({ accountName: account.name, items: [] });
  const bySubject = new Map(students.map(student => [student.keycloak_subject, student]));
  const byId = new Map(students.map(student => [student.id, student]));
  const participants = await Participant.findAll({ where: { [Op.or]: [
    { student_subject: { [Op.in]: [...bySubject.keys()] } },
    { student_subject: null, student_id: { [Op.in]: [...byId.keys()] } },
  ] }, attributes: ["id", "training_id", "student_subject", "student_id", "full_name"] });
  if (!participants.length) return res.json({ accountName: account.name, items: [] });
  const trainingIds = [...new Set(participants.map(participant => participant.training_id))];
  const trainings = await Training.findAll({ where: { id: { [Op.in]: trainingIds }, status: { [Op.ne]: "DRAFT" } }, attributes: ["id", "account_id", "name", "course_id", "training_type", "status", "class_code"] });
  const visibleTrainings = trainings.filter(training => training.account_id === accountId || training.training_type.includes("PUBLIC"));
  if (!visibleTrainings.length) return res.json({ accountName: account.name, items: [] });
  const visibleIds = visibleTrainings.map(training => training.id);
  const ownParticipants = participants.filter(participant => visibleIds.includes(participant.training_id));
  const participantIds = ownParticipants.map(participant => participant.id);
  const [sessions, courses, attendance, evaluations, certificates] = await Promise.all([
    TrainingSession.findAll({ where: { training_id: { [Op.in]: visibleIds } }, attributes: ["id", "training_id", "session_number", "starts_at", "ends_at"], order: [["starts_at", "ASC"]] }),
    Course.findAll({ where: { id: { [Op.in]: [...new Set(visibleTrainings.map(training => training.course_id))] } }, attributes: ["id", "name", "course_code", "category_id"] }),
    Attendance.findAll({ where: { participant_id: { [Op.in]: participantIds } }, attributes: ["participant_id", "session_id", "status"] }),
    Evaluation.findAll({ where: { participant_id: { [Op.in]: participantIds } }, attributes: ["participant_id", "training_id"] }),
    Certificate.findAll({ where: { participant_id: { [Op.in]: participantIds } }, attributes: ["participant_id", "training_id", "publish_date"] }),
  ]);
  const [categories, bookings] = await Promise.all([
    CourseCategory.findAll({ where: { id: { [Op.in]: courses.map(course => course.category_id).filter((id): id is string => Boolean(id)) } }, attributes: ["id", "product_type"] }),
    BookingRoom.findAll({ where: { session_id: { [Op.in]: sessions.map(session => session.id) } }, attributes: ["session_id", "room_id"] }),
  ]);
  const rooms = await Room.findAll({ where: { id: { [Op.in]: bookings.map(booking => booking.room_id) } }, attributes: ["id", "name"] });
  const courseById = new Map(courses.map(course => [course.id, course]));
  const categoryById = new Map(categories.map(category => [category.id, category.product_type]));
  const roomById = new Map(rooms.map(room => [room.id, room.name]));
  const roomBySession = new Map(bookings.map(booking => [booking.session_id, roomById.get(booking.room_id) ?? null]));
  const sessionsByTraining = new Map(visibleIds.map(id => [id, sessions.filter(session => session.training_id === id)]));
  const attendanceByParticipant = new Map(participantIds.map(id => [id, attendance.filter(item => item.participant_id === id)]));
  const evaluationKeys = new Set(evaluations.map(item => `${item.participant_id}:${item.training_id}`));
  const certificateKeys = new Set(certificates.filter(item => item.publish_date).map(item => `${item.participant_id}:${item.training_id}`));
  const trainingById = new Map(visibleTrainings.map(training => [training.id, training]));
  const items = ownParticipants.map(participant => {
    const training = trainingById.get(participant.training_id)!;
    const student = participant.student_subject ? bySubject.get(participant.student_subject) : participant.student_id ? byId.get(participant.student_id) : null;
    const course = courseById.get(training.course_id);
    const ownSessions = sessionsByTraining.get(training.id) ?? [];
    const sessionIds = new Set(ownSessions.map(session => session.id));
    const present = (attendanceByParticipant.get(participant.id) ?? []).filter(item => sessionIds.has(item.session_id) && ["PRESENT", "LATE"].includes(item.status)).length;
    const key = `${participant.id}:${training.id}`;
    return { id: participant.id, trainingId: training.id, participantName: student?.name ?? participant.full_name,
      participantDivision: student?.company_role ?? null, courseName: course?.name ?? training.name,
      courseCode: course?.course_code ?? null, courseCategory: course?.category_id ? categoryById.get(course.category_id) ?? null : null,
      classType: training.training_type.includes("PUBLIC") ? "Public" : "Private", status: training.status,
      sessions: ownSessions.map(session => ({ startsAt: session.starts_at, endsAt: session.ends_at })),
      roomName: ownSessions.map(session => roomBySession.get(session.id)).find(Boolean) ?? null,
      attendancePresent: present, attendanceTotal: ownSessions.length,
      evaluation: evaluationKeys.has(key) ? "Filled" : training.status === "COMPLETED" ? "Not Filled" : "Waiting",
      certificate: certificateKeys.has(key) ? "Issued" : training.status === "COMPLETED" && !evaluationKeys.has(key) ? "Waiting Evaluation" : "-" };
  }).sort((a, b) => (a.sessions[0]?.startsAt?.getTime() ?? 0) - (b.sessions[0]?.startsAt?.getTime() ?? 0));
  return res.json({ accountName: account.name, items });
}));
