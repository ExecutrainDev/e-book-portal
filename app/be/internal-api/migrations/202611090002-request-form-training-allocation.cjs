"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();
    try {
      await queryInterface.addColumn("request_form_course", "allocated_student", {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0,
      }, { transaction });
      await queryInterface.sequelize.query(
        `ALTER TABLE request_form_course
         ADD CONSTRAINT ck_request_form_course_allocation
         CHECK (allocated_student >= 0 AND allocated_student <= amount_student)`,
        { transaction },
      );
      await queryInterface.addColumn("invoice", "request_form_id", {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: "request_form", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "NO ACTION",
      }, { transaction });
      await queryInterface.addIndex("invoice", ["request_form_id"], {
        name: "uq_invoice_request_form_id",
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
      await queryInterface.removeIndex("invoice", "uq_invoice_request_form_id", { transaction });
      await queryInterface.removeColumn("invoice", "request_form_id", { transaction });
      await queryInterface.sequelize.query(
        "ALTER TABLE request_form_course DROP CONSTRAINT ck_request_form_course_allocation",
        { transaction },
      );
      await queryInterface.removeColumn("request_form_course", "allocated_student", { transaction });
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
