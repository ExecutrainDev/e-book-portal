"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.addColumn("training_assessment", "status", { type: Sequelize.STRING(20), allowNull: false, defaultValue: "DRAFT" }, { transaction });
      await queryInterface.addColumn("training_assessment", "opens_at", { type: Sequelize.DATE, allowNull: true }, { transaction });
      await queryInterface.addColumn("training_assessment", "closes_at", { type: Sequelize.DATE, allowNull: true }, { transaction });
      await queryInterface.addColumn("training_assessment", "published_at", { type: Sequelize.DATE, allowNull: true }, { transaction });
      await queryInterface.addColumn("training_assessment_submission", "score", { type: Sequelize.INTEGER, allowNull: true }, { transaction });
      await queryInterface.sequelize.query("ALTER TABLE training_assessment ADD CONSTRAINT ck_training_assessment_status CHECK (status IN ('DRAFT', 'PUBLISHED'))", { transaction });
    });
  },
  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.sequelize.query("ALTER TABLE training_assessment DROP CONSTRAINT ck_training_assessment_status", { transaction });
      await queryInterface.removeColumn("training_assessment_submission", "score", { transaction });
      for (const column of ["published_at", "closes_at", "opens_at", "status"]) await queryInterface.removeColumn("training_assessment", column, { transaction });
    });
  },
};
