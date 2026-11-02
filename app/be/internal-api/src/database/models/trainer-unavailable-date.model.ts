import { DataTypes, Model } from "sequelize";
import { sequelize } from "../sequelize";
import { TrainerProfile } from "./trainer-profile.model";

export class TrainerUnavailableDate extends Model {
  declare id: string;
  declare trainer_profile_id: string;
  declare unavailable_date: string;
  declare reason: string;
  declare marked_by_subject: string;
  declare created_at: Date;
  declare updated_at: Date;
}

TrainerUnavailableDate.init({
  id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: DataTypes.UUIDV4 },
  trainer_profile_id: { type: DataTypes.UUID, allowNull: false },
  unavailable_date: { type: DataTypes.DATEONLY, allowNull: false },
  reason: { type: DataTypes.TEXT, allowNull: false },
  marked_by_subject: { type: DataTypes.STRING(255), allowNull: false },
}, {
  sequelize,
  tableName: "trainer_unavailable_date",
  timestamps: true,
  createdAt: "created_at",
  updatedAt: "updated_at",
  indexes: [{ name: "uq_trainer_unavailable_date", unique: true, fields: ["trainer_profile_id", "unavailable_date"] }],
});

TrainerProfile.hasMany(TrainerUnavailableDate, { foreignKey: "trainer_profile_id", as: "unavailableDates" });
TrainerUnavailableDate.belongsTo(TrainerProfile, { foreignKey: "trainer_profile_id", as: "trainerProfile" });
