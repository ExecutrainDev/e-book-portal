"use strict";
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async transaction => {
      // ST-28 added allocation counters but left the older one-to-one index.
      await queryInterface.sequelize.query("DROP INDEX IF EXISTS uq_training_request_form", { transaction });
      await queryInterface.sequelize.query("CREATE INDEX IF NOT EXISTS ix_training_request_form ON training (request_form_id)", { transaction });
    });
  },
  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async transaction => {
      const [duplicates] = await queryInterface.sequelize.query("SELECT request_form_id FROM training GROUP BY request_form_id HAVING COUNT(*) > 1 LIMIT 1", { transaction });
      if (duplicates.length) throw new Error("Cannot restore one Training per RF while split batches exist; no data has been removed");
      await queryInterface.sequelize.query("CREATE UNIQUE INDEX uq_training_request_form ON training (request_form_id)", { transaction });
      await queryInterface.sequelize.query("DROP INDEX IF EXISTS ix_training_request_form", { transaction });
    });
  },
};
