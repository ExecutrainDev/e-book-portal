"use strict";
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async transaction => {
      await queryInterface.addColumn("training_assessment", "questions", { type: Sequelize.JSONB, allowNull: false, defaultValue: [] }, { transaction });
      await queryInterface.addColumn("training_assessment_submission", "answers", { type: Sequelize.JSONB, allowNull: false, defaultValue: {} }, { transaction });
    });
  },
  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async transaction => {
      await queryInterface.removeColumn("training_assessment_submission", "answers", { transaction });
      await queryInterface.removeColumn("training_assessment", "questions", { transaction });
    });
  },
};
