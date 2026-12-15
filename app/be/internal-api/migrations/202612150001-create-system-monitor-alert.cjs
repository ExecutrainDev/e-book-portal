"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("system_monitor_alert", {
      id: { type: Sequelize.UUID, allowNull: false, primaryKey: true, defaultValue: Sequelize.UUIDV4 },
      service: { type: Sequelize.STRING(80), allowNull: false },
      request_id: { type: Sequelize.STRING(100), allowNull: false },
      method: { type: Sequelize.STRING(12), allowNull: false },
      path: { type: Sequelize.STRING(300), allowNull: false },
      status_code: { type: Sequelize.INTEGER, allowNull: false },
      occurrences: { type: Sequelize.INTEGER, allowNull: false },
      window_minutes: { type: Sequelize.INTEGER, allowNull: false },
      summary: { type: Sequelize.STRING(400), allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal("CURRENT_TIMESTAMP") },
    });
    await queryInterface.addIndex("system_monitor_alert", ["created_at", "id"], { name: "ix_system_monitor_alert_created_at" });
    await queryInterface.addIndex("system_monitor_alert", ["service", "created_at"], { name: "ix_system_monitor_alert_service_created" });
  },

  async down(queryInterface) {
    await queryInterface.dropTable("system_monitor_alert");
  },
};
