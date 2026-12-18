import { randomUUID } from "node:crypto";
import { Op, QueryTypes } from "sequelize";
import { ROLES } from "@mis/shared-types";
import { sequelize } from "../src/database/sequelize";
import { Account, Industry, StudentMasterProfile } from "../src/database/models";
import { keycloakAccountProvisioner } from "../src/modules/accounts/keycloak-account-provisioner";

const PERSONAL_INDUSTRY_CODE = "IND-PERSONAL";
const ACCOUNT_NAME = "Personal";

async function getOrCreatePersonalAccount() {
  const industry = await Industry.findOne({ where: { industry_code: PERSONAL_INDUSTRY_CODE } });
  if (!industry) throw new Error("The Personal Industry (IND-PERSONAL) is missing.");
  if (industry.status !== "ACTIVE") throw new Error("The Personal Industry must be active before migrating Students.");

  const matches = await Account.findAll({ where: { industry_id: industry.id, name: ACCOUNT_NAME }, order: [["created_at", "ASC"]] });
  if (matches.length > 1) throw new Error("More than one Account named Personal exists under the Personal Industry; resolve duplicates before migration.");
  if (matches[0]) {
    if (matches[0].account_type !== "PERSONAL") throw new Error("The Account named Personal has the wrong Account type.");
    if (matches[0].status !== "ACTIVE") await matches[0].update({ status: "ACTIVE" });
    return matches[0];
  }

  const [sequence] = await sequelize.query<{ value: string | number }>("SELECT nextval('account_code_seq') AS value", { type: QueryTypes.SELECT });
  if (!sequence?.value) throw new Error("Could not generate an Account code for the Personal Account.");
  return Account.create({
    id: randomUUID(),
    account_code: `ACC-${String(sequence.value).padStart(6, "0")}`,
    name: ACCOUNT_NAME,
    account_type: "PERSONAL",
    industry_id: industry.id,
    status: "ACTIVE",
  });
}

async function run() {
  // Sequelize 6 queryInterface.showAllTables()/describeTable() always inspect
  // the "public" schema, which breaks single-DB multi-schema deployments where
  // the role search_path points elsewhere. Query information_schema directly
  // using the effective schema (DB_SCHEMA; "public" on standard deployments).
  const schema = process.env.DB_SCHEMA || "public";
  const tables = await sequelize.query<{ table_name: string }>(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = $1 AND table_type LIKE '%TABLE'",
    { bind: [schema], type: QueryTypes.SELECT },
  );
  const tableNames = new Set(tables.map((table) => table.table_name));
  if (!tableNames.has("account")) {
    console.log("The internal schema is not initialized; Personal Student migration will run after the schema migrations.");
    return;
  }

  const accountColumns = await sequelize.query<{ column_name: string }>(
    "SELECT column_name FROM information_schema.columns WHERE table_schema = $1 AND table_name = 'account'",
    { bind: [schema], type: QueryTypes.SELECT },
  );
  const accountColumnNames = new Set(accountColumns.map((column) => column.column_name));
  if (!["account_code", "account_type", "industry_id", "status"].every((column) => accountColumnNames.has(column))) {
    console.log("The Account management schema is not initialized; Personal Student migration will run after the schema migrations.");
    return;
  }
  const hasLegacyLinks = accountColumnNames.has("personal_student_subject");

  const [legacyLinkCount] = hasLegacyLinks
    ? await sequelize.query<{ count: string | number }>(
      "SELECT COUNT(*) AS count FROM account WHERE personal_student_subject IS NOT NULL",
      { type: QueryTypes.SELECT },
    )
    : [{ count: 0 }];
  if (!tableNames.has("student_master_profile")) {
    if (Number(legacyLinkCount?.count ?? 0) > 0) throw new Error("Legacy Personal Students exist but the Student profile table is missing; refusing to drop their links.");
    console.log("No legacy Personal Student links exist yet; schema migrations will create the Student profile table.");
    return;
  }

  const personalAccount = await getOrCreatePersonalAccount();
  const legacyLinks = hasLegacyLinks
    ? await sequelize.query<{ id: string; name: string; personal_student_subject: string }>(
      "SELECT id, name, personal_student_subject FROM account WHERE personal_student_subject IS NOT NULL ORDER BY created_at ASC",
      { type: QueryTypes.SELECT },
    )
    : [];
  const subjects = [...new Set(legacyLinks.map((account) => account.personal_student_subject).filter(Boolean))];
  const legacyNameBySubject = new Map(legacyLinks.map((account) => [account.personal_student_subject, account.name]));
  const oldPersonalAccounts = await Account.findAll({
    where: { industry_id: personalAccount.industry_id, account_type: "PERSONAL", id: { [Op.ne]: personalAccount.id } },
    attributes: ["id"],
  });
  const oldPersonalAccountIds = oldPersonalAccounts.map((account) => account.id);
  let migrated = 0;

  for (const subject of subjects) {
    const [identity, roles] = await Promise.all([
      keycloakAccountProvisioner.getIdentity(subject),
      keycloakAccountProvisioner.getBusinessRoles(subject),
    ]);
    const email = (identity.email || identity.username).trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error(`Keycloak identity ${subject} does not have a valid email.`);
    if (!roles.includes(ROLES.STUDENT)) throw new Error(`Keycloak identity ${subject} is linked as a Personal Student but does not have the Student role.`);
    const existing = await StudentMasterProfile.findOne({ where: { keycloak_subject: subject } });
    if (existing && existing.account_id !== personalAccount.id && !oldPersonalAccountIds.includes(existing.account_id)) {
      throw new Error(`Keycloak identity ${subject} already belongs to a non-Personal Student Account; resolve the Account assignment before migrating.`);
    }
    const name = existing?.name || [identity.firstName, identity.lastName].filter(Boolean).join(" ").trim() || legacyNameBySubject.get(subject) || identity.username;
    const emailOwner = await StudentMasterProfile.findOne({ where: { email: { [Op.iLike]: email } } });
    if (emailOwner && emailOwner.keycloak_subject !== subject) throw new Error(`Email ${email} is already assigned to a different Student profile.`);

    await sequelize.transaction(async (transaction) => {
      const values = {
        account_id: personalAccount.id,
        name: name.slice(0, 200),
        email,
        portal_enabled: identity.enabled,
      };
      if (existing) await existing.update(values, { transaction });
      else await StudentMasterProfile.create({
        id: randomUUID(),
        keycloak_subject: subject,
        student_id: null,
        ...values,
        company_role: null,
        first_login_at: null,
        last_login_at: null,
        activation_expires_at: null,
      }, { transaction });
    });
    migrated += 1;
  }

  await sequelize.transaction(async (transaction) => {
    if (oldPersonalAccountIds.length) {
      await StudentMasterProfile.update(
        { account_id: personalAccount.id },
        { where: { account_id: { [Op.in]: oldPersonalAccountIds } }, transaction },
      );
    }
    if (hasLegacyLinks) {
      await sequelize.query("UPDATE account SET personal_student_subject = NULL WHERE personal_student_subject IS NOT NULL", { transaction });
    }
    await Account.update({ status: "INACTIVE" }, { where: { id: { [Op.in]: oldPersonalAccountIds }, status: "ACTIVE" }, transaction });
  });
  console.log(`Migrated ${migrated} legacy Student profile(s) to Account ${personalAccount.account_code} (${personalAccount.name}).`);
  console.log("Legacy Personal Accounts were marked inactive; Training records still reference their original Accounts.");
}

run().catch((error) => {
  console.error("Personal Student migration failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
}).finally(async () => {
  await sequelize.close();
});
