"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const columns = await queryInterface.describeTable("certificate_course_alias");
    if (!columns.course_id) {
      throw new Error("certificate_course_alias.course_id is missing; cannot reconcile the certificate alias schema");
    }

    if (!columns.training_id) {
      await queryInterface.addColumn("certificate_course_alias", "training_id", {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: "training", key: "id" },
        onDelete: "CASCADE",
      });
    }

    if (columns.course_id.allowNull === false) {
      await queryInterface.changeColumn("certificate_course_alias", "course_id", {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: "course", key: "id" },
        onDelete: "CASCADE",
      });
    }
  },

  async down(queryInterface, Sequelize) {
    const columns = await queryInterface.describeTable("certificate_course_alias");
    const trainingScopedAliases = await queryInterface.sequelize.query(
      "SELECT 1 FROM certificate_course_alias WHERE course_id IS NULL LIMIT 1",
      { type: Sequelize.QueryTypes.SELECT },
    );
    if (trainingScopedAliases.length > 0) {
      throw new Error("Cannot restore course_id NOT NULL while training-scoped certificate aliases exist");
    }

    if (columns.course_id.allowNull) {
      await queryInterface.changeColumn("certificate_course_alias", "course_id", {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: "course", key: "id" },
        onDelete: "CASCADE",
      });
    }
  },
};
