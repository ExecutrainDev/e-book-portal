"use strict";

const { randomUUID } = require("node:crypto");

const TRIGGER_KEY = "REQUEST_FORM_SUBMITTED";

const VARIABLES = [
  "{{request_form_number}}",
  "{{form_type}}",
  "{{account_name}}",
  "{{training_title}}",
  "{{submitted_by}}",
  "{{submitted_at}}",
  "{{request_form_url}}",
];

const CONTENT = [
  "Halo Tim,",
  "",
  "Terdapat {{form_type}} baru yang telah disubmit oleh {{submitted_by}} dan memerlukan peninjauan Anda.",
  "",
  "Detail {{form_type}}:",
  "- Nomor Form: {{request_form_number}}",
  "- Akun / Perusahaan: {{account_name}}",
  "- Judul Training: {{training_title}}",
  "- Waktu Submit: {{submitted_at}}",
  "- Diajukan Oleh: {{submitted_by}}",
  "",
  "Lihat detail {{form_type}} melalui tautan berikut:",
  "{{request_form_url}}",
  "",
  "Salam,",
  "Sistem MIS ExecuTrain",
].join("\n");

const TO_RECIPIENTS = [
  { type: "ROLE", value: "admin" },
  { type: "ROLE", value: "finance" },
  { type: "GROUP", label: "Trainer SDA", value: "TrainerSDA@M365x90527621.OnMicrosoft.com" },
  { type: "EMAIL", value: "JoniS@M365x90527621.OnMicrosoft.com" },
];

const CC_RECIPIENTS = [{ type: "ROLE", value: "management" }];

module.exports = {
  async up(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();
    try {
      await queryInterface.addColumn("notification_template", "trigger_key", { type: Sequelize.STRING(60), allowNull: true }, { transaction });
      await queryInterface.addColumn("notification_template", "channel", { type: Sequelize.STRING(30), allowNull: false, defaultValue: "EMAIL" }, { transaction });
      await queryInterface.addColumn("notification_template", "trigger_label", { type: Sequelize.STRING(150), allowNull: true }, { transaction });
      await queryInterface.addColumn("notification_template", "description", { type: Sequelize.TEXT, allowNull: true }, { transaction });
      await queryInterface.addColumn("notification_template", "variables", { type: Sequelize.JSONB, allowNull: false, defaultValue: [] }, { transaction });
      await queryInterface.addColumn("notification_template", "to_recipients", { type: Sequelize.JSONB, allowNull: false, defaultValue: [] }, { transaction });
      await queryInterface.addColumn("notification_template", "cc_recipients", { type: Sequelize.JSONB, allowNull: false, defaultValue: [] }, { transaction });
      await queryInterface.addIndex("notification_template", ["trigger_key"], {
        name: "uq_notification_template_trigger_key",
        unique: true,
        transaction,
      });

      await queryInterface.sequelize.query(
        `INSERT INTO notification_template
           (id, name, subject_email, content, is_active, trigger_key, channel, trigger_label, description, variables, to_recipients, cc_recipients, created_at, updated_at)
         VALUES
           (:id, :name, :subject, :content, true, :triggerKey, 'EMAIL', :triggerLabel, :description,
            CAST(:variables AS jsonb), CAST(:toRecipients AS jsonb), CAST(:ccRecipients AS jsonb), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
        {
          replacements: {
            id: randomUUID(),
            name: "Notifikasi Request Form disubmit",
            subject: "[ExecuTrain MIS] {{form_type}} Baru Perlu Diproses - {{request_form_number}}",
            content: CONTENT,
            triggerKey: TRIGGER_KEY,
            triggerLabel: "When Sales submits a Request Form",
            description: "Dikirim otomatis ke Admin, Finance, dan tim terkait ketika Sales berhasil submit Request Form (bukan saat Draft).",
            variables: JSON.stringify(VARIABLES),
            toRecipients: JSON.stringify(TO_RECIPIENTS),
            ccRecipients: JSON.stringify(CC_RECIPIENTS),
          },
          transaction,
        },
      );
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },

  async down(queryInterface) {
    const transaction = await queryInterface.sequelize.transaction();
    try {
      await queryInterface.sequelize.query("DELETE FROM notification_template WHERE trigger_key = :triggerKey", {
        replacements: { triggerKey: TRIGGER_KEY },
        transaction,
      });
      await queryInterface.removeIndex("notification_template", "uq_notification_template_trigger_key", { transaction });
      for (const column of ["cc_recipients", "to_recipients", "variables", "description", "trigger_label", "channel", "trigger_key"]) {
        await queryInterface.removeColumn("notification_template", column, { transaction });
      }
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
