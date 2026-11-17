"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const columns = await queryInterface.describeTable("trainer_participant_assessment");
    if (!columns.note) {
      await queryInterface.addColumn("trainer_participant_assessment", "note", {
        type: Sequelize.TEXT,
        allowNull: true,
      });
    }
  },
  async down(queryInterface) {
    const columns = await queryInterface.describeTable("trainer_participant_assessment");
    if (columns.note) await queryInterface.removeColumn("trainer_participant_assessment", "note");
  },
};
