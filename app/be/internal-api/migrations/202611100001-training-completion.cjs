"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const id = () => ({ type: Sequelize.UUID, primaryKey: true, allowNull: false });
      const ref = (model, nullable = false) => ({ type: Sequelize.UUID, allowNull: nullable, references: { model, key: "id" }, onUpdate: "CASCADE", onDelete: "RESTRICT" });
      const timestamps = () => ({ created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal("CURRENT_TIMESTAMP") }, updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal("CURRENT_TIMESTAMP") } });
      await queryInterface.addColumn("request_form_course", "invoice_unit_price", { type: Sequelize.DECIMAL(19, 4), allowNull: true }, { transaction });
      await queryInterface.addColumn("request_form_course", "invoice_quantity", { type: Sequelize.INTEGER, allowNull: true }, { transaction });
      // Snapshot existing allocated RF prices without changing historical invoices.
      await queryInterface.sequelize.query(`UPDATE request_form_course rfc
        SET invoice_unit_price = qo.price,
            invoice_quantity = CASE WHEN q.class_type IN ('PUBLIC', 'ONLINE_PUBLIC') THEN 1 ELSE rfc.amount_student END
        FROM request_form rf JOIN quotation q ON q.id = rf.quotation_id
        JOIN quotation_order qo ON qo.quotation_id = q.id
        WHERE rfc.request_form_id = rf.id AND rfc.course_id = qo.course_id AND rfc.allocated_student > 0`, { transaction });
      await queryInterface.createTable("training_assessment", {
        id: id(), training_id: ref("training"), session_id: ref("training_session", true),
        kind: { type: Sequelize.STRING(20), allowNull: false }, title: { type: Sequelize.STRING(255), allowNull: false },
        ...timestamps(),
      }, { transaction });
      await queryInterface.sequelize.query("ALTER TABLE training_assessment ADD CONSTRAINT ck_training_assessment_kind CHECK (kind IN ('PRE_TEST', 'POST_TEST'))", { transaction });
      await queryInterface.addIndex("training_assessment", ["training_id"], { transaction });
      await queryInterface.createTable("training_assessment_submission", {
        id: id(), assessment_id: ref("training_assessment"), participant_id: ref("participant"),
        submitted_at: { type: Sequelize.DATE, allowNull: false }, ...timestamps(),
      }, { transaction });
      await queryInterface.addIndex("training_assessment_submission", ["assessment_id", "participant_id"], { unique: true, name: "uq_training_assessment_submission", transaction });
      await queryInterface.createTable("certificate_course_alias", {
        id: id(), course_id: ref("course"), alias_name: { type: Sequelize.STRING(150), allowNull: false }, ...timestamps(),
      }, { transaction });
      await queryInterface.addIndex("certificate_course_alias", ["course_id"], { unique: true, transaction });
      await queryInterface.addColumn("certificate", "snapshot", { type: Sequelize.JSONB, allowNull: true }, { transaction });
      await queryInterface.addIndex("certificate", ["training_id", "participant_id"], { unique: true, name: "uq_certificate_training_participant", transaction });
      await queryInterface.createTable("certificate_serial_sequence", {
        id: { type: Sequelize.INTEGER, primaryKey: true, allowNull: false },
        last_number: { type: Sequelize.BIGINT, allowNull: false },
      }, { transaction });
    });
  },
  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.dropTable("certificate_serial_sequence", { transaction });
      await queryInterface.removeIndex("certificate", "uq_certificate_training_participant", { transaction });
      await queryInterface.removeColumn("certificate", "snapshot", { transaction });
      await queryInterface.dropTable("certificate_course_alias", { transaction });
      await queryInterface.dropTable("training_assessment_submission", { transaction });
      await queryInterface.dropTable("training_assessment", { transaction });
      await queryInterface.removeColumn("request_form_course", "invoice_quantity", { transaction });
      await queryInterface.removeColumn("request_form_course", "invoice_unit_price", { transaction });
    });
  },
};
