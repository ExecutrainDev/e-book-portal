"use strict";

module.exports = {
  async up(qi, S) {
    try {
      await qi.addColumn("in_app_notification", "action_taken_at", {
        type: S.DATE,
        allowNull: true,
      });
    } catch {
      // Column may already exist from earlier ALTER TABLE
    }
  },

  async down(qi) {
    await qi.removeColumn("in_app_notification", "action_taken_at");
  },
};

