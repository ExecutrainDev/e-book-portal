"use strict";

const { Client } = require("pg");

const ONGOING_YEAR = 2026;
const ACCOUNT_ID = "10000000-0000-4000-8000-000000000005"; // PT Hexindo Adiperkasa
const COURSE_ID = "c1260000-0000-4000-8000-000000000002";  // Power BI Fundamental
const TRAINER_ID = "20000000-0000-4000-8000-000000000002"; // Grady Archie
const ROOM_ID = "10000000-0000-4000-8000-000000000023";    // TR-01 (Demo Room)

const REG_FORM_ID = "f1a2c3d4-0020-4000-8000-000000000001";
const REG_FORM_COURSE_ID = "f1a2c3d4-0020-4000-8000-000000000002";
const TRAINING_ID = "f1a2c3d4-0020-4000-8000-000000000010";

const SESSION_1_ID = "f1a2c3d4-0020-4000-8000-000000000021";
const SESSION_2_ID = "f1a2c3d4-0020-4000-8000-000000000022";

async function main() {
  console.log("=== Creating Dummy Public Training from Registration Form ===");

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

    // 1. Get next sequence for RF
    const rfSeqRes = await db.query(
      `INSERT INTO request_form_number_sequence (number_year, last_number)
       VALUES ($1, 7)
       ON CONFLICT (number_year) DO UPDATE
       SET last_number = GREATEST(request_form_number_sequence.last_number + 1, 7)
       RETURNING last_number`,
      [ONGOING_YEAR]
    );
    const rfNum = `RF-${ONGOING_YEAR}-${String(rfSeqRes.rows[0].last_number).padStart(4, "0")}`;
    console.log(`Using Registration Form Number: ${rfNum}`);

    // 2. Insert Registration Form (APPROVED)
    await db.query(
      `INSERT INTO request_form (
         id, request_form_number, form_type, status, training_title,
         training_type, number_student, language, room_rental,
         account_id, field_pic_name, field_pic_number, approved_at,
         request_date, created_by_subject, created_at, updated_at
       ) VALUES (
         $1, $2, 'REGISTRATION', 'APPROVED', 'Public Workshop: Power BI Data Modeling & Dashboards',
         'PUBLIC', 5, 'Indonesia', false,
         $3, 'Budi Santoso', '081234567890', NOW(),
         '2026-11-20', '10dbd824-5fee-4c0f-b940-3939f9e4e8bd', NOW(), NOW()
       )
       ON CONFLICT (id) DO UPDATE SET
         request_form_number = $2,
         form_type = 'REGISTRATION',
         status = 'APPROVED',
         training_title = 'Public Workshop: Power BI Data Modeling & Dashboards',
         training_type = 'PUBLIC',
         number_student = 5,
         approved_at = NOW(),
         updated_at = NOW()`,
      [REG_FORM_ID, rfNum, ACCOUNT_ID]
    );
    console.log("Registration Form record created (APPROVED).");

    // 3. Insert RequestFormCourse
    await db.query(
      `INSERT INTO request_form_course (
         id, request_form_id, course_id, delivery_type, service_type,
         amount_student, allocated_student, language, room_rental,
         location_type, location_name, special_instruction, created_at, updated_at
       ) VALUES (
         $1, $2, $3, 'PUBLIC', 'STANDARD',
         5, 5, 'Indonesia', false,
         'INTERNAL', 'ExecuTrain Jakarta Training Center', 'Public training batch for multi-company professionals.', NOW(), NOW()
       )
       ON CONFLICT (id) DO UPDATE SET
         delivery_type = 'PUBLIC',
         amount_student = 5,
         allocated_student = 5,
         updated_at = NOW()`,
      [REG_FORM_COURSE_ID, REG_FORM_ID, COURSE_ID]
    );

    // 4. Insert RequestFormSessions
    await db.query(
      `INSERT INTO request_form_session (id, request_form_course_id, requested_date, start_time, end_time, created_at, updated_at)
       VALUES 
         (gen_random_uuid(), $1, '2026-11-26', '09:00:00', '17:00:00', NOW(), NOW()),
         (gen_random_uuid(), $1, '2026-11-27', '09:00:00', '17:00:00', NOW(), NOW())
       ON CONFLICT DO NOTHING`,
      [REG_FORM_COURSE_ID]
    );

    // 5. Training Class Code Sequence
    const classSeqRes = await db.query(
      `INSERT INTO training_class_code_sequence (number_year, last_number)
       VALUES ($1, 12)
       ON CONFLICT (number_year) DO UPDATE
       SET last_number = GREATEST(training_class_code_sequence.last_number + 1, 12)
       RETURNING last_number`,
      [ONGOING_YEAR]
    );
    const classCode = `E${String(classSeqRes.rows[0].last_number).padStart(3, "0")}`;
    console.log(`Using Class Code: ${classCode}`);

    // 6. Insert Training (PUBLIC, SCHEDULED)
    await db.query(
      `INSERT INTO training (
         id, account_id, name, course_id, request_form_id, class_code_year,
         class_code, expected_students, training_type, status, base_fee,
         trainer_tests_enabled, created_at, updated_at
       ) VALUES (
         $1, $2, 'Public Workshop: Power BI Data Modeling & Dashboards', $3, $4, $5,
         $6, 5, 'PUBLIC', 'SCHEDULED', 15000000.00,
         false, NOW(), NOW()
       )
       ON CONFLICT (id) DO UPDATE SET
         name = 'Public Workshop: Power BI Data Modeling & Dashboards',
         class_code = $6,
         training_type = 'PUBLIC',
         status = 'SCHEDULED',
         updated_at = NOW()`,
      [TRAINING_ID, ACCOUNT_ID, COURSE_ID, REG_FORM_ID, ONGOING_YEAR, classCode]
    );
    console.log("Training record created (PUBLIC, SCHEDULED).");

    // 7. Insert Sessions (2 Days, Nov 26-27, 2026)
    await db.query(
      `INSERT INTO training_session (
         id, training_id, session_number, starts_at, ends_at, class_location, created_at, updated_at
       ) VALUES 
         ($1, $2, 1, '2026-11-26 02:00:00+00', '2026-11-26 10:00:00+00', 'OFFLINE', NOW(), NOW()),
         ($3, $2, 2, '2026-11-27 02:00:00+00', '2026-11-27 10:00:00+00', 'OFFLINE', NOW(), NOW())
       ON CONFLICT (id) DO UPDATE SET
         starts_at = EXCLUDED.starts_at,
         ends_at = EXCLUDED.ends_at,
         class_location = 'OFFLINE',
         updated_at = NOW()`,
      [SESSION_1_ID, TRAINING_ID, SESSION_2_ID]
    );

    // 8. Room Booking (TR-01 / Demo Room)
    await db.query(
      `INSERT INTO booking_room (
         id, session_id, room_id, booking_name, detail_booking, start_time, end_time, created_at, updated_at
       ) VALUES 
         (gen_random_uuid(), $1, $3, 'Public Workshop: Power BI', $4, '09:00:00', '17:00:00', NOW(), NOW()),
         (gen_random_uuid(), $2, $3, 'Public Workshop: Power BI', $4, '09:00:00', '17:00:00', NOW(), NOW())
       ON CONFLICT DO NOTHING`,
      [SESSION_1_ID, SESSION_2_ID, ROOM_ID, `Registration Form ${rfNum}`]
    );

    // 9. Trainer Assignment (Grady Archie)
    await db.query(
      `INSERT INTO training_trainer_assignment (
         id, training_id, trainer_profile_id, assignment_type, assigned_at, created_at, updated_at
       ) VALUES (
         gen_random_uuid(), $1, $2, 'PRIMARY', NOW(), NOW(), NOW()
       )
       ON CONFLICT DO NOTHING`,
      [TRAINING_ID, TRAINER_ID]
    );

    // 10. Enroll Participants
    const participants = [
      "Ahmad Fauzi (Public Participant)",
      "Dewi Lestari (Public Participant)",
      "Rendra Pratama (Public Participant)",
    ];
    for (const name of participants) {
      await db.query(
        `INSERT INTO participant (id, training_id, full_name, registered_at, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, NOW(), NOW(), NOW())`,
        [TRAINING_ID, name]
      );
    }
    console.log(`Enrolled ${participants.length} public participants.`);

    await db.query("COMMIT");
    console.log("\n========================================================");
    console.log("PUBLIC TRAINING SUCCESSFULLY CREATED!");
    console.log(`Class Code:       ${classCode}`);
    console.log(`Training Title:   Public Workshop: Power BI Data Modeling & Dashboards`);
    console.log(`Type:             PUBLIC`);
    console.log(`Status:           SCHEDULED`);
    console.log(`Registration Form:${rfNum} (APPROVED)`);
    console.log(`Trainer:          Grady Archie`);
    console.log(`Room:             TR-01 (Demo Room)`);
    console.log(`Sessions:         Nov 26, 2026 & Nov 27, 2026 (09:00 - 17:00 WIB)`);
    console.log(`Participants:     ${participants.join(", ")}`);
    console.log("========================================================");
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    await db.end();
  }
}

main().catch((err) => {
  console.error("Failed to seed public training:", err);
  process.exit(1);
});
