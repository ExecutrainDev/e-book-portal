import { Participant, TrainerParticipantAssessment } from "../../../database/models";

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
  const [participants, assessments] = await Promise.all([
    Participant.findAll({ where: { training_id: trainingId }, attributes: ["id"] }),
    TrainerParticipantAssessment.findAll({ where: { training_id: trainingId }, attributes: ["participant_id", "scores"] }),
  ]);
  return hasCompleteTrainerAssessments(participants.map(participant => participant.id), assessments);
}
