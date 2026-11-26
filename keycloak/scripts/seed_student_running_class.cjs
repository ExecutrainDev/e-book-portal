"use strict";

const { Client } = require("pg");
const crypto = require("crypto");

async function main() {
  console.log("=== Seeding Running Training with Shared Syllabus & Practice Files for Student ===");

  const db = new Client({
    host: "localhost",
    port: 1433,
    user: "mis_internal",
    password: "LocalInternalDb_2026!",
    database: "internal_db",
  });
  await db.connect();

  try {
    await db.query("BEGIN");

    const TRAINING_ID = "f1a2c3d4-0020-4000-8000-000000000010"; // E012
    const COURSE_ID = "c1260000-0000-4000-8000-000000000002";   // Power BI Fundamental
    const BOOK_ID = "5247cf00-9fc3-4b4d-89f5-26425aed6b0f";     // Version 2 Book
    const TRAINER_GRADY_ID = "20000000-0000-4000-8000-000000000002";

    // 1. Ensure E012 training is ONGOING and has the book assigned
    await db.query(
      `UPDATE training
       SET status = 'ONGOING',
           book_id = $1,
           name = 'Public Workshop: Power BI Data Modeling & Dashboards (Running Today)',
           updated_at = NOW()
       WHERE id = $2`,
      [BOOK_ID, TRAINING_ID]
    );
    console.log("1. Training E012 status set to ONGOING with book assigned.");

    // 2. Ensure sessions are set for TODAY (2026-11-26) and TOMORROW (2026-11-27)
    // Starts at 09:00 WIB (02:00 UTC) to 17:00 WIB (10:00 UTC)
    await db.query(
      `UPDATE training_session
       SET starts_at = '2026-11-26 02:00:00+00',
           ends_at = '2026-11-26 10:00:00+00',
           updated_at = NOW()
       WHERE id = 'f1a2c3d4-0020-4000-8000-000000000021'`
    );
    await db.query(
      `UPDATE training_session
       SET starts_at = '2026-11-27 02:00:00+00',
           ends_at = '2026-11-27 10:00:00+00',
           updated_at = NOW()
       WHERE id = 'f1a2c3d4-0020-4000-8000-000000000022'`
    );
    console.log("2. Sessions updated for 2026-11-26 (Today) & 2026-11-27 (Tomorrow).");

    // 3. Ensure student@executrain.co.id and student@executrain.com are enrolled in E012
    const studentsToEnroll = [
      {
        fullName: "Budi Santoso",
        email: "student@executrain.co.id",
        studentId: "40000000-0000-4000-8000-000000000099",
        studentSub: "d76697d3-2db9-4740-8fac-1c374d22f066",
      },
      {
        fullName: "Rizky Ananda",
        email: "student@executrain.com",
        studentId: "c1d8f71e-4743-40fe-85cf-afd5154f9f2e",
        studentSub: "24c51488-f1c8-4ee0-8bee-f4d2fa3b3988",
      },
    ];

    for (const s of studentsToEnroll) {
      // Check if participant already exists by name or subject
      const existing = await db.query(
        `SELECT id FROM participant WHERE training_id = $1 AND (student_subject = $2 OR full_name = $3)`,
        [TRAINING_ID, s.studentSub, s.fullName]
      );

      let participantId;
      if (existing.rows.length > 0) {
        participantId = existing.rows[0].id;
        await db.query(
          `UPDATE participant
           SET student_id = $1,
               student_subject = $2,
               full_name = $3,
               registered_at = NOW(),
               updated_at = NOW()
           WHERE id = $4`,
          [s.studentId, s.studentSub, s.fullName, participantId]
        );
        console.log(`3. Updated participant record for ${s.fullName} (${s.email}).`);
      } else {
        participantId = crypto.randomUUID();
        await db.query(
          `INSERT INTO participant (id, training_id, student_id, student_subject, full_name, registered_at, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, NOW(), NOW(), NOW())`,
          [participantId, TRAINING_ID, s.studentId, s.studentSub, s.fullName]
        );
        console.log(`3. Inserted participant record for ${s.fullName} (${s.email}).`);
      }
    }

    // 4. Ensure Shared Class Materials (Practice Files) exist for E012
    // Delete existing class materials for E012 to avoid duplicates
    await db.query(`DELETE FROM class_material WHERE training_id = $1`, [TRAINING_ID]);

    const materials = [
      {
        fileName: "Modul 1 - Power BI Fundamental & Data Modeling.pdf",
        materialUrl: "https://res.cloudinary.com/moswslil/image/authenticated/s--KHdTpYsQ--/v1794215350/course-practice-files/practice-2abe3b47-ec47-474d-bbca-43313ea918d9.pdf",
        publicId: "course-practice-files/practice-2abe3b47-ec47-474d-bbca-43313ea918d9",
        resourceType: "image",
        format: "pdf",
      },
      {
        fileName: "Modul 2 - Advanced DAX Calculations & Interactive Dashboard.pdf",
        materialUrl: "https://res.cloudinary.com/moswslil/image/authenticated/s--KHdTpYsQ--/v1794215350/course-practice-files/practice-2abe3b47-ec47-474d-bbca-43313ea918d9.pdf",
        publicId: "course-practice-files/practice-2abe3b47-ec47-474d-bbca-43313ea918d9",
        resourceType: "image",
        format: "pdf",
      },
      {
        fileName: "[User Stories] PRJ-2026-010 Manulife Exit Form.pdf",
        materialUrl: "https://res.cloudinary.com/moswslil/image/authenticated/s--KHdTpYsQ--/v1794215350/course-practice-files/practice-2abe3b47-ec47-474d-bbca-43313ea918d9.pdf",
        publicId: "course-practice-files/practice-2abe3b47-ec47-474d-bbca-43313ea918d9",
        resourceType: "image",
        format: "pdf",
      },
    ];

    for (const m of materials) {
      await db.query(
        `INSERT INTO class_material (
           id, training_id, file_name, material_url, cloudinary_public_id,
           cloudinary_resource_type, cloudinary_format, shared_at,
           uploaded_by_subject, created_at, updated_at
         ) VALUES (
           gen_random_uuid(), $1, $2, $3, $4, $5, $6, NOW(), $7, NOW(), NOW()
         )`,
        [
          TRAINING_ID,
          m.fileName,
          m.materialUrl,
          m.publicId,
          m.resourceType,
          m.format,
          TRAINER_GRADY_ID,
        ]
      );
      console.log(`4. Shared practice file added: "${m.fileName}".`);
    }

    await db.query("COMMIT");
    console.log("\nSUCCESS: All dummy running training data successfully injected!");
  } catch (err) {
    await db.query("ROLLBACK");
    console.error("Error seeding running training:", err);
    throw err;
  } finally {
    await db.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
