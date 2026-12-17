"use strict";

const COURSE_ID = "c1260000-0000-4000-8000-000000000002";
const COURSE_CODE = "CRS-DEMO-PBI-001";

function assertDevelopmentEnvironment() {
  if (!["development", "test"].includes(process.env.NODE_ENV || "development")) {
    throw new Error("Course sample data is restricted to development/test.");
  }
}

module.exports = {
  async up(qi) {
    assertDevelopmentEnvironment();
    await qi.sequelize.transaction(async (transaction) => {
      // Reuse the fixed Business User product type category.
      // One training day is 480 minutes, matching the Course API.
      await qi.sequelize.query(
        `INSERT INTO course
           (id, course_code, category_id, name, duration_minutes, level,
            module_url, status, created_at, updated_at)
         SELECT :id, :code, category.id, :name, 960, 'BEGINNER',
                NULL, 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
         FROM course_category category WHERE category.product_type = 'A'
         ORDER BY category.created_at, category.id LIMIT 1
         ON CONFLICT (course_code) DO NOTHING`,
        {
          replacements: {
            id: COURSE_ID,
            code: COURSE_CODE,
            name: "Power BI Fundamental",
          },
          transaction,
        },
      );
    });
  },

  async down(qi) {
    assertDevelopmentEnvironment();
    await qi.sequelize.transaction(async (transaction) => {
      // Never delete a pre-existing course that merely has the same code.
      // Foreign keys prevent removal when the sample course is already in use.
      await qi.sequelize.query(
        "DELETE FROM course WHERE id = :id AND course_code = :code",
        { replacements: { id: COURSE_ID, code: COURSE_CODE }, transaction },
      );
    });
  },
};
