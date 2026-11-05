const assert = require("node:assert/strict");
const test = require("node:test");

const { BUSINESS_ROLES, RESOURCE_GROUPS } = require("@mis/shared-types");
const migration = require("../migrations/202610010001-create-role-access-matrix.cjs");
const seeder = require("../seeders/202610010001-seed-st03-minimum-access-matrix.cjs");

function sqlServerSequelize() {
  return {
    UUID: "UUID",
    STRING: (size) => `STRING(${size})`,
    BOOLEAN: "BOOLEAN",
    DATE: "DATE",
    literal: (value) => ({ literal: value }),
  };
}

test("matrix migration schema is constrained to shared role/resource vocabularies", async () => {
  let createdTable;
  const sql = [];
  let uniqueIndex;
  const transaction = { commit: async () => {}, rollback: async () => {} };
  const qi = {
    sequelize: { transaction: async () => transaction, query: async (statement) => sql.push(statement) },
    createTable: async (name, columns) => { createdTable = { name, columns }; },
    addIndex: async (_table, fields, options) => { uniqueIndex = { fields, options }; },
  };

  await migration.up(qi, sqlServerSequelize());
  assert.equal(createdTable.name, "role_access_matrix");
  for (const action of ["can_view", "can_create", "can_edit", "can_delete"]) {
    assert.equal(createdTable.columns[action].allowNull, false);
    assert.equal(createdTable.columns[action].defaultValue, false);
  }
  assert.deepEqual(uniqueIndex.fields, ["role", "resource_group"]);
  assert.equal(uniqueIndex.options.unique, true);

  const roleCheck = sql.find((statement) => statement.includes("ck_role_access_matrix_business_role"));
  const resourceCheck = sql.find((statement) => statement.includes("ck_role_access_matrix_resource_group"));
  const valuesIn = (statement) => [...statement.matchAll(/'([^']+)'/g)].map((match) => match[1]);
  assert.deepEqual(valuesIn(roleCheck), BUSINESS_ROLES);
  // PIC is introduced additively in the ST-12 migration; this base migration stays immutable.
  assert.deepEqual(valuesIn(resourceCheck), RESOURCE_GROUPS.filter((resource) => resource !== "PIC"));
});

test("retired matrix seeder is a no-op for existing Sequelize seed history", async () => {
  const forbiddenDatabaseCall = () => { throw new Error("retired role matrix seeder must not access the database"); };
  const qi = { sequelize: { transaction: forbiddenDatabaseCall }, bulkInsert: forbiddenDatabaseCall, bulkDelete: forbiddenDatabaseCall };
  await seeder.up(qi);
  await seeder.down(qi);
});

test("retired industry access seeder does not recreate database permissions", async () => {
  const industrySeeder = require("../seeders/202610060001-seed-industry-access.cjs");
  const forbiddenDatabaseCall = () => { throw new Error("retired role matrix seeder must not access the database"); };
  const qi = { sequelize: { transaction: forbiddenDatabaseCall }, bulkInsert: forbiddenDatabaseCall, bulkDelete: forbiddenDatabaseCall };
  await industrySeeder.up(qi);
  await industrySeeder.down(qi);
});
