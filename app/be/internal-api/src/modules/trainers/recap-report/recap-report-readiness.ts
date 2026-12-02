import { Op } from "sequelize";
import {
  Attendance,
  CourseOutline,
  Evaluation,
  Participant,
  TrainerParticipantAssessment,
  Training,
  TrainingAssessment,
  TrainingAssessmentSubmission,
} from "../../../database/models";

export const TRAINER_ASSESSMENT_CRITERIA = [
  "participation",
  "comprehension",
  "diligence",
  "attendance",
  "computer_proficiency",
  "independence",
  "detail_oriented",
  "work_efficiency",
] as const;

export type ReportSectionKey =
  | "executiveSummary"
  | "prePostResults"
  | "courseOutline"
  | "attendanceList"
  | "individualEvaluation"
  | "classEvaluation";

export type ReportSectionAvailability = Record<ReportSectionKey, boolean>;

export const REPORT_SECTION_LABELS: Record<ReportSectionKey, string> = {
  executiveSummary: "Executive Summary",
  prePostResults: "Pre & Post Test Results",
  courseOutline: "Course Outline & Agenda",
  attendanceList: "Participant Attendance List",
  individualEvaluation: "Participant Training Evaluation",
  classEvaluation: "Class Evaluation",
};

export function hasCompleteTrainerAssessments(
  participantIds: readonly string[],
  assessments: readonly { participant_id: string; scores: Record<string, number> }[],
): boolean {
  if (!participantIds.length) return false;
  const scoresByParticipant = new Map(assessments.map(row => [row.participant_id, row.scores]));
  return participantIds.every(id => {
    const scores = scoresByParticipant.get(id);
    return Boolean(scores && TRAINER_ASSESSMENT_CRITERIA.every(key =>
      Number.isInteger(scores[key]) && scores[key] >= 1 && scores[key] <= 5));
  });
}

export async function getTrainingReportAvailabilityMap(
  trainings: readonly { id: string; course_id: string; book_id: string | null }[],
): Promise<Map<string, ReportSectionAvailability>> {
  const result = new Map<string, ReportSectionAvailability>();
  if (!trainings.length) return result;

  const trainingIds = trainings.map((t) => t.id);
  const courseIds = [...new Set(trainings.map((t) => t.course_id))];

  const [participants, trainerAssessments, outlinedCourses, trainingAssessments, evaluations] = await Promise.all([
    Participant.findAll({ where: { training_id: { [Op.in]: trainingIds } }, attributes: ["id", "training_id"] }),
    TrainerParticipantAssessment.findAll({ where: { training_id: { [Op.in]: trainingIds } }, attributes: ["training_id", "participant_id", "scores"] }),
    courseIds.length
      ? CourseOutline.findAll({ where: { course_id: { [Op.in]: courseIds } }, attributes: ["course_id", "book_id"] })
      : Promise.resolve([]),
    TrainingAssessment.findAll({ where: { training_id: { [Op.in]: trainingIds } }, attributes: ["id", "training_id", "kind"] }),
    Evaluation.findAll({ where: { training_id: { [Op.in]: trainingIds } }, attributes: ["id", "training_id"] }),
  ]);

  const participantIds = participants.map((p) => p.id);
  const assessmentIds = trainingAssessments.map((a) => a.id);

  const [attendanceRows, submissionRows] = await Promise.all([
    participantIds.length
      ? Attendance.findAll({ where: { participant_id: { [Op.in]: participantIds } }, attributes: ["participant_id"] })
      : Promise.resolve([]),
    assessmentIds.length
      ? TrainingAssessmentSubmission.findAll({ where: { assessment_id: { [Op.in]: assessmentIds } }, attributes: ["assessment_id"] })
      : Promise.resolve([]),
  ]);

  const participantsWithAttendance = new Set(attendanceRows.map((a) => a.participant_id));
  const submittedAssessmentIds = new Set(submissionRows.map((s) => s.assessment_id));
  const outlinedBookKeys = new Set(outlinedCourses.map((outline) => `${outline.course_id}:${outline.book_id ?? ""}`));

  for (const training of trainings) {
    const tParticipants = participants.filter((p) => p.training_id === training.id);
    const tParticipantIds = tParticipants.map((p) => p.id);
    const tAssessments = trainingAssessments.filter((a) => a.training_id === training.id);
    const tTrainerAssessments = trainerAssessments.filter((a) => a.training_id === training.id);
    const hasOutline = training.book_id
      ? outlinedBookKeys.has(`${training.course_id}:${training.book_id}`)
      : outlinedCourses.some((outline) => outline.course_id === training.course_id);

    result.set(training.id, {
      executiveSummary: tParticipantIds.length > 0,
      prePostResults: tAssessments.some((a) => submittedAssessmentIds.has(a.id)),
      courseOutline: hasOutline,
      attendanceList: tParticipantIds.some((id) => participantsWithAttendance.has(id)),
      individualEvaluation: hasCompleteTrainerAssessments(tParticipantIds, tTrainerAssessments),
      classEvaluation: evaluations.some((e) => e.training_id === training.id),
    });
  }

  return result;
}

export async function isTrainingReportReadyForPic(trainingId: string): Promise<boolean> {
  const training = await Training.findByPk(trainingId, { attributes: ["id", "course_id", "book_id"] });
  if (!training) return false;
  const map = await getTrainingReportAvailabilityMap([training]);
  const availability = map.get(training.id);
  return Boolean(availability?.courseOutline && availability?.individualEvaluation);
}
