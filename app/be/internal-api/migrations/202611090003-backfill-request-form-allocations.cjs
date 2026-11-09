"use strict";

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(
      `UPDATE request_form_course AS course
       SET allocated_student = LEAST(
         course.amount_student,
         COALESCE((
           SELECT SUM(training.expected_students)::integer
           FROM training
           JOIN request_form AS form ON form.id = training.request_form_id
           WHERE form.id = course.request_form_id
             AND form.status = 'APPROVED'
         ), course.amount_student)
       )
       WHERE EXISTS (
         SELECT 1
         FROM request_form AS form
         JOIN training ON training.request_form_id = form.id
         WHERE form.id = course.request_form_id
           AND form.status = 'APPROVED'
       )`,
    );
  },

  // The values represent historical allocation facts and should remain if this migration is rolled back.
  async down() {},
};
