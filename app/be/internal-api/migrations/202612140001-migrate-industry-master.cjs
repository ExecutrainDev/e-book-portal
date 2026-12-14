"use strict";
const INDUSTRIES = ["Agriculture \u0026 Plantations","Automotive","Education","Financial Services","Food \u0026 Beverage","Government \u0026 Organizations","Healthcare","Hospitality \u0026 Tourism","Manufacturing","Mining \u0026 Energy","Personal","Professional Services","Property \u0026 Construction","Retail \u0026 Trading","Technology","Transportation \u0026 Logistics"];
module.exports = {
  async up(queryInterface) {
    const transaction = await queryInterface.sequelize.transaction();
    try {
      for (const name of INDUSTRIES) {
        const [rows] = await queryInterface.sequelize.query(
          "SELECT id FROM industry WHERE LOWER(BTRIM(name)) = LOWER(BTRIM(:name)) FOR UPDATE",
          { replacements: { name }, transaction },
        );
        if (rows.length > 1) throw new Error(`Multiple Industry records match source name: ${name}`);
        if (rows.length === 1) continue;
        if (name.toLowerCase() === "personal") {
          const [codes] = await queryInterface.sequelize.query("SELECT id FROM industry WHERE industry_code = 'IND-PERSONAL'", { transaction });
          if (codes.length) throw new Error("IND-PERSONAL is already assigned to another Industry");
          await queryInterface.sequelize.query(
            "INSERT INTO industry (id, industry_code, name, status, created_at, updated_at) VALUES (gen_random_uuid(), 'IND-PERSONAL', :name, 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)",
            { replacements: { name }, transaction },
          );
        } else {
          const [codeRows] = await queryInterface.sequelize.query("SELECT nextval('industry_code_seq') AS value", { transaction });
          const code = `IND-${String(codeRows[0].value).padStart(2, "0")}`;
          await queryInterface.sequelize.query(
            "INSERT INTO industry (id, industry_code, name, status, created_at, updated_at) VALUES (gen_random_uuid(), :code, :name, 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)",
            { replacements: { code, name }, transaction },
          );
        }
      }
      await transaction.commit();
    } catch (error) {
      if (!transaction.finished) await transaction.rollback();
      throw error;
    }
  },
  async down() { throw new Error("Industry master data migration is forward-only; do not delete potentially used Industry records."); },
};