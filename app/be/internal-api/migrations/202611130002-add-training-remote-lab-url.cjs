"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const columns = await queryInterface.describeTable("training");
    if (!columns.remote_lab_url) {
      await queryInterface.addColumn("training", "remote_lab_url", {
        type: Sequelize.STRING(500),
        allowNull: true,
      });
    }
  },
  async down(queryInterface) {
    const columns = await queryInterface.describeTable("training");
    if (columns.remote_lab_url) await queryInterface.removeColumn("training", "remote_lab_url");
  },
};
