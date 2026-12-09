"use strict";

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(
      'ALTER TABLE "public"."certificate_course_alias" ALTER COLUMN "course_id" DROP NOT NULL',
    );
  },

  async down(queryInterface) {
    const [aliases] = await queryInterface.sequelize.query(
      'SELECT 1 FROM "public"."certificate_course_alias" WHERE "course_id" IS NULL LIMIT 1',
    );
    if (aliases.length > 0) {
      throw new Error("Cannot restore course_id NOT NULL while training-scoped certificate aliases exist");
    }
    await queryInterface.sequelize.query(
      'ALTER TABLE "public"."certificate_course_alias" ALTER COLUMN "course_id" SET NOT NULL',
    );
  },
};
