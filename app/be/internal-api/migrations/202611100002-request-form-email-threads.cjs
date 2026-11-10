"use strict";

const { randomUUID } = require("node:crypto");

const TRIGGER_KEY = "REQUEST_FORM_UPDATED";

const VARIABLES = [
  "{{request_form_number}}",
  "{{form_type}}",
  "{{account_name}}",
  "{{training_title}}",
  "{{update_title}}",
  "{{update_detail}}",
  "{{updated_by}}",
  "{{updated_at}}",
  "{{request_form_url}}",
];

const CONTENT = [
  "Halo Tim,",
  "",
  "Ada pembaruan pada {{form_type}} {{request_form_number}}: {{update_title}}",
  "",
  "{{update_detail}}",
  "",
  "Detail pembaruan:",
  "- Akun / Perusahaan: {{account_name}}",
  "- Judul Training: {{training_title}}",
  "- Diperbarui Oleh: {{updated_by}}",
  "- Waktu: {{updated_at}}",
  "",
  "Lihat detail {{form_type}} melalui tautan berikut:",
  "{{request_form_url}}",
  "",
  "Salam,",
  "Sistem MIS ExecuTrain",
].join("\n");

module.exports = {
  async up(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();
    try {
      await queryInterface.createTable(
        "request_form_email_thread",
        {
          request_form_id: { type: Sequelize.UUID, primaryKey: true, allowNull: false },
          sender_user_id: { type: Sequelize.STRING(255), allowNull: true },
          internet_message_id: { type: Sequelize.TEXT, allowNull: false },
          conversation_id: { type: Sequelize.TEXT, allowNull: true },
          created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal("CURRENT_TIMESTAMP") },
          updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal("CURRENT_TIMESTAMP") },
        },
        { transaction },
      );

      // Same audience as the submission notification, so admins keep one list to manage.
      await queryInterface.sequelize.query(
        `INSERT INTO notification_template
           (id, name, subject_email, content, is_active, trigger_key, channel, trigger_label, description, variables, to_recipients, cc_recipients, created_at, updated_at)
         SELECT :id, :name, :subject, :content, true, :triggerKey, 'EMAIL', :triggerLabel, :description,
                CAST(:variables AS jsonb), to_recipients, cc_recipients, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
         FROM notification_template WHERE trigger_key = 'REQUEST_FORM_SUBMITTED'`,
        {
          replacements: {
            id: randomUUID(),
            name: "Notifikasi pembaruan Request Form",
            subject: "[ExecuTrain MIS] Update {{form_type}} - {{request_form_number}}",
            content: CONTENT,
            triggerKey: TRIGGER_KEY,
            triggerLabel: "When a submitted Request Form is updated",
            description:
              "Dikirim sebagai balasan (reply) pada email submit sebelumnya ketika Request Form dikirim ulang, dikembalikan untuk revisi, disetujui, atau ditarik.",
            variables: JSON.stringify(VARIABLES),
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
      await queryInterface.dropTable("request_form_email_thread", { transaction });
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
