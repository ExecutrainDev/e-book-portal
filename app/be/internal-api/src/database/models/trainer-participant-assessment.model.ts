import { DataTypes, Model } from "sequelize";
import { sequelize } from "../sequelize";

export type TrainerAssessmentScores = Record<string, number>;

export class TrainerParticipantAssessment extends Model {
  declare id: string;
  declare training_id: string;
  declare participant_id: string;
  declare trainer_profile_id: string;
  declare scores: TrainerAssessmentScores;
  declare note: string | null;
  declare assessed_at: Date;
  declare created_at: Date;
  declare updated_at: Date;
}

TrainerParticipantAssessment.init({
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  training_id: { type: DataTypes.UUID, allowNull: false },
  participant_id: { type: DataTypes.UUID, allowNull: false },
  trainer_profile_id: { type: DataTypes.UUID, allowNull: false },
  scores: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
  note: { type: DataTypes.TEXT, allowNull: true },
  assessed_at: { type: DataTypes.DATE, allowNull: false },
}, {
  sequelize,
  tableName: "trainer_participant_assessment",
  timestamps: true,
  createdAt: "created_at",
  updatedAt: "updated_at",
  indexes: [
    { name: "uq_trainer_participant_assessment", unique: true, fields: ["training_id", "participant_id"] },
    { name: "ix_trainer_participant_assessment_trainer", fields: ["trainer_profile_id"] },
  ],
});
