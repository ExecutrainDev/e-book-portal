import { DataTypes, Model } from "sequelize";

import { sequelize } from "../sequelize";
import { Training } from "./training.model";

export class Participant extends Model {
  declare id: string;
  declare training_id: string;
  declare student_id: string | null;
  declare student_subject: string | null;
  declare source_request_form_id: string | null;
  declare full_name: string;
  declare delivery_mode: "ONLINE" | "OFFLINE" | null;
  declare registered_at: Date;
  declare created_at: Date;
  declare updated_at: Date;
}

Participant.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: DataTypes.UUIDV4 },
    training_id: { type: DataTypes.UUID, allowNull: false },
    // Stable logical reference to Student PostgreSQL; deliberately not a physical FK.
    student_id: { type: DataTypes.UUID, allowNull: true },
    // Canonical Keycloak sub logical reference. Nullable only for pre-ST-11 legacy rows.
    student_subject: { type: DataTypes.STRING(255), allowNull: true },
    // Identifies which Sales-owned form introduced this participant to a shared Public Training.
    source_request_form_id: { type: DataTypes.UUID, allowNull: true },
    full_name: { type: DataTypes.STRING(200), allowNull: false },
    delivery_mode: { type: DataTypes.STRING(20), allowNull: true, validate: { isIn: [["ONLINE", "OFFLINE"]] } },
    registered_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  {
    sequelize,
    tableName: "participant",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
    indexes: [
      { name: "ix_participant_student_subject", fields: ["student_subject"] },
      { name: "ix_participant_source_request_form_id", fields: ["source_request_form_id"] },
    ],
  },
);

Training.hasMany(Participant, { foreignKey: "training_id", as: "participants" });
Participant.belongsTo(Training, { foreignKey: "training_id", as: "training" });
