"use strict";

const { randomUUID } = require("node:crypto");

const TEMPLATE = {
  id: randomUUID(),
  name: "Invoice siap untuk Sales",
  subject: "Invoice ready for Sales",
  content: "Invoice {{invoice_number}} for {{bill_to_name}} is ready.",
  triggerKey: "INVOICE_PUBLISHED_IN_APP",
  triggerLabel: "When Finance publishes an invoice (in-app)",
  description: "Ditampilkan kepada Sales saat Finance menerbitkan Invoice.",
  variables: JSON.stringify(["{{invoice_number}}", "{{bill_to_name}}"]),
};

module.exports = {
  async up(queryInterface) {
    const transaction = await queryInterface.sequelize.transaction();
    try {
      await queryInterface.sequelize.query(
        `DELETE FROM in_app_notification
         WHERE title = :title OR event_key LIKE :eventKeyPattern`,
        {
          replacements: { title: TEMPLATE.subject, eventKeyPattern: `${TEMPLATE.triggerKey}:%` },
          transaction,
        },
      );
      await queryInterface.sequelize.query(
        "DELETE FROM notification_template WHERE trigger_key = :triggerKey AND channel = 'IN_APP'",
        { replacements: { triggerKey: TEMPLATE.triggerKey }, transaction },
      );
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(
      `INSERT INTO notification_template
         (id, name, subject_email, content, is_active, trigger_key, channel, trigger_label, description, variables, to_recipients, cc_recipients, created_at, updated_at)
       VALUES
         (:id, :name, :subject, :content, true, :triggerKey, 'IN_APP', :triggerLabel, :description,
          CAST(:variables AS jsonb), '[]'::jsonb, '[]'::jsonb, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
       ON CONFLICT (trigger_key) DO NOTHING`,
      { replacements: TEMPLATE },
    );
  },
};
