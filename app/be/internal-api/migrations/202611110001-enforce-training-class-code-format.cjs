"use strict";

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(
      `ALTER TABLE training
       ADD CONSTRAINT ck_training_class_code_format
       CHECK (class_code ~ '^E[0-9]{3}$')`,
    );
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(
      "ALTER TABLE training DROP CONSTRAINT ck_training_class_code_format",
    );
  },
};
