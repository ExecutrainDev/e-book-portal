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

const TRAINER_EMAIL = "trainer@excelearn.co.id";
const TRAINER_PASSWORD = "Trainer123!";
const TRAINER_NAME = "Sarah Jenkins";
const TRAINER_CODE = "TR-SJ01";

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

  console.log(`Checking existing user ${TRAINER_EMAIL}...`);
  const existing = await request(`${adminApi}/users?username=${encodeURIComponent(TRAINER_EMAIL)}&exact=true`, { headers }, `finding ${TRAINER_EMAIL}`);
  let user = existing[0];

  if (!user) {
    console.log(`Creating user ${TRAINER_EMAIL}...`);
    await request(`${adminApi}/users`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        username: TRAINER_EMAIL,
        email: TRAINER_EMAIL,
        firstName: "Sarah",
        lastName: "Jenkins",
        enabled: true,
        emailVerified: true,
        credentials: [{ type: "password", value: TRAINER_PASSWORD, temporary: false }],
      }),
    }, `creating ${TRAINER_EMAIL}`);
    user = (await request(`${adminApi}/users?username=${encodeURIComponent(TRAINER_EMAIL)}&exact=true`, { headers }, `finding created user ${TRAINER_EMAIL}`))[0];
  } else {
    console.log(`Updating existing user ${TRAINER_EMAIL}...`);
    await request(`${adminApi}/users/${user.id}`, {
      method: "PUT",
      headers,
      body: JSON.stringify({ firstName: "Sarah", lastName: "Jenkins", email: TRAINER_EMAIL, enabled: true, emailVerified: true }),
    }, `updating ${TRAINER_EMAIL}`);
    await request(`${adminApi}/users/${user.id}/reset-password`, {
      method: "PUT",
      headers,
      body: JSON.stringify({ type: "password", value: TRAINER_PASSWORD, temporary: false }),
    }, `resetting password for ${TRAINER_EMAIL}`);
  }

  if (!user || !user.id) throw new Error("Could not obtain Keycloak user ID");
  console.log(`Keycloak User ID: ${user.id}`);

  // Assign trainer role
  const trainerRole = await request(`${adminApi}/roles/trainer`, { headers }, "reading trainer role");
  await request(`${adminApi}/users/${user.id}/role-mappings/realm`, {
    method: "POST",
    headers,
    body: JSON.stringify([trainerRole]),
  }, "assigning trainer role");
  console.log("Keycloak trainer role assigned successfully.");

  // Connect to database to configure trainer_profile and assignments
  const dbClient = new Client({
    host: "localhost",
    port: 1433,
    user: "mis_internal",
    password: "LocalInternalDb_2026!",
    database: "internal_db",
  });
  await dbClient.connect();
  console.log("Connected to internal_db.");

  try {
    // 1. Create or update trainer_profile
    const existingProfileRes = await dbClient.query("SELECT id FROM trainer_profile WHERE keycloak_subject = $1 OR email = $2", [user.id, TRAINER_EMAIL]);
    let trainerProfileId;
    if (existingProfileRes.rows.length > 0) {
      trainerProfileId = existingProfileRes.rows[0].id;
      await dbClient.query(
        `UPDATE trainer_profile 
         SET keycloak_subject = $1, name = $2, email = $3, status = 'ACTIVE', specialization = 'Cybersecurity & Enterprise Architecture', first_login_at = NOW(), updated_at = NOW() 
         WHERE id = $4`,
        [user.id, TRAINER_NAME, TRAINER_EMAIL, trainerProfileId]
      );
      console.log(`Updated trainer_profile ${trainerProfileId}`);
    } else {
      trainerProfileId = "20000000-0000-4000-8000-000000000001";
      await dbClient.query(
        `INSERT INTO trainer_profile (id, keycloak_subject, trainer_code, name, email, specialization, rating, status, first_login_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, 'Cybersecurity & Enterprise Architecture', 4.90, 'ACTIVE', NOW(), NOW(), NOW())`,
        [trainerProfileId, user.id, TRAINER_CODE, TRAINER_NAME, TRAINER_EMAIL]
      );
      console.log(`Created trainer_profile ${trainerProfileId}`);
    }

    // 2. Training 1: H-1 (Tomorrow: Nov 11, 2026) -> E003
    const trainingHMinus1Id = "b1a2c3d4-0005-4000-8000-000000000001"; // Starts 2026-11-11
    // Update session date to ensure exactly tomorrow 09:00 WIB (2026-11-11 02:00:00+00)
    await dbClient.query(
      `UPDATE training_session 
       SET starts_at = '2026-11-11 02:00:00+00', ends_at = '2026-11-11 10:00:00+00' 
       WHERE training_id = $1`,
      [trainingHMinus1Id]
    );

    // End previous trainer assignment if any
    await dbClient.query(
      `UPDATE training_trainer_assignment 
       SET ended_at = NOW() 
       WHERE training_id = $1 AND ended_at IS NULL AND trainer_profile_id != $2`,
      [trainingHMinus1Id, trainerProfileId]
    );

    // Assign Sarah Jenkins to Training H-1
    const existingAssignH1 = await dbClient.query(
      `SELECT id FROM training_trainer_assignment WHERE training_id = $1 AND trainer_profile_id = $2 AND ended_at IS NULL`,
      [trainingHMinus1Id, trainerProfileId]
    );
    if (!existingAssignH1.rows.length) {
      await dbClient.query(
        `INSERT INTO training_trainer_assignment (id, training_id, trainer_profile_id, assignment_type, assigned_at, assigned_by_subject)
         VALUES (gen_random_uuid(), $1, $2, 'PRIMARY', NOW(), 'system')`,
        [trainingHMinus1Id, trainerProfileId]
      );
      console.log(`Assigned trainer to H-1 training (${trainingHMinus1Id})`);
    }

    // 3. Training 2: H-10 (10 Days from today: Nov 20, 2026) -> E002
    const trainingHMinus10Id = "10000000-0000-4000-8000-000000000012";
    // Update training name and syllabus for E002
    await dbClient.query(
      `UPDATE training 
       SET name = 'Cloud Security Architecture & Defense - Telkom Batch 1', 
           syllabus_id = '91a6dd50-e7ce-4921-9f3b-24b12711d4d2',
           expected_students = 15,
           status = 'SCHEDULED'
       WHERE id = $1`,
      [trainingHMinus10Id]
    );

    // Ensure session date is strictly Nov 20, 2026 (H-10 from Nov 10, 2026)
    await dbClient.query(
      `UPDATE training_session 
       SET starts_at = '2026-11-20 02:00:00+00', ends_at = '2026-11-20 10:00:00+00' 
       WHERE training_id = $1`,
      [trainingHMinus10Id]
    );

    // Ensure Practice File for E002 exists in class_material
    const existingMatH10 = await dbClient.query(`SELECT id FROM class_material WHERE training_id = $1`, [trainingHMinus10Id]);
    if (!existingMatH10.rows.length) {
      await dbClient.query(
        `INSERT INTO class_material (id, training_id, material_url, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, 'https://res.cloudinary.com/moswslil/raw/upload/v1731211200/Telkom_Cloud_Security_Practice_Lab.pdf', NOW(), NOW())`,
        [trainingHMinus10Id]
      );
    }

    // End previous trainer assignment on E002 if any
    await dbClient.query(
      `UPDATE training_trainer_assignment 
       SET ended_at = NOW() 
       WHERE training_id = $1 AND ended_at IS NULL AND trainer_profile_id != $2`,
      [trainingHMinus10Id, trainerProfileId]
    );

    // Assign Sarah Jenkins to Training H-10
    const existingAssignH10 = await dbClient.query(
      `SELECT id FROM training_trainer_assignment WHERE training_id = $1 AND trainer_profile_id = $2 AND ended_at IS NULL`,
      [trainingHMinus10Id, trainerProfileId]
    );
    if (!existingAssignH10.rows.length) {
      await dbClient.query(
        `INSERT INTO training_trainer_assignment (id, training_id, trainer_profile_id, assignment_type, assigned_at, assigned_by_subject)
         VALUES (gen_random_uuid(), $1, $2, 'PRIMARY', NOW(), 'system')`,
        [trainingHMinus10Id, trainerProfileId]
      );
      console.log(`Assigned trainer to H-10 training (${trainingHMinus10Id})`);
    }

    // Make sure participants are populated on E002
    const participantCountRes = await dbClient.query(`SELECT COUNT(*) as cnt FROM participant WHERE training_id = $1`, [trainingHMinus10Id]);
    const currentCount = parseInt(participantCountRes.rows[0].cnt, 10);
    if (currentCount < 10) {
      const extraStudents = [
        ["Rian Pratama", "rian.pratama@telkom.co.id", "Cloud Engineer"],
        ["Siti Nurhaliza", "siti.nurhaliza@telkom.co.id", "DevOps Engineer"],
        ["Bayu Wicaksono", "bayu.wicaksono@telkom.co.id", "System Administrator"],
        ["Dewi Anggraini", "dewi.anggraini@telkom.co.id", "Security Analyst"],
        ["Ferry Irawan", "ferry.irawan@telkom.co.id", "Network Engineer"],
        ["Gita Savitri", "gita.savitri@telkom.co.id", "IT Specialist"],
        ["Hadi Prasetyo", "hadi.prasetyo@telkom.co.id", "Infrastructure Lead"],
        ["Intan Permatasari", "intan.permatasari@telkom.co.id", "Cloud Architect"],
        ["Kevin Sanjaya", "kevin.sanjaya@telkom.co.id", "Solutions Specialist"],
        ["Lukman Hakim", "lukman.hakim@telkom.co.id", "DevSecOps Lead"],
      ];
      for (const [sName, sEmail, sRole] of extraStudents) {
        const studentId = "30000000-0000-4000-8000-" + Math.random().toString(16).slice(2, 14).padEnd(12, "0");
        const accountId = "10000000-0000-4000-8000-000000000006"; // PT Telkom Indonesia
        await dbClient.query(
          `INSERT INTO student_master_profile (id, keycloak_subject, name, email, company_role, account_id, portal_enabled, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, true, NOW(), NOW())
           ON CONFLICT (email) DO NOTHING`,
          [studentId, "subj-" + studentId, sName, sEmail, sRole, accountId]
        );
        await dbClient.query(
          `INSERT INTO participant (id, training_id, student_id, student_subject, full_name, registered_at, created_at, updated_at)
           VALUES (gen_random_uuid(), $1, $2, $3, $4, NOW(), NOW(), NOW())`,
          [trainingHMinus10Id, studentId, "subj-" + studentId, sName]
        );
      }
      console.log("Populated participants for E002.");
    }

    console.log("\n==============================================");
    console.log("Trainer Account Created & Configured Successfully!");
    console.log(`Email:    ${TRAINER_EMAIL}`);
    console.log(`Password: ${TRAINER_PASSWORD}`);
    console.log(`Name:     ${TRAINER_NAME} (${TRAINER_CODE})`);
    console.log("==============================================");
    console.log("Assigned Trainings:");
    console.log(`1. [H-1]  E003: Advanced Threat Intelligence & Incident Response - Mandiri Batch 1`);
    console.log(`          Starts: 2026-11-11 (Tomorrow, resource sharing enabled)`);
    console.log(`2. [H-10] E002: Cloud Security Architecture & Defense - Telkom Batch 1`);
    console.log(`          Starts: 2026-11-20 (In 10 days, resource sharing disabled)`);
    console.log("==============================================\n");

  } finally {
    await dbClient.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
