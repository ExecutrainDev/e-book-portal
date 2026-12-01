import { CourseOutline, Participant, TrainerParticipantAssessment, Training } from "../../../database/models";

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

export async function isTrainingReportReadyForPic(trainingId: string): Promise<boolean> {
  const [training, participants, assessments] = await Promise.all([
    Training.findByPk(trainingId, { attributes: ["id", "course_id", "book_id"] }),
    Participant.findAll({ where: { training_id: trainingId }, attributes: ["id"] }),
    TrainerParticipantAssessment.findAll({ where: { training_id: trainingId }, attributes: ["participant_id", "scores"] }),
  ]);
  if (!training) return false;
  const outline = await CourseOutline.findOne({ where: { course_id: training.course_id, ...(training.book_id ? { book_id: training.book_id } : {}) }, attributes: ["id"], order: [["created_at", "DESC"], ["id", "DESC"]] });
  return Boolean(outline) && hasCompleteTrainerAssessments(participants.map(participant => participant.id), assessments);
}
