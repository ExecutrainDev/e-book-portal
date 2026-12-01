"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const columns = await queryInterface.describeTable("participant");
    if (!columns.source_request_form_id) {
      await queryInterface.addColumn("participant", "source_request_form_id", {
        type: Sequelize.UUID,
        allowNull: true,
      });
    }
    const indexes = await queryInterface.showIndex("participant");
    if (!indexes.some((index) => index.name === "ix_participant_source_request_form_id")) {
      await queryInterface.addIndex("participant", ["source_request_form_id"], {
        name: "ix_participant_source_request_form_id",
      });
    }
  },

  async down(queryInterface) {
    const indexes = await queryInterface.showIndex("participant");
    if (indexes.some((index) => index.name === "ix_participant_source_request_form_id")) {
      await queryInterface.removeIndex("participant", "ix_participant_source_request_form_id");
    }
    const columns = await queryInterface.describeTable("participant");
    if (columns.source_request_form_id) {
      await queryInterface.removeColumn("participant", "source_request_form_id");
    }
  },
};
