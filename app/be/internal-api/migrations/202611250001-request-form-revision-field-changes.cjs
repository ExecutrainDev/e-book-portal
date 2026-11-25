"use strict";

const TRIGGER_KEY = "REQUEST_FORM_UPDATED";
const FIELD_CHANGES = "{{field_changes}}";
const DEFAULT_SECTION = "\n\nPerubahan data (From / To):\n{{field_changes}}";

module.exports = {
  async up(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();
    try {
      await queryInterface.addColumn(
        "request_form",
        "revision_snapshot",
        { type: Sequelize.JSONB, allowNull: true },
        { transaction },
      );
      await queryInterface.sequelize.query(
        `UPDATE notification_template
         SET variables = CASE
               WHEN COALESCE(variables, '[]'::jsonb) @> '["${FIELD_CHANGES}"]'::jsonb THEN variables
               ELSE COALESCE(variables, '[]'::jsonb) || '["${FIELD_CHANGES}"]'::jsonb
             END,
             content = CASE
               WHEN content LIKE :fieldChangesPattern THEN content
               ELSE content || :defaultSection
             END,
             updated_at = CURRENT_TIMESTAMP
         WHERE trigger_key = :triggerKey AND channel = 'EMAIL'`,
        {
          replacements: {
            triggerKey: TRIGGER_KEY,
            fieldChangesPattern: `%${FIELD_CHANGES}%`,
            defaultSection: DEFAULT_SECTION,
          },
          transaction,
        },
      );
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },

  async down(queryInterface) {
    const transaction = await queryInterface.sequelize.transaction();
    try {
      await queryInterface.sequelize.query(
        `UPDATE notification_template
         SET variables = COALESCE(variables, '[]'::jsonb) - :fieldChanges,
             content = replace(content, :defaultSection, ''),
             updated_at = CURRENT_TIMESTAMP
         WHERE trigger_key = :triggerKey AND channel = 'EMAIL'`,
        {
          replacements: {
            triggerKey: TRIGGER_KEY,
            fieldChanges: FIELD_CHANGES,
            defaultSection: DEFAULT_SECTION,
          },
          transaction,
        },
      );
      await queryInterface.removeColumn("request_form", "revision_snapshot", { transaction });
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
