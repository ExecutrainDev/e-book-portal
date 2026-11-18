"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();
    try {
      await queryInterface.addColumn("invoice", "invoice_number", { type: Sequelize.STRING(30), allowNull: true }, { transaction });
      await queryInterface.addColumn("invoice", "invoice_type", { type: Sequelize.STRING(20), allowNull: true }, { transaction });
      await queryInterface.addColumn("invoice", "reminder_days", { type: Sequelize.ARRAY(Sequelize.INTEGER), allowNull: false, defaultValue: [] }, { transaction });
      await queryInterface.removeIndex("invoice", "uq_invoice_request_form_id", { transaction });
      await queryInterface.addIndex("invoice", ["request_form_id", "account_id"], { name: "uq_invoice_request_form_account", unique: true, transaction });
      await queryInterface.addIndex("invoice", ["invoice_number"], { name: "uq_invoice_number", unique: true, transaction });
      await queryInterface.createTable("invoice_attachment", {
        id: { type: Sequelize.UUID, primaryKey: true, allowNull: false },
        invoice_id: { type: Sequelize.UUID, allowNull: false, references: { model: "invoice", key: "id" }, onUpdate: "CASCADE", onDelete: "CASCADE" },
        file_name: { type: Sequelize.STRING(255), allowNull: false },
        file_size: { type: Sequelize.INTEGER, allowNull: false },
        file_format: { type: Sequelize.STRING(10), allowNull: false },
        cloudinary_public_id: { type: Sequelize.STRING(255), allowNull: false },
        cloudinary_asset_id: { type: Sequelize.STRING(255), allowNull: false },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal("CURRENT_TIMESTAMP") },
        updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal("CURRENT_TIMESTAMP") },
      }, { transaction });
      await queryInterface.addIndex("invoice_attachment", ["invoice_id"], { name: "ix_invoice_attachment_invoice_id", transaction });
      await queryInterface.createTable("invoice_number_sequence", {
        year_month: { type: Sequelize.STRING(4), primaryKey: true, allowNull: false },
        last_number: { type: Sequelize.INTEGER, allowNull: false },
      }, { transaction });
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },

  async down(queryInterface) {
    const transaction = await queryInterface.sequelize.transaction();
    try {
      await queryInterface.dropTable("invoice_number_sequence", { transaction });
      await queryInterface.removeIndex("invoice_attachment", "ix_invoice_attachment_invoice_id", { transaction });
      await queryInterface.dropTable("invoice_attachment", { transaction });
      await queryInterface.removeIndex("invoice", "uq_invoice_number", { transaction });
      await queryInterface.removeIndex("invoice", "uq_invoice_request_form_account", { transaction });
      await queryInterface.addIndex("invoice", ["request_form_id"], { name: "uq_invoice_request_form_id", unique: true, transaction });
      await queryInterface.removeColumn("invoice", "reminder_days", { transaction });
      await queryInterface.removeColumn("invoice", "invoice_type", { transaction });
      await queryInterface.removeColumn("invoice", "invoice_number", { transaction });
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
