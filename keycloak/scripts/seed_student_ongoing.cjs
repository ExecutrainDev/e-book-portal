"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { Client } = require("pg");

const KEYCLOAK_BASE_URL = "http://localhost:8080";
const REALM = "mis-student-portal";
const ADMIN_USER = "admin";
const ADMIN_PASS = "LocalKeycloakAdmin_2026!";

const STUDENTS = [
  {
    email: "student@executrain.com",
    name: "Rizky Ananda",
    password: "Student123!",
  },
  {
    email: "student@executrain.co.id",
    name: "Budi Santoso",
    password: "Student123!",
  },
];

const ONGOING_TRAINING_ID = "f1a2c3d4-0010-4000-8000-000000000001";
const SESSION_1_ID = "f1a2c3d4-0010-4000-8000-000000000031";
const COURSE_ID = "c1260000-0000-4000-8000-000000000002";
const ACCOUNT_ID = "10000000-0000-4000-8000-000000000005"; // PT Hexindo Adiperkasa
const TRAINER_SUB = "68d72c5e-78ca-44f2-8803-1e7c9585d82d"; // Grady Archie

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
  console.log("=== Setting up Dummy Student & Ongoing Training with Module ===");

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

  // Get student role
  const studentRole = await request(`${adminApi}/roles/student`, { headers: kcHeaders }, "Get student role");

  const createdUserSubjects = [];

  for (const s of STUDENTS) {
    console.log(`Configuring Keycloak user ${s.email}...`);
    const users = await request(
      `${adminApi}/users?username=${encodeURIComponent(s.email)}&exact=true`,
      { headers: kcHeaders },
      `Find user ${s.email}`
    );
    let user = users[0];

    if (!user) {
      await request(
        `${adminApi}/users`,
        {
          method: "POST",
          headers: kcHeaders,
          body: JSON.stringify({
            username: s.email,
            email: s.email,
            firstName: s.name.split(" ")[0],
            lastName: s.name.split(" ").slice(1).join(" ") || "Student",
            enabled: true,
            emailVerified: true,
            credentials: [{ type: "password", value: s.password, temporary: false }],
          }),
        },
        `Create user ${s.email}`
      );
      const createdUsers = await request(
        `${adminApi}/users?username=${encodeURIComponent(s.email)}&exact=true`,
        { headers: kcHeaders },
        `Find created user ${s.email}`
      );
      user = createdUsers[0];
    } else {
      await request(
        `${adminApi}/users/${user.id}`,
        {
          method: "PUT",
          headers: kcHeaders,
          body: JSON.stringify({
            email: s.email,
            firstName: s.name.split(" ")[0],
            lastName: s.name.split(" ").slice(1).join(" ") || "Student",
            enabled: true,
            emailVerified: true,
          }),
        },
        `Update user ${s.email}`
      );
      await request(
        `${adminApi}/users/${user.id}/reset-password`,
        {
          method: "PUT",
          headers: kcHeaders,
          body: JSON.stringify({ type: "password", value: s.password, temporary: false }),
        },
        `Reset password for ${s.email}`
      );
    }

    // Assign student role
    await request(
      `${adminApi}/users/${user.id}/role-mappings/realm`,
      {
        method: "POST",
        headers: kcHeaders,
        body: JSON.stringify([studentRole]),
      },
      `Assign student role to ${s.email}`
    );

    createdUserSubjects.push({ email: s.email, sub: user.id, name: s.name, password: s.password });
    console.log(`Keycloak user ${s.email} ready (sub: ${user.id}). Password set to: ${s.password}`);
  }

  // 2. Connect to internal_db (port 1433)
  console.log("\n2. Connecting to internal_db...");
  const dbInternal = new Client({
    host: "localhost",
    port: 1433,
    user: "mis_internal",
    password: "LocalInternalDb_2026!",
    database: "internal_db",
  });
  await dbInternal.connect();

  // 3. Connect to student_db (port 5433)
  console.log("3. Connecting to student_db...");
  const dbStudent = new Client({
    host: "localhost",
    port: 5433,
    user: "mis_student",
    password: "LocalStudentDb_2026!",
    database: "student_db",
  });
  await dbStudent.connect();

  try {
    for (const u of createdUserSubjects) {
      // 2a. Sync student_db (student_profile)
      const stProf = await dbStudent.query(
        "SELECT student_id FROM student_profile WHERE keycloak_subject = $1",
        [u.sub]
      );
      let studentId;
      if (stProf.rows.length) {
        studentId = stProf.rows[0].student_id;
      } else {
        const ins = await dbStudent.query(
          "INSERT INTO student_profile (student_id, keycloak_subject, created_at, updated_at) VALUES (gen_random_uuid(), $1, NOW(), NOW()) RETURNING student_id",
          [u.sub]
        );
        studentId = ins.rows[0].student_id;
      }
      console.log(`student_db student_profile ready for ${u.email}: student_id = ${studentId}`);

      // 2b. Sync internal_db (student_master_profile)
      const masterRes = await dbInternal.query(
        "SELECT id FROM student_master_profile WHERE email = $1 OR keycloak_subject = $2",
        [u.email, u.sub]
      );
      let masterId;
      if (masterRes.rows.length) {
        masterId = masterRes.rows[0].id;
        await dbInternal.query(
          `UPDATE student_master_profile 
           SET keycloak_subject = $1, student_id = $2, name = $3, email = $4, company_role = 'Data Analyst', account_id = $5, portal_enabled = true, updated_at = NOW()
           WHERE id = $6`,
          [u.sub, studentId, u.name, u.email, ACCOUNT_ID, masterId]
        );
      } else {
        const insMaster = await dbInternal.query(
          `INSERT INTO student_master_profile (id, keycloak_subject, student_id, name, email, company_role, account_id, portal_enabled, created_at, updated_at)
           VALUES (gen_random_uuid(), $1, $2, $3, $4, 'Data Analyst', $5, true, NOW(), NOW())
           RETURNING id`,
          [u.sub, studentId, u.name, u.email, ACCOUNT_ID]
        );
        masterId = insMaster.rows[0].id;
      }
      console.log(`internal_db student_master_profile ready for ${u.email}: id = ${masterId}`);

      // 2c. Enroll participant in ONGOING training
      const partRes = await dbInternal.query(
        "SELECT id FROM participant WHERE training_id = $1 AND (student_subject = $2 OR full_name = $3)",
        [ONGOING_TRAINING_ID, u.sub, u.name]
      );
      let participantId;
      if (partRes.rows.length) {
        participantId = partRes.rows[0].id;
        await dbInternal.query(
          `UPDATE participant 
           SET student_id = $1, student_subject = $2, full_name = $3, updated_at = NOW()
           WHERE id = $4`,
          [studentId, u.sub, u.name, participantId]
        );
      } else {
        const insPart = await dbInternal.query(
          `INSERT INTO participant (id, training_id, student_id, student_subject, full_name, registered_at, created_at, updated_at)
           VALUES (gen_random_uuid(), $1, $2, $3, $4, NOW(), NOW(), NOW())
           RETURNING id`,
          [ONGOING_TRAINING_ID, studentId, u.sub, u.name]
        );
        participantId = insPart.rows[0].id;
      }
      console.log(`Participant enrolled in today ongoing training: ${participantId}`);

      // 2d. Attendance for today session 1
      await dbInternal.query(
        `INSERT INTO attendance (id, participant_id, session_id, status, checkin_time, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, 'PRESENT', NOW(), NOW(), NOW())
         ON CONFLICT (participant_id, session_id) DO UPDATE SET status = 'PRESENT', checkin_time = NOW()`,
        [participantId, SESSION_1_ID]
      );
      console.log(`Attendance marked PRESENT for today session 1`);
    }

    // 4. Add Dummy Modul / Practice Files
    console.log("\n4. Adding Dummy Modul / Course Materials...");

    const dummyModules = [
      {
        id: "f1a2c3d4-0010-4000-8000-000000000091",
        coursePracticeFileId: "c1260000-0000-4000-8000-000000000091",
        fileName: "Modul 1 - Power BI Fundamental & Data Modeling.pdf",
        publicId: "course-practice-files/practice-2abe3b47-ec47-474d-bbca-43313ea918d9",
        url: "https://res.cloudinary.com/moswslil/image/authenticated/s--KHdTpYsQ--/v1794215350/course-practice-files/practice-2abe3b47-ec47-474d-bbca-43313ea918d9.pdf",
      },
      {
        id: "f1a2c3d4-0010-4000-8000-000000000092",
        coursePracticeFileId: "c1260000-0000-4000-8000-000000000092",
        fileName: "Modul 2 - Advanced DAX Calculations & Interactive Dashboard.pdf",
        publicId: "course-practice-files/practice-2abe3b47-ec47-474d-bbca-43313ea918d9",
        url: "https://res.cloudinary.com/moswslil/image/authenticated/s--KHdTpYsQ--/v1794215350/course-practice-files/practice-2abe3b47-ec47-474d-bbca-43313ea918d9.pdf",
      },
    ];

    for (const mod of dummyModules) {
      // CoursePracticeFile
      await dbInternal.query(
        `INSERT INTO course_practice_file (id, course_id, file_name, file_url, source_type, cloudinary_public_id, cloudinary_resource_type, cloudinary_format, created_at, updated_at)
         VALUES ($1, $2, $3, $4, 'COURSE', $5, 'image', 'pdf', NOW(), NOW())
         ON CONFLICT (id) DO UPDATE SET file_name = $3, file_url = $4, source_type = 'COURSE', cloudinary_public_id = $5, updated_at = NOW()`,
        [mod.coursePracticeFileId, COURSE_ID, mod.fileName, mod.url, mod.publicId]
      );

      // ClassMaterial
      await dbInternal.query(
        `INSERT INTO class_material (id, training_id, material_url, file_name, cloudinary_public_id, cloudinary_resource_type, cloudinary_format, uploaded_by_subject, shared_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, 'image', 'pdf', $6, NOW(), NOW(), NOW())
         ON CONFLICT (id) DO UPDATE SET file_name = $4, material_url = $3, cloudinary_public_id = $5, shared_at = NOW(), updated_at = NOW()`,
        [mod.id, ONGOING_TRAINING_ID, mod.url, mod.fileName, mod.publicId, TRAINER_SUB]
      );
      console.log(`Seeded and shared material: "${mod.fileName}"`);
    }

    // Verify training status
    await dbInternal.query(
      `UPDATE training 
       SET status = 'ONGOING', updated_at = NOW() 
       WHERE id = $1`,
      [ONGOING_TRAINING_ID]
    );

    console.log("\n========================================================");
    console.log("DUMMY STUDENT & ONGOING TODAY TRAINING READY!");
    console.log("Portal URL: http://localhost:3001");
    console.log("Student 1:  student@executrain.com  / Password: Student123!");
    console.log("Student 2:  student@executrain.co.id / Password: Student123!");
    console.log("Course:     Power BI Fundamental - Hexindo Batch 2 (ONGOING TODAY)");
    console.log("Modules:    Modul 1 - Power BI Fundamental & Data Modeling.pdf");
    console.log("            Modul 2 - Advanced DAX Calculations & Interactive Dashboard.pdf");
    console.log("========================================================\n");
  } finally {
    await dbInternal.end();
    await dbStudent.end();
  }
}

main().catch((err) => {
  console.error("Setup failed:", err);
  process.exit(1);
});
