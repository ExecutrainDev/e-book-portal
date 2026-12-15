import { DataTypes, Model } from "sequelize";
import { sequelize } from "../sequelize";

/** Compact operational alert history; detailed error data remains in service logs. */
export class SystemMonitorAlert extends Model {
  declare id: string;
  declare service: string;
  declare request_id: string;
  declare method: string;
  declare path: string;
  declare status_code: number;
  declare occurrences: number;
  declare window_minutes: number;
  declare summary: string | null;
  declare created_at: Date;
}

SystemMonitorAlert.init({
  id: { type: DataTypes.UUID, allowNull: false, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  service: { type: DataTypes.STRING(80), allowNull: false },
  request_id: { type: DataTypes.STRING(100), allowNull: false },
  method: { type: DataTypes.STRING(12), allowNull: false },
  path: { type: DataTypes.STRING(300), allowNull: false },
  status_code: { type: DataTypes.INTEGER, allowNull: false },
  occurrences: { type: DataTypes.INTEGER, allowNull: false },
  window_minutes: { type: DataTypes.INTEGER, allowNull: false },
  summary: { type: DataTypes.STRING(400), allowNull: true },
  created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
}, {
  sequelize,
  tableName: "system_monitor_alert",
  timestamps: false,
  indexes: [
    { name: "ix_system_monitor_alert_created_at", fields: ["created_at", "id"] },
    { name: "ix_system_monitor_alert_service_created", fields: ["service", "created_at"] },
  ],
});
