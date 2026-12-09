import { DataTypes, Model } from "sequelize";
import { sequelize } from "../sequelize";

// Persistent completion evidence shared with the assessment module. Missing
// definitions/submissions must never be interpreted as a completed test.
export class TrainingAssessment extends Model {
  declare id: string;
  declare training_id: string;
  declare session_id: string | null;
  declare kind: "PRE_TEST" | "POST_TEST";
  declare title: string;
  declare questions: Array<{ id: string; prompt: string; choices: string[]; correctChoiceIndex?: number; imagePublicId?: string | null; imageFormat?: string | null }>;
  declare status: "DRAFT" | "PUBLISHED";
  declare opens_at: Date | null;
  declare closes_at: Date | null;
  declare published_at: Date | null;
}
TrainingAssessment.init({
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  training_id: { type: DataTypes.UUID, allowNull: false },
  session_id: { type: DataTypes.UUID, allowNull: true },
  kind: { type: DataTypes.STRING(20), allowNull: false, validate: { isIn: [["PRE_TEST", "POST_TEST"]] } },
  title: { type: DataTypes.STRING(255), allowNull: false },
  questions: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
  status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "DRAFT" },
  opens_at: { type: DataTypes.DATE, allowNull: true },
  closes_at: { type: DataTypes.DATE, allowNull: true },
  published_at: { type: DataTypes.DATE, allowNull: true },
}, { sequelize, tableName: "training_assessment", timestamps: true, createdAt: "created_at", updatedAt: "updated_at" });

export class TrainingAssessmentSubmission extends Model {
  declare id: string;
  declare assessment_id: string;
  declare participant_id: string;
  declare submitted_at: Date;
  declare answers: Record<string, string>;
  declare score: number | null;
}
TrainingAssessmentSubmission.init({
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  assessment_id: { type: DataTypes.UUID, allowNull: false },
  participant_id: { type: DataTypes.UUID, allowNull: false },
  submitted_at: { type: DataTypes.DATE, allowNull: false },
  answers: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
  score: { type: DataTypes.INTEGER, allowNull: true },
}, { sequelize, tableName: "training_assessment_submission", timestamps: true, createdAt: "created_at", updatedAt: "updated_at" });

export class CertificateCourseAlias extends Model {
  declare id: string;
  declare course_id: string | null;
  declare training_id: string | null;
  declare alias_name: string;
  declare created_at: Date;
}
CertificateCourseAlias.init({
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  course_id: { type: DataTypes.UUID, allowNull: true },
  training_id: { type: DataTypes.UUID, allowNull: true, unique: true },
  alias_name: { type: DataTypes.STRING(150), allowNull: false },
}, { sequelize, tableName: "certificate_course_alias", timestamps: true, createdAt: "created_at", updatedAt: "updated_at" });
