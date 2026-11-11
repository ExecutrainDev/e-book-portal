"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async transaction => {
      const id = () => ({ type: Sequelize.UUID, primaryKey: true, allowNull: false });
      const ref = model => ({ type: Sequelize.UUID, allowNull: false, references: { model, key: "id" }, onUpdate: "CASCADE", onDelete: "RESTRICT" });
      const timestamps = () => ({ created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal("CURRENT_TIMESTAMP") }, updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal("CURRENT_TIMESTAMP") } });

      await queryInterface.addColumn("training", "trainer_report_note", { type: Sequelize.TEXT, allowNull: true }, { transaction });
      await queryInterface.createTable("trainer_participant_assessment", {
        id: id(),
        training_id: ref("training"),
        participant_id: ref("participant"),
        trainer_profile_id: ref("trainer_profile"),
        scores: { type: Sequelize.JSONB, allowNull: false, defaultValue: {} },
        assessed_at: { type: Sequelize.DATE, allowNull: false },
        ...timestamps(),
      }, { transaction });
      await queryInterface.addIndex("trainer_participant_assessment", ["training_id", "participant_id"], { unique: true, name: "uq_trainer_participant_assessment", transaction });
      await queryInterface.addIndex("trainer_participant_assessment", ["trainer_profile_id"], { name: "ix_trainer_participant_assessment_trainer", transaction });
      await queryInterface.sequelize.query(`ALTER TABLE trainer_participant_assessment
        ADD CONSTRAINT ck_trainer_participant_assessment_scores CHECK (jsonb_typeof(scores) = 'object')`, { transaction });
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async transaction => {
      await queryInterface.dropTable("trainer_participant_assessment", { transaction });
      await queryInterface.removeColumn("training", "trainer_report_note", { transaction });
    });
  },
};
