"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const query = (sql) => queryInterface.sequelize.query(sql, { transaction });
      await query("ALTER TABLE course ALTER COLUMN course_code DROP NOT NULL, ALTER COLUMN category_id DROP NOT NULL, ALTER COLUMN duration_minutes DROP NOT NULL, ALTER COLUMN level DROP NOT NULL");
      await query("ALTER TABLE course DROP CONSTRAINT ck_course_status");
      await query("ALTER TABLE course ADD CONSTRAINT ck_course_status CHECK (status IN ('ACTIVE','INACTIVE','UNASSIGNED'))");
      await query("ALTER TABLE course ADD CONSTRAINT ck_course_assignment CHECK ((status = 'UNASSIGNED' AND course_code IS NULL AND category_id IS NULL AND duration_minutes IS NULL AND level IS NULL) OR (status IN ('ACTIVE','INACTIVE') AND course_code IS NOT NULL AND category_id IS NOT NULL AND duration_minutes IS NOT NULL AND level IS NOT NULL))");
      await query("ALTER TABLE request_form_course ALTER COLUMN course_id DROP NOT NULL");
      await queryInterface.addColumn("request_form_course", "proposed_course_name", { type: Sequelize.STRING(150), allowNull: true }, { transaction });
      await query("ALTER TABLE request_form_course ADD CONSTRAINT ck_request_form_course_reference CHECK (course_id IS NOT NULL OR NULLIF(BTRIM(proposed_course_name), '') IS NOT NULL)");
      await query("CREATE UNIQUE INDEX uq_unassigned_course_name ON course (LOWER(BTRIM(name))) WHERE status = 'UNASSIGNED'");
    });
  },
  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const query = (sql) => queryInterface.sequelize.query(sql, { transaction });
      const [pending] = await query("SELECT COUNT(*)::int AS count FROM course WHERE status = 'UNASSIGNED'");
      const [drafts] = await query("SELECT COUNT(*)::int AS count FROM request_form_course WHERE course_id IS NULL");
      if (Number(pending[0].count) || Number(drafts[0].count)) throw new Error("Assign all requested Courses and remove draft proposals before rolling back");
      await query("DROP INDEX uq_unassigned_course_name");
      await query("ALTER TABLE request_form_course DROP CONSTRAINT ck_request_form_course_reference");
      await queryInterface.removeColumn("request_form_course", "proposed_course_name", { transaction });
      await query("ALTER TABLE request_form_course ALTER COLUMN course_id SET NOT NULL");
      await query("ALTER TABLE course DROP CONSTRAINT ck_course_assignment");
      await query("ALTER TABLE course DROP CONSTRAINT ck_course_status");
      await query("ALTER TABLE course ADD CONSTRAINT ck_course_status CHECK (status IN ('ACTIVE','INACTIVE'))");
      await query("ALTER TABLE course ALTER COLUMN course_code SET NOT NULL, ALTER COLUMN category_id SET NOT NULL, ALTER COLUMN duration_minutes SET NOT NULL, ALTER COLUMN level SET NOT NULL");
    });
  },
};
