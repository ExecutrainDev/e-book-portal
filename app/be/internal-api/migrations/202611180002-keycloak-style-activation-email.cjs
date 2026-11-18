"use strict";

const TRIGGER_KEY = "PORTAL_ACCOUNT_ACTIVATION";

const PREVIOUS_CONTENT = [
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

const CONTENT = [
  "Your administrator has just requested that you update your MIS Student Portal account by performing the following action(s): Update Password.",
  "Click on the link below to start this process.",
  "",
  "{{activation_url}}",
  "",
  "This link will expire within 1 day.",
  "",
  "If you are unaware that your administrator has requested this, just ignore this message and nothing will be changed.",
].join("\n");

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(
      `UPDATE notification_template
       SET content = :content, updated_at = CURRENT_TIMESTAMP
       WHERE trigger_key = :triggerKey
         AND channel = 'EMAIL'
         AND content = :previousContent`,
      {
        replacements: {
          triggerKey: TRIGGER_KEY,
          previousContent: PREVIOUS_CONTENT,
          content: CONTENT,
        },
      },
    );
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(
      `UPDATE notification_template
       SET content = :previousContent, updated_at = CURRENT_TIMESTAMP
       WHERE trigger_key = :triggerKey
         AND channel = 'EMAIL'
         AND content = :content`,
      {
        replacements: {
          triggerKey: TRIGGER_KEY,
          previousContent: PREVIOUS_CONTENT,
          content: CONTENT,
        },
      },
    );
  },
};
