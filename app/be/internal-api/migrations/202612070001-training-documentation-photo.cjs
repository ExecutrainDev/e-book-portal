"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("training", "documentation_photo_blob_key", {
      type: Sequelize.STRING(700),
      allowNull: true,
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn("training", "documentation_photo_blob_key");
  },
};
