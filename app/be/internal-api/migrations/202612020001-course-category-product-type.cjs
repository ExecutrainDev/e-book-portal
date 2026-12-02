"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("course_category", "product_type", {
      type: Sequelize.STRING(1),
      allowNull: false,
      defaultValue: "A",
    });
    await queryInterface.sequelize.query(
      `ALTER TABLE course_category ADD CONSTRAINT ck_course_category_product_type CHECK (product_type IN ('A', 'B', 'C', 'D', 'E'));`
    );
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(
      `ALTER TABLE course_category DROP CONSTRAINT IF EXISTS ck_course_category_product_type;`
    );
    await queryInterface.removeColumn("course_category", "product_type");
  },
};
