"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();
    try {
      await queryInterface.createTable("trainer_unavailable_date", {
        id: { type: Sequelize.UUID, primaryKey: true, allowNull: false },
        trainer_profile_id: {
          type: Sequelize.UUID,
          allowNull: false,
          references: { model: "trainer_profile", key: "id" },
          onUpdate: "CASCADE",
          onDelete: "RESTRICT",
        },
        unavailable_date: { type: Sequelize.DATEONLY, allowNull: false },
        reason: { type: Sequelize.TEXT, allowNull: false },
        marked_by_subject: { type: Sequelize.STRING(255), allowNull: false },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
        updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.NOW },
      }, { transaction });
      await queryInterface.addIndex("trainer_unavailable_date", ["trainer_profile_id", "unavailable_date"], {
        name: "uq_trainer_unavailable_date",
        unique: true,
        transaction,
      });
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },

  async down(queryInterface) {
    const transaction = await queryInterface.sequelize.transaction();
    try {
      await queryInterface.dropTable("trainer_unavailable_date", { transaction });
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
