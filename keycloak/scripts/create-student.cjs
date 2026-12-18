"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { Client } = require("pg");

function readEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  return Object.fromEntries(
    fs.readFileSync(filePath, "utf8")
      .split(/\r?\n/)
      .filter((line) => line && !line.startsWith("#") && line.includes("="))
      .map((line) => {
        const index = line.indexOf("=");
        return [line.slice(0, index).trim(), line.slice(index + 1).trim().replace(/^(['"])(.*)\1$/, "$2")];
      }),
  );
}

const root = path.resolve(__dirname, "../..");
const fileEnv = readEnvFile(path.join(root, "keycloak", ".env"));
const env = { ...fileEnv, ...process.env };
const baseUrl = env.KEYCLOAK_ADMIN_URL || `http://localhost:${env.KEYCLOAK_PORT || "8080"}`;
const realm = env.KEYCLOAK_REALM || "mis-student-portal";
const adminUsername = env.KEYCLOAK_ADMIN_USERNAME || env.KC_BOOTSTRAP_ADMIN_USERNAME || "admin";
const adminPassword = env.KEYCLOAK_ADMIN_PASSWORD || env.KC_BOOTSTRAP_ADMIN_PASSWORD || "LocalKeycloakAdmin_2026!";

const STUDENT_EMAIL = "student@excelearn.co.id";
const STUDENT_PASSWORD = "Student123!";
const STUDENT_NAME = "Rizky Ananda";

async function request(url, options = {}, operation = options.method || "GET") {
  const response = await fetch(url, options);
  const text = await response.text();
  let body;
  try {
    body = text ? JSON.parse(text) : undefined;
  } catch {
    body = text;
  }
  if (!response.ok) {
    throw new Error(`${operation} failed with HTTP ${response.status}: ${typeof body === "string" ? body : JSON.stringify(body)}`);
  }
  return body;
}

async function main() {
  console.log(`Connecting to Keycloak at ${baseUrl}...`);
  const adminToken = await request(
    `${baseUrl}/realms/master/protocol/openid-connect/token`,
    {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "password",
        client_id: "admin-cli",
        username: adminUsername,
        password: adminPassword,
      }),
    },
    "requesting Keycloak admin token",
  );

  const headers = {
    authorization: `Bearer ${adminToken.access_token}`,
    "content-type": "application/json",
  };
  const adminApi = `${baseUrl}/admin/realms/${encodeURIComponent(realm)}`;

  console.log(`Checking existing user ${STUDENT_EMAIL}...`);
  const existing = await request(`${adminApi}/users?username=${encodeURIComponent(STUDENT_EMAIL)}&exact=true`, { headers }, `finding ${STUDENT_EMAIL}`);
  let user = existing[0];

  if (!user) {
    console.log(`Creating user ${STUDENT_EMAIL}...`);
    await request(`${adminApi}/users`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        username: STUDENT_EMAIL,
        email: STUDENT_EMAIL,
        firstName: "Rizky",
        lastName: "Ananda",
        enabled: true,
        emailVerified: true,
        credentials: [{ type: "password", value: STUDENT_PASSWORD, temporary: false }],
      }),
    }, `creating ${STUDENT_EMAIL}`);
    user = (await request(`${adminApi}/users?username=${encodeURIComponent(STUDENT_EMAIL)}&exact=true`, { headers }, `finding created user ${STUDENT_EMAIL}`))[0];
  } else {
    console.log(`Updating existing user ${STUDENT_EMAIL}...`);
    await request(`${adminApi}/users/${user.id}`, {
      method: "PUT",
      headers,
      body: JSON.stringify({ firstName: "Rizky", lastName: "Ananda", email: STUDENT_EMAIL, enabled: true, emailVerified: true }),
    }, `updating ${STUDENT_EMAIL}`);
    await request(`${adminApi}/users/${user.id}/reset-password`, {
      method: "PUT",
      headers,
      body: JSON.stringify({ type: "password", value: STUDENT_PASSWORD, temporary: false }),
    }, `resetting password for ${STUDENT_EMAIL}`);
  }

  if (!user || !user.id) throw new Error("Could not obtain Keycloak user ID");
  console.log(`Keycloak User ID: ${user.id}`);

  // Assign student role
  const studentRole = await request(`${adminApi}/roles/student`, { headers }, "reading student role");
  await request(`${adminApi}/users/${user.id}/role-mappings/realm`, {
    method: "POST",
    headers,
    body: JSON.stringify([studentRole]),
  }, "assigning student role");
  console.log("Keycloak student role assigned successfully.");

  // Also reset password for meganb
  try {
    const meganRes = await request(`${adminApi}/users?username=meganb@m365x90527621.onmicrosoft.com&exact=true`, { headers }, "finding meganb");
    if (meganRes[0]) {
      await request(`${adminApi}/users/${meganRes[0].id}/reset-password`, {
        method: "PUT",
        headers,
        body: JSON.stringify({ type: "password", value: STUDENT_PASSWORD, temporary: false }),
      }, "resetting password for meganb");
      console.log("Also updated Megan Bowen password to Student123!");
    }
  } catch (e) {
    console.warn("Could not update meganb password:", e.message);
  }

  // Connect to internal_db (port 1433)
  const dbInternal = new Client({
    host: "localhost",
    port: 1433,
    user: "mis_internal",
    password: "LocalInternalDb_2026!",
    database: "internal_db",
  });
  await dbInternal.connect();
  console.log("Connected to internal_db.");

  try {
    // 1. Create or update student_master_profile
    const accountId = "10000000-0000-4000-8000-000000000005"; // PT Hexindo Adiperkasa
    const profileRes = await dbInternal.query(
      `SELECT id FROM student_master_profile WHERE email = $1 OR keycloak_subject = $2`,
      [STUDENT_EMAIL, user.id]
    );

    let profileId;
    if (profileRes.rows.length > 0) {
      profileId = profileRes.rows[0].id;
      await dbInternal.query(
        `UPDATE student_master_profile 
         SET keycloak_subject = $1, name = $2, email = $3, company_role = 'Data Analyst', account_id = $4, portal_enabled = true, updated_at = NOW()
         WHERE id = $5`,
        [user.id, STUDENT_NAME, STUDENT_EMAIL, accountId, profileId]
      );
      console.log(`Updated student_master_profile ${profileId}`);
    } else {
      profileId = "40000000-0000-4000-8000-000000000099";
      await dbInternal.query(
        `INSERT INTO student_master_profile (id, keycloak_subject, name, email, company_role, account_id, portal_enabled, created_at, updated_at)
         VALUES ($1, $2, $3, $4, 'Data Analyst', $5, true, NOW(), NOW())
         ON CONFLICT (email) DO UPDATE SET keycloak_subject = $2, name = $3, portal_enabled = true`,
        [profileId, user.id, STUDENT_NAME, STUDENT_EMAIL, accountId]
      );
      console.log(`Created student_master_profile ${profileId}`);
    }

    // 2. Link Rizky Ananda in the active training E001 (10000000-0000-4000-8000-000000000011)
    const activeTrainingId = "10000000-0000-4000-8000-000000000011";
    const partRes = await dbInternal.query(
      `SELECT id FROM participant WHERE training_id = $1 AND (full_name = 'Rizky Ananda' OR student_subject = $2)`,
      [activeTrainingId, user.id]
    );

    if (partRes.rows.length > 0) {
      await dbInternal.query(
        `UPDATE participant 
         SET student_id = $1, student_subject = $2, full_name = $3, updated_at = NOW()
         WHERE id = $4`,
        [profileId, user.id, STUDENT_NAME, partRes.rows[0].id]
      );
      console.log(`Linked active training participant ${partRes.rows[0].id} to user ${user.id}`);
    } else {
      await dbInternal.query(
        `INSERT INTO participant (id, training_id, student_id, student_subject, full_name, registered_at, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, NOW(), NOW(), NOW())`,
        [activeTrainingId, profileId, user.id, STUDENT_NAME]
      );
      console.log(`Created new participant for active training linked to user ${user.id}`);
    }

    // Also link finished training if exists
    const finishedTrainingId = "f1a2c3d4-0009-4000-8000-000000000001";
    const finExists = await dbInternal.query(`SELECT id FROM training WHERE id = $1`, [finishedTrainingId]);
    if (finExists.rows.length > 0) {
      const finPart = await dbInternal.query(
        `SELECT id FROM participant WHERE training_id = $1 AND (full_name = 'Rizky Ananda' OR student_subject = $2)`,
        [finishedTrainingId, user.id]
      );
      if (finPart.rows.length > 0) {
        await dbInternal.query(
          `UPDATE participant SET student_id = $1, student_subject = $2, updated_at = NOW() WHERE id = $3`,
          [profileId, user.id, finPart.rows[0].id]
        );
      } else {
        await dbInternal.query(
          `INSERT INTO participant (id, training_id, student_id, student_subject, full_name, registered_at, created_at, updated_at)
           VALUES (gen_random_uuid(), $1, $2, $3, $4, NOW(), NOW(), NOW())`,
          [finishedTrainingId, profileId, user.id, STUDENT_NAME]
        );
      }
      console.log(`Linked finished training to user ${user.id}`);
    }
  } finally {
    await dbInternal.end();
  }

  // Connect to student_db (port 5433)
  const dbStudent = new Client({
    host: "localhost",
    port: 5433,
    user: "mis_student",
    password: "LocalStudentDb_2026!",
    database: "student_db",
  });
  await dbStudent.connect();
  console.log("Connected to student_db.");

  try {
    const studentProfileRes = await dbStudent.query(
      `SELECT student_id FROM student_profile WHERE keycloak_subject = $1`,
      [user.id]
    );
    if (!studentProfileRes.rows.length) {
      await dbStudent.query(
        `INSERT INTO student_profile (student_id, keycloak_subject, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, NOW(), NOW())`,
        [user.id]
      );
      console.log(`Inserted student_profile in student_db for ${user.id}`);
    }
  } finally {
    await dbStudent.end();
  }

  console.log("\n==============================================");
  console.log("STUDENT ACCOUNT READY:");
  console.log(`Email:    ${STUDENT_EMAIL}`);
  console.log(`Password: ${STUDENT_PASSWORD}`);
  console.log(`Name:     ${STUDENT_NAME}`);
  console.log("Enrolled: Power BI Fundamental | 002 (C867B1)");
  console.log("==============================================\n");
}

main().catch((err) => {
  console.error("Setup failed:", err);
  process.exit(1);
});

