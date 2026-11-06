"use strict";

const MATRIX_ID = "61000000-0000-4000-8000-000000000001";
const SEED_AUDIT_ID = "61000000-0000-4000-8000-000000000002";
const ROLLBACK_AUDIT_ID = "61000000-0000-4000-8000-000000000003";
const KEY = { role: "sales", resource_group: "ACCOUNT" };
const ACCESS = {
  id: MATRIX_ID,
  ...KEY,
  can_view: true,
  can_create: false,
  can_edit: false,
  can_delete: false,
};

async function findSeededRow(qi, transaction) {
  const [rows] = await qi.sequelize.query(
    "SELECT id, role, resource_group, can_view, can_create, can_edit, can_delete FROM role_access_matrix WHERE role = :role AND resource_group = :resource_group LIMIT 1 FOR UPDATE",
    { replacements: KEY, transaction },
  );
  return rows[0];
}

function auditRow(id, action, actor, before, after, now) {
  return {
    id,
    actor_subject: actor,
    action,
    object_type: "ROLE_ACCESS_MATRIX",
    object_id: MATRIX_ID,
    data_before: before ? JSON.stringify(before) : null,
    data_after: after ? JSON.stringify(after) : null,
    created_at: now,
  };
}

module.exports = {
  async up() {},
  async down() {},
};
