"use strict";

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.sequelize.query(
        `ALTER TABLE account DROP CONSTRAINT IF EXISTS ck_account_personal_student_type;
         DROP INDEX IF EXISTS uq_account_personal_student_subject;
         ALTER TABLE account DROP COLUMN IF EXISTS personal_student_subject;`,
        { transaction },
      );
      await queryInterface.sequelize.query(
        "CREATE UNIQUE INDEX uq_account_active_personal ON account (account_type) WHERE account_type = 'PERSONAL' AND status = 'ACTIVE'",
        { transaction },
      );
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.sequelize.query("DROP INDEX IF EXISTS uq_account_active_personal", { transaction });
      await queryInterface.addColumn("account", "personal_student_subject", { type: Sequelize.STRING(255), allowNull: true }, { transaction });
      await queryInterface.sequelize.query(
        "CREATE UNIQUE INDEX uq_account_personal_student_subject ON account (personal_student_subject) WHERE personal_student_subject IS NOT NULL",
        { transaction },
      );
      await queryInterface.sequelize.query(
        "ALTER TABLE account ADD CONSTRAINT ck_account_personal_student_type CHECK (personal_student_subject IS NULL OR account_type = 'PERSONAL')",
        { transaction },
      );
    });
  },
};
