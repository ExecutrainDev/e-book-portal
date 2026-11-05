"use strict";

const { randomUUID } = require("node:crypto");

const roles = ["student", "pic", "trainer", "sales", "admin", "finance", "management"];
const groups = [
  "ACCOUNT", "PIC", "STUDENT", "TRAINER", "INDUSTRY", "COURSE", "COURSE_CATEGORY",
  "QUOTATION", "REQUEST_FORM", "TRAINING", "TRAINING_SESSION", "PARTICIPANT", "ATTENDANCE",
  "EVALUATION", "CERTIFICATE", "INVOICE", "ROOM", "ROOM_BOOKING", "CLASS_MATERIAL", "REMOTE_LAB",
];
const all = { can_view: true, can_create: true, can_edit: true, can_delete: true };
const viewOnly = { can_view: true, can_create: false, can_edit: false, can_delete: false };
const viewEdit = { can_view: true, can_create: false, can_edit: true, can_delete: false };
const accessFor = (role, group) => {
  if (group === "ACCOUNT") return role === "sales" ? all : role === "admin" ? viewEdit : null;
  if (group === "PIC" || group === "QUOTATION") return role === "sales" ? all : null;
  if (["STUDENT", "TRAINER", "COURSE", "COURSE_CATEGORY", "ROOM"].includes(group)) return role === "admin" ? all : null;
  if (group === "INDUSTRY") return role === "sales" ? all : ["admin", "finance", "management"].includes(role) ? viewOnly : null;
  if (group === "REQUEST_FORM") return role === "sales" ? all : role === "admin" ? viewEdit : null;
  return null;
};

module.exports = {
  async up(queryInterface) {
    await queryInterface.dropTable("role_access_matrix");
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      await queryInterface.createTable("role_access_matrix", {
        id: { type: Sequelize.UUID, allowNull: false, primaryKey: true },
        role: { type: Sequelize.STRING(20), allowNull: false },
        resource_group: { type: Sequelize.STRING(50), allowNull: false },
        can_view: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
        can_create: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
        can_edit: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
        can_delete: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal("CURRENT_TIMESTAMP") },
        updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal("CURRENT_TIMESTAMP") },
      }, { transaction });
      await queryInterface.sequelize.query(
        "ALTER TABLE role_access_matrix ADD CONSTRAINT ck_role_access_matrix_business_role CHECK (role IN ('student','pic','trainer','sales','admin','finance','management'))",
        { transaction },
      );
      await queryInterface.sequelize.query(
        `ALTER TABLE role_access_matrix ADD CONSTRAINT ck_role_access_matrix_resource_group CHECK (resource_group IN (${groups.map((group) => `'${group}'`).join(",")}))`,
        { transaction },
      );
      await queryInterface.addIndex("role_access_matrix", ["role", "resource_group"], {
        name: "uq_role_access_matrix_role_resource", unique: true, transaction,
      });
      const now = new Date();
      const rows = roles.flatMap((role) => groups.flatMap((group) => {
        const access = accessFor(role, group);
        return access ? [{ id: randomUUID(), role, resource_group: group, ...access, created_at: now, updated_at: now }] : [];
      }));
      if (rows.length) await queryInterface.bulkInsert("role_access_matrix", rows, { transaction });
    });
  },
};
