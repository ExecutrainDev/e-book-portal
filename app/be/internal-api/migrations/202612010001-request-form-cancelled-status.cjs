"use strict";

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(
      "ALTER TABLE request_form DROP CONSTRAINT IF EXISTS ck_request_form_status",
    );
    await queryInterface.sequelize.query(
      "ALTER TABLE request_form ADD CONSTRAINT ck_request_form_status CHECK (status IN ('DRAFT','WAITING','REVISION','APPROVED','CANCELLED'))",
    );
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.sequelize.query(
        "UPDATE request_form SET status='APPROVED' WHERE status='CANCELLED'",
        { transaction },
      );
      await queryInterface.sequelize.query(
        "ALTER TABLE request_form DROP CONSTRAINT IF EXISTS ck_request_form_status",
        { transaction },
      );
      await queryInterface.sequelize.query(
        "ALTER TABLE request_form ADD CONSTRAINT ck_request_form_status CHECK (status IN ('DRAFT','WAITING','REVISION','APPROVED'))",
        { transaction },
      );
    });
  },
};
