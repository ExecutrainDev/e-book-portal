"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const columns = await queryInterface.describeTable("evaluation");
    if (columns.feedback) return;
    await queryInterface.addColumn("evaluation", "feedback", {
      type: Sequelize.JSONB,
      allowNull: true,
      defaultValue: {},
    });
  },

  async down(queryInterface) {
    const columns = await queryInterface.describeTable("evaluation");
    if (columns.feedback) await queryInterface.removeColumn("evaluation", "feedback");
  },
};
