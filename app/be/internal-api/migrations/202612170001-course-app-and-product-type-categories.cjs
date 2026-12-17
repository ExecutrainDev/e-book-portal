"use strict";

module.exports = {
  async up(qi, S) {
    await qi.sequelize.transaction(async (transaction) => {
      await qi.addColumn("course", "course_app", { type: S.STRING(255), allowNull: true }, { transaction });

      // Keep one stable category row per product type and repoint existing courses
      // before removing the obsolete category names/codes.
      await qi.sequelize.query(`
        WITH ranked AS (
          SELECT id, product_type,
                 FIRST_VALUE(id) OVER (PARTITION BY product_type ORDER BY created_at, id) AS canonical_id
          FROM course_category
        )
        UPDATE course AS c
           SET category_id = r.canonical_id
          FROM ranked AS r
         WHERE c.category_id = r.id AND r.id <> r.canonical_id
      `, { transaction });
      await qi.sequelize.query(`
        WITH ranked AS (
          SELECT id, ROW_NUMBER() OVER (PARTITION BY product_type ORDER BY created_at, id) AS row_number
          FROM course_category
        )
        DELETE FROM course_category AS c USING ranked AS r
         WHERE c.id = r.id AND r.row_number > 1
      `, { transaction });

      const productTypes = ["A", "B", "C", "D", "E"];
      const [existing] = await qi.sequelize.query("SELECT product_type FROM course_category", { transaction });
      const present = new Set(existing.map((row) => row.product_type));
      for (const [index, productType] of productTypes.entries()) {
        if (present.has(productType)) continue;
        await qi.bulkInsert("course_category", [{
          id: `62170000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
          // These legacy columns are still NOT NULL until they are dropped below.
          // Temporary values only satisfy the old schema during this migration.
          category_code: `MIG-62170000000${index + 1}`,
          name: `__PT_${productType}_62170000000${index + 1}__`,
          product_type: productType,
          created_at: new Date(),
          updated_at: new Date(),
        }], { transaction });
      }

      await qi.sequelize.query("DROP INDEX IF EXISTS uq_course_category_name", { transaction });
      await qi.sequelize.query("DROP INDEX IF EXISTS uq_course_category_code", { transaction });
      await qi.sequelize.query("DROP SEQUENCE IF EXISTS course_category_code_seq", { transaction });
      await qi.removeColumn("course_category", "name", { transaction });
      await qi.removeColumn("course_category", "category_code", { transaction });
      await qi.sequelize.query("CREATE UNIQUE INDEX uq_course_category_product_type ON course_category (product_type)", { transaction });
    });
  },

  async down(qi, S) {
    await qi.sequelize.transaction(async (transaction) => {
      await qi.sequelize.query("DROP INDEX IF EXISTS uq_course_category_product_type", { transaction });
      await qi.addColumn("course_category", "name", { type: S.STRING(150), allowNull: true }, { transaction });
      await qi.addColumn("course_category", "category_code", { type: S.STRING(20), allowNull: true }, { transaction });
      await qi.sequelize.query(`
        UPDATE course_category
           SET name = CASE product_type
             WHEN 'A' THEN 'Business User' WHEN 'B' THEN 'Power User'
             WHEN 'C' THEN 'Technical' WHEN 'D' THEN 'Blended' WHEN 'E' THEN 'Softskill' END,
               category_code = product_type
      `, { transaction });
      await qi.changeColumn("course_category", "name", { type: S.STRING(150), allowNull: false }, { transaction });
      await qi.changeColumn("course_category", "category_code", { type: S.STRING(20), allowNull: false }, { transaction });
      await qi.sequelize.query("CREATE UNIQUE INDEX uq_course_category_name ON course_category (name)", { transaction });
      await qi.sequelize.query("CREATE UNIQUE INDEX uq_course_category_code ON course_category (category_code)", { transaction });
      await qi.sequelize.query("CREATE SEQUENCE course_category_code_seq START WITH 6 INCREMENT BY 1", { transaction });
      await qi.removeColumn("course", "course_app", { transaction });
    });
  },
};
