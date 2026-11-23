"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const columns = await queryInterface.describeTable("training");
    if (!columns.trainer_tests_enabled) {
      await queryInterface.addColumn("training", "trainer_tests_enabled", {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      });
    }
  },
  async down(queryInterface) {
    const columns = await queryInterface.describeTable("training");
    if (columns.trainer_tests_enabled) {
      await queryInterface.removeColumn("training", "trainer_tests_enabled");
    }
  },
};
