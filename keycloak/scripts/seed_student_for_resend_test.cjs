"use strict";

const { Client } = require("pg");

const KEYCLOAK_BASE_URL = "http://localhost:8080";
const REALM = "mis-student-portal";
const ADMIN_USER = "admin";
const ADMIN_PASS = "LocalKeycloakAdmin_2026!";

const TARGET_EMAIL = "notputra047@gmail.com";
const TARGET_NAME = "Putra Pratama";
const ACCOUNT_ID = "10000000-0000-4000-8000-000000000005"; // PT Hexindo Adiperkasa

async function request(url, options = {}, op = "request") {
  const res = await fetch(url, options);
  const text = await res.text();
  let body;
  try {
    body = text ? JSON.parse(text) : undefined;
  } catch {
    body = text;
  }
  if (!res.ok) {
    throw new Error(`${op} failed [HTTP ${res.status}]: ${typeof body === "string" ? body : JSON.stringify(body)}`);
  }
  return body;
}

async function main() {
  console.log(`=== Setting up Havent Login Student for ${TARGET_EMAIL} ===`);

  // 1. Get Keycloak Admin Token
  console.log("1. Authenticating with Keycloak...");
  const tokenData = await request(
    `${KEYCLOAK_BASE_URL}/realms/master/protocol/openid-connect/token`,
    {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "password",
        client_id: "admin-cli",
        username: ADMIN_USER,
        password: ADMIN_PASS,
      }),
    },
    "Keycloak Admin Login"
  );

  const kcHeaders = {
    authorization: `Bearer ${tokenData.access_token}`,
    "content-type": "application/json",
  };
  const adminApi = `${KEYCLOAK_BASE_URL}/admin/realms/${encodeURIComponent(REALM)}`;

  // Find or create user in Keycloak
  const users = await request(
    `${adminApi}/users?email=${encodeURIComponent(TARGET_EMAIL)}&exact=true`,
    { headers: kcHeaders },
    "Find User"
  );

  let keycloakUserId;
  if (users.length > 0) {
    keycloakUserId = users[0].id;
    console.log(`Keycloak user already exists with ID: ${keycloakUserId}`);
  } else {
    console.log(`Creating Keycloak user for ${TARGET_EMAIL}...`);
    const createRes = await fetch(`${adminApi}/users`, {
      method: "POST",
      headers: kcHeaders,
      body: JSON.stringify({
        username: TARGET_EMAIL,
        email: TARGET_EMAIL,
        firstName: "Putra",
        lastName: "Pratama",
        enabled: true,
        emailVerified: false,
        attributes: { mis_account_source: ["manual"] },
        requiredActions: ["UPDATE_PASSWORD"],
      }),
    });
    if (createRes.status !== 201) {
      const errText = await createRes.text();
      throw new Error(`Failed to create Keycloak user [HTTP ${createRes.status}]: ${errText}`);
    }
    const createdUsers = await request(
      `${adminApi}/users?email=${encodeURIComponent(TARGET_EMAIL)}&exact=true`,
      { headers: kcHeaders },
      "Get Created User"
    );
    keycloakUserId = createdUsers[0].id;
    console.log(`Created Keycloak user ID: ${keycloakUserId}`);
  }

  // Ensure 'student' role is assigned
  const roles = await request(`${adminApi}/roles`, { headers: kcHeaders }, "Get Roles");
  const studentRole = roles.find((r) => r.name === "student");
  if (studentRole) {
    await fetch(`${adminApi}/users/${keycloakUserId}/role-mappings/realm`, {
      method: "POST",
      headers: kcHeaders,
      body: JSON.stringify([studentRole]),
    });
    console.log("Assigned 'student' role to Keycloak user.");
  }

  // Ensure UPDATE_PASSWORD required action is set
  await fetch(`${adminApi}/users/${keycloakUserId}`, {
    method: "PUT",
    headers: kcHeaders,
    body: JSON.stringify({
      requiredActions: ["UPDATE_PASSWORD"],
    }),
  });
  console.log("Ensured UPDATE_PASSWORD required action in Keycloak.");

  // 2. Connect to student_db
  console.log("2. Connecting to student_db...");
  const dbStudent = new Client({
    host: "localhost",
    port: 5433,
    user: "mis_student",
    password: "LocalStudentDb_2026!",
    database: "student_db",
  });
  await dbStudent.connect();

  const stProf = await dbStudent.query(
    "SELECT student_id FROM student_profile WHERE keycloak_subject = $1",
    [keycloakUserId]
  );
  let studentId;
  if (stProf.rows.length) {
    studentId = stProf.rows[0].student_id;
  } else {
    const insSt = await dbStudent.query(
      `INSERT INTO student_profile (student_id, keycloak_subject, created_at, updated_at)
       VALUES (gen_random_uuid(), $1, NOW(), NOW())
       RETURNING student_id`,
      [keycloakUserId]
    );
    studentId = insSt.rows[0].student_id;
  }
  console.log(`student_db student_profile student_id = ${studentId}`);
  await dbStudent.end();

  // 3. Connect to internal_db
  console.log("3. Connecting to internal_db...");
  const dbInternal = new Client({
    host: "localhost",
    port: 1433,
    user: "mis_internal",
    password: "LocalInternalDb_2026!",
    database: "internal_db",
  });
  await dbInternal.connect();

  // Upsert student_master_profile with activation_expires_at = NOW() - INTERVAL '1 hour'
  // so it is immediately eligible for "Resend Activation Link"!
  const masterProf = await dbInternal.query(
    "SELECT id FROM student_master_profile WHERE email = $1",
    [TARGET_EMAIL]
  );

  let masterId;
  if (masterProf.rows.length) {
    masterId = masterProf.rows[0].id;
    await dbInternal.query(
      `UPDATE student_master_profile
       SET keycloak_subject = $1, student_id = $2, name = $3, account_id = $4,
           company_role = 'IT Specialist', portal_enabled = true, first_login_at = null,
           last_login_at = null, activation_expires_at = NOW() - INTERVAL '1 hour', updated_at = NOW()
       WHERE id = $5`,
      [keycloakUserId, studentId, TARGET_NAME, ACCOUNT_ID, masterId]
    );
  } else {
    const insMaster = await dbInternal.query(
      `INSERT INTO student_master_profile 
         (id, keycloak_subject, student_id, name, email, company_role, account_id, portal_enabled, first_login_at, last_login_at, activation_expires_at, created_at, updated_at)
       VALUES 
         (gen_random_uuid(), $1, $2, $3, $4, 'IT Specialist', $5, true, null, null, NOW() - INTERVAL '1 hour', NOW(), NOW())
       RETURNING id`,
      [keycloakUserId, studentId, TARGET_NAME, TARGET_EMAIL, ACCOUNT_ID]
    );
    masterId = insMaster.rows[0].id;
  }
  console.log(`internal_db student_master_profile ready: id = ${masterId}`);

  // Fetch final status representation
  const finalCheck = await dbInternal.query(
    `SELECT smp.id, smp.name, smp.email, smp.portal_enabled, smp.first_login_at, smp.activation_expires_at, acc.name as account_name
     FROM student_master_profile smp
     LEFT JOIN account acc ON acc.id = smp.account_id
     WHERE smp.id = $1`,
    [masterId]
  );
  console.log("\nStudent Profile Record:", finalCheck.rows[0]);

  await dbInternal.end();

  console.log("\n========================================================");
  console.log("STUDENT CREATED WITH STATUS: Haven't login");
  console.log(`Email:     ${TARGET_EMAIL}`);
  console.log(`Name:      ${TARGET_NAME}`);
  console.log("Portal status is HAVENT_LOGIN and activation link is set to expired.");
  console.log("You can now go to Admin > Students, view this student, and click 'Resend Activation Link'!");
  console.log("========================================================");
}

main().catch((err) => {
  console.error("Setup failed:", err);
  process.exit(1);
});
