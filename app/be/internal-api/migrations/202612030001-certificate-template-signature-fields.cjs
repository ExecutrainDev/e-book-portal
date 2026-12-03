"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const columns = await queryInterface.describeTable("certificate_template");

    if (!columns.signee_role) {
      await queryInterface.addColumn("certificate_template", "signee_role", {
        type: Sequelize.STRING(100),
        allowNull: true,
      });
    }

    if (!columns.signature_image) {
      await queryInterface.addColumn("certificate_template", "signature_image", {
        type: Sequelize.TEXT,
        allowNull: true,
      });
    }
  },

  async down(queryInterface) {
    const columns = await queryInterface.describeTable("certificate_template");
    if (columns.signature_image) {
      await queryInterface.removeColumn("certificate_template", "signature_image");
    }
    if (columns.signee_role) {
      await queryInterface.removeColumn("certificate_template", "signee_role");
    }
  },
};
