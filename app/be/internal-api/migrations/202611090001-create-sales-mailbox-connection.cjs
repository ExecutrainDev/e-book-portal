"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("sales_mailbox_connection", {
      user_id: { type: Sequelize.STRING(255), primaryKey: true, allowNull: false },
      mailbox: { type: Sequelize.STRING(320), allowNull: false },
      encrypted_refresh_token: { type: Sequelize.TEXT, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal("CURRENT_TIMESTAMP") },
    });
  },
  async down(queryInterface) {
    await queryInterface.dropTable("sales_mailbox_connection");
  },
};
