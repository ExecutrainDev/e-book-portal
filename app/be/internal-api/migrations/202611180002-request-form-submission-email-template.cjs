"use strict";

const VARIABLES = [
  "{{email_subject}}",
  "{{request_form_number}}",
  "{{form_type}}",
  "{{account_name}}",
  "{{training_title}}",
  "{{training_dates}}",
  "{{student_count}}",
  "{{submitted_by}}",
  "{{submitted_at}}",
  "{{request_form_url}}",
];

const CONTENT = [
  "Selamat pagi,",
  "",
  "Dear Trainer dan team Adm Operational,",
  "",
  "Berikut saya lampirkan Request Form untuk pelatihan: {{training_title}}, {{training_dates}}.",
  "Detail dapat dilihat dalam Form RF terlampir dan List Peserta ({{student_count}} orang).",
  "",
  "Mohon bantuan untuk dapat dipersiapkan terkait pelatihan di atas.",
  "",
  "Demikian disampaikan, terima kasih atas supportnya, selamat mengajar.",
  "",
  "Salam,",
  "{{submitted_by}}",
  "Account Manager",
].join("\n");

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(
      `UPDATE notification_template
       SET subject_email = :subject,
           content = :content,
           variables = CAST(:variables AS jsonb),
           updated_at = CURRENT_TIMESTAMP
       WHERE trigger_key = 'REQUEST_FORM_SUBMITTED' AND channel = 'EMAIL'`,
      {
        replacements: {
          subject: "{{email_subject}}",
          content: CONTENT,
          variables: JSON.stringify(VARIABLES),
        },
      },
    );
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(
      `UPDATE notification_template
       SET subject_email = '[ExecuTrain MIS] {{form_type}} Baru Perlu Diproses - {{request_form_number}}',
           content = :content,
           variables = CAST(:variables AS jsonb),
           updated_at = CURRENT_TIMESTAMP
       WHERE trigger_key = 'REQUEST_FORM_SUBMITTED' AND channel = 'EMAIL'`,
      {
        replacements: {
          content: [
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
          ].join("\n"),
          variables: JSON.stringify(VARIABLES.filter((variable) => !["{{email_subject}}", "{{training_dates}}", "{{student_count}}"].includes(variable))),
        },
      },
    );
  },
};
