import { DataTypes, Model } from "sequelize";

import { sequelize } from "../sequelize";
import { Account } from "./account.model";

export class Training extends Model {
  declare id: string;
  declare account_id: string;
  declare name: string;
  declare course_id: string;
  declare book_id: string | null;
  declare request_form_id: string;
  declare class_code: string;
  declare class_code_year: number;
  declare pic_profile_id: string | null;
  declare expected_students: number | null;
  declare training_type: "PUBLIC" | "PRIVATE" | "INHOUSE" | "ONLINE_PUBLIC" | "ONLINE_PRIVATE";
  declare class_format: "ONLINE" | "OFFLINE" | "INHOUSE" | "HYBRID";
  declare base_fee: number | null;
  declare trainer_report_note: string | null;
  declare trainer_report_suggestions: string | null;
  declare documentation_photo_blob_key: string | null;
  declare remote_lab_url: string | null;
  declare trainer_tests_enabled: boolean;
  declare status: "DRAFT" | "SCHEDULED" | "ONGOING" | "COMPLETED" | "CANCELLED";
  declare created_at: Date;
  declare updated_at: Date;
}

Training.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false, defaultValue: DataTypes.UUIDV4 },
    account_id: { type: DataTypes.UUID, allowNull: false },
    name: { type: DataTypes.STRING(255), allowNull: false },
    course_id: { type: DataTypes.UUID, allowNull: false },
    book_id: { type: DataTypes.UUID, allowNull: true },
    request_form_id: { type: DataTypes.UUID, allowNull: false },
    class_code: { type: DataTypes.STRING(4), allowNull: false, validate: { is: /^E\d{3}$/ } },
    class_code_year: { type: DataTypes.INTEGER, allowNull: false },
    pic_profile_id: { type: DataTypes.UUID, allowNull: true },
    expected_students: { type: DataTypes.INTEGER, allowNull: true, validate: { min: 1 } },
    training_type: { type: DataTypes.STRING(20), allowNull: false, validate: { isIn: [["PUBLIC", "PRIVATE", "INHOUSE", "ONLINE_PUBLIC", "ONLINE_PRIVATE"]] } },
    class_format: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "OFFLINE", validate: { isIn: [["ONLINE", "OFFLINE", "INHOUSE", "HYBRID"]] } },
    base_fee: { type: DataTypes.DECIMAL(19, 4), allowNull: true },
    trainer_report_note: { type: DataTypes.TEXT, allowNull: true },
    trainer_report_suggestions: { type: DataTypes.TEXT, allowNull: true },
    documentation_photo_blob_key: { type: DataTypes.STRING(700), allowNull: true },
    remote_lab_url: { type: DataTypes.STRING(500), allowNull: true },
    trainer_tests_enabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "DRAFT", validate: { isIn: [["DRAFT", "SCHEDULED", "ONGOING", "COMPLETED", "CANCELLED"]] } },
  },
  { sequelize, tableName: "training", timestamps: true, createdAt: "created_at", updatedAt: "updated_at" },
);

Account.hasMany(Training, { foreignKey: "account_id", as: "trainings" });
Training.belongsTo(Account, { foreignKey: "account_id", as: "account" });
