"use strict";

const EXTRA_TIME = "23 hours 59 minutes";

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(
      `UPDATE request_form
       SET sla_due_at = sla_due_at + INTERVAL '${EXTRA_TIME}'
       WHERE status = 'WAITING' AND sla_due_at IS NOT NULL`,
    );
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(
      `UPDATE request_form
       SET sla_due_at = sla_due_at - INTERVAL '${EXTRA_TIME}'
       WHERE status = 'WAITING' AND sla_due_at IS NOT NULL`,
    );
  },
};
