import { Op, type Transaction } from "sequelize";
import { Evaluation, TrainerProfile, TrainingTrainerAssignment } from "../../database/models";

/** Evaluation scores belong to the current primary Trainer for each Training. */
export async function updateAccumulatedTrainerRating(trainerProfileId: string, transaction?: Transaction) {
  const assignments = await TrainingTrainerAssignment.findAll({
    attributes: ["training_id"],
    where: { trainer_profile_id: trainerProfileId, assignment_type: "PRIMARY", ended_at: null },
    ...(transaction ? { transaction } : {}),
  });
  const trainingIds = [...new Set(assignments.map((assignment) => assignment.training_id))];
  const evaluations = trainingIds.length
    ? await Evaluation.findAll({
        where: { training_id: { [Op.in]: trainingIds }, score: { [Op.ne]: null } },
        attributes: ["score"],
        ...(transaction ? { transaction } : {}),
      })
    : [];
  const sum = evaluations.reduce((acc, item) => acc + Number(item.score), 0);
  const average = evaluations.length ? Number((sum / evaluations.length).toFixed(2)) : 0;
  await TrainerProfile.update(
    { rating: average },
    { where: { id: trainerProfileId }, ...(transaction ? { transaction } : {}) },
  );
  return average;
}
