"use strict";

const { randomUUID } = require("node:crypto");

module.exports = {
  async up(queryInterface, Sequelize) {
    const columns = await queryInterface.describeTable("certificate_template");
    if (!columns.design_key) {
      await queryInterface.addColumn("certificate_template", "design_key", {
        type: Sequelize.STRING(40),
        allowNull: true,
      });
    }

    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.sequelize.query(
        `UPDATE certificate_template
         SET design_key = CASE WHEN lower(template_name) LIKE '%microsoft%' THEN 'MICROSOFT' ELSE 'EXCELEARN' END
         WHERE design_key IS NULL OR design_key = ''`,
        { transaction },
      );

      const [rows] = await queryInterface.sequelize.query(
        "SELECT design_key FROM certificate_template WHERE design_key IN ('EXCELEARN', 'MICROSOFT')",
        { transaction },
      );
      const present = new Set(rows.map((row) => row.design_key));
      const now = new Date();
      const templates = [];
      if (!present.has("EXCELEARN")) templates.push({
        id: randomUUID(), template_name: "Excelearn", design_key: "EXCELEARN",
        design_file: null, series_format: "{CLASS}-{MMYY}-{PRODUCT}-{seq6}",
        signature: null, signee_role: "Director", signature_image: null,
        publish_criteria: null, created_at: now, updated_at: now,
      });
      if (!present.has("MICROSOFT")) templates.push({
        id: randomUUID(), template_name: "Microsoft Certificate of Achievement", design_key: "MICROSOFT",
        design_file: null, series_format: "{CLASS}-{MMYY}-{PRODUCT}-{seq6}",
        signature: null, signee_role: "Microsoft Certified Trainer", signature_image: null,
        publish_criteria: null, created_at: now, updated_at: now,
      });
      if (templates.length) await queryInterface.bulkInsert("certificate_template", templates, { transaction });
    });
  },

  async down(queryInterface) {
    const columns = await queryInterface.describeTable("certificate_template");
    if (columns.design_key) await queryInterface.removeColumn("certificate_template", "design_key");
  },
};
