"use strict";

const { randomUUID } = require("node:crypto");

const TRIGGER_KEY = "PORTAL_ACCOUNT_ACTIVATION";
const VARIABLES = [
  "{{user_name}}",
  "{{username}}",
  "{{portal_role}}",
  "{{activation_url}}",
  "{{activation_expires_in}}",
  "{{portal_url}}",
];
const CONTENT = [
  "Halo {{user_name}},",
  "",
  "Akun portal ExecuTrain Anda telah dibuat dengan role {{portal_role}}.",
  "Username: {{username}}",
  "",
  "Untuk mengaktifkan akun dan membuat password, buka tautan berikut:",
  "{{activation_url}}",
  "",
  "Tautan aktivasi berlaku selama {{activation_expires_in}} jam dan hanya dapat digunakan satu kali.",
  "Portal: {{portal_url}}",
  "",
  "Jika Anda tidak mengharapkan email ini, silakan abaikan.",
  "",
  "Salam,",
  "ExecuTrain",
].join("\n");

const IN_APP_TEMPLATES = [
  {
    key: "REQUEST_FORM_SUBMITTED_IN_APP",
    name: "Notifikasi Request Form baru",
    subject: "{{form_type}} Baru Perlu Diproses",
    content: "Request Form {{request_form_number}} dari {{account_name}} untuk {{training_title}} dikirim {{submitted_at}}.",
    triggerLabel: "When Sales submits a Request Form (in-app)",
    description: "Ditampilkan kepada Admin saat Sales mengirim Request Form.",
    variables: ["{{form_type}}", "{{request_form_number}}", "{{account_name}}", "{{training_title}}", "{{submitted_at}}"],
  },
  {
    key: "REQUEST_FORM_SLA_IN_APP",
    name: "Pengingat SLA Request Form",
    subject: "Request Form belum diproses",
    content: "Request Form {{request_form_number}} dari {{account_name}} untuk {{training_title}} dikirim {{submitted_at}} dan belum ditindaklanjuti.",
    triggerLabel: "When a Request Form passes its SLA (in-app)",
    description: "Ditampilkan kepada Admin saat Request Form melewati batas SLA.",
    variables: ["{{request_form_number}}", "{{account_name}}", "{{training_title}}", "{{submitted_at}}"],
  },
  {
    key: "INVOICE_PUBLISHED_IN_APP",
    name: "Invoice siap untuk Sales",
    subject: "Invoice ready for Sales",
    content: "Invoice {{invoice_number}} for {{bill_to_name}} is ready.",
    triggerLabel: "When Finance publishes an invoice (in-app)",
    description: "Ditampilkan kepada Sales saat Finance menerbitkan Invoice.",
    variables: ["{{invoice_number}}", "{{bill_to_name}}"],
  },
];

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(
      `INSERT INTO notification_template
         (id, name, subject_email, content, is_active, trigger_key, channel, trigger_label, description, variables, to_recipients, cc_recipients, created_at, updated_at)
       VALUES
         (:id, :name, :subject, :content, true, :triggerKey, 'EMAIL', :triggerLabel, :description,
          CAST(:variables AS jsonb), '[]'::jsonb, '[]'::jsonb, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
       ON CONFLICT (trigger_key) DO NOTHING`,
      {
        replacements: {
          id: randomUUID(),
          name: "Aktivasi akun portal",
          subject: "Aktivasi akun portal ExecuTrain {{portal_role}}",
          content: CONTENT,
          triggerKey: TRIGGER_KEY,
          triggerLabel: "When a portal account is created or activation is resent",
          description: "Dikirim ke akun baru agar pengguna dapat membuat password melalui tautan aktivasi Keycloak.",
          variables: JSON.stringify(VARIABLES),
        },
      },
    );

    for (const template of IN_APP_TEMPLATES) {
      await queryInterface.sequelize.query(
        `INSERT INTO notification_template
           (id, name, subject_email, content, is_active, trigger_key, channel, trigger_label, description, variables, to_recipients, cc_recipients, created_at, updated_at)
         VALUES
           (:id, :name, :subject, :content, true, :triggerKey, 'IN_APP', :triggerLabel, :description,
            CAST(:variables AS jsonb), '[]'::jsonb, '[]'::jsonb, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
         ON CONFLICT (trigger_key) DO NOTHING`,
        {
          replacements: {
            id: randomUUID(),
            name: template.name,
            subject: template.subject,
            content: template.content,
            triggerKey: template.key,
            triggerLabel: template.triggerLabel,
            description: template.description,
            variables: JSON.stringify(template.variables),
          },
        },
      );
    }
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(
      "DELETE FROM notification_template WHERE trigger_key IN (:triggerKeys)",
      { replacements: { triggerKeys: [TRIGGER_KEY, ...IN_APP_TEMPLATES.map((template) => template.key)] } },
    );
  },
};
