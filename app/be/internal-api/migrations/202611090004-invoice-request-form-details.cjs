"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();
    try {
      await queryInterface.addColumn("invoice_detail", "request_form_id", {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: "request_form", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "NO ACTION",
      }, { transaction });
      await queryInterface.sequelize.query(
        `ALTER TABLE invoice_detail
         DROP CONSTRAINT ck_invoice_detail_reference,
         ADD CONSTRAINT ck_invoice_detail_reference
         CHECK (training_id IS NOT NULL OR participant_id IS NOT NULL OR request_form_id IS NOT NULL)`,
        { transaction },
      );
      await queryInterface.addIndex("invoice_detail", ["request_form_id"], {
        name: "ix_invoice_detail_request_form_id",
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
      await queryInterface.removeIndex("invoice_detail", "ix_invoice_detail_request_form_id", { transaction });
      await queryInterface.sequelize.query(
        `ALTER TABLE invoice_detail
         DROP CONSTRAINT ck_invoice_detail_reference,
         ADD CONSTRAINT ck_invoice_detail_reference
         CHECK (training_id IS NOT NULL OR participant_id IS NOT NULL)`,
        { transaction },
      );
      await queryInterface.removeColumn("invoice_detail", "request_form_id", { transaction });
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
