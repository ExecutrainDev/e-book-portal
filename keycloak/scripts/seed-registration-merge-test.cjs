"use strict";

const { Client } = require("pg");

const ONGOING_YEAR = 2026;
const ACCOUNT_ID = "10000000-0000-4000-8000-000000000005"; // PT Hexindo Adiperkasa
const COURSE_ID = "c1260000-0000-4000-8000-000000000002";  // Power BI Fundamental

// Rooms
const ROOM_TR01_ID = "10000000-0000-4000-8000-000000000023"; // TR-01 (Demo Room, cap 20)
const ROOM_TR02_ID = "33815cd3-32fc-46b8-a221-3017db44f959"; // TR-02 (Placard, cap 15)

// Trainers
const TRAINER_GRADY_ID = "20000000-0000-4000-8000-000000000002"; // Grady Archie
const TRAINER_SARAH_ID = "20000000-0000-4000-8000-000000000001"; // Sarah Jenkins

// Candidate Training 1: E012 (Fits: 5 + 3 = 8 / 20)
const CANDIDATE_1_TRAINING_ID = "f1a2c3d4-0020-4000-8000-000000000010";
const CANDIDATE_1_SESSION_1 = "f1a2c3d4-0020-4000-8000-000000000021";
const CANDIDATE_1_SESSION_2 = "f1a2c3d4-0020-4000-8000-000000000022";

// Candidate Training 2: E015 (Over Capacity: 14 + 3 = 17 / 15)
const CANDIDATE_2_TRAINING_ID = "f1a2c3d4-0030-4000-8000-000000000015";
const CANDIDATE_2_SESSION_1 = "f1a2c3d4-0030-4000-8000-000000000031";
const CANDIDATE_2_SESSION_2 = "f1a2c3d4-0030-4000-8000-000000000032";

// Waiting Registration Form for Testing
const TEST_REG_FORM_ID = "f1a2c3d4-0099-4000-8000-000000000099";
const TEST_REG_COURSE_ID = "f1a2c3d4-0099-4000-8000-000000000098";

async function main() {
  console.log("=== Seeding Test Data for Registration Form Approval (New vs Existing) ===");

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

    // Ensure Candidate 1 (E012) exists and is SCHEDULED with 5 expected students in TR-01 (cap 20)
    await db.query(
      `INSERT INTO training (
         id, account_id, name, course_id, request_form_id, class_code_year,
         class_code, expected_students, training_type, status, base_fee,
         trainer_tests_enabled, created_at, updated_at
       ) VALUES (
         $1, $2, 'Public Workshop: Power BI Data Modeling & Dashboards', $3, 'f1a2c3d4-0020-4000-8000-000000000001', $4,
         'E012', 5, 'PUBLIC', 'SCHEDULED', 15000000.00,
         false, NOW(), NOW()
       )
       ON CONFLICT (id) DO UPDATE SET
         name = 'Public Workshop: Power BI Data Modeling & Dashboards',
         class_code = 'E012',
         training_type = 'PUBLIC',
         status = 'SCHEDULED',
         expected_students = 5,
         updated_at = NOW()`,
      [CANDIDATE_1_TRAINING_ID, ACCOUNT_ID, COURSE_ID, ONGOING_YEAR]
    );

    // Sessions for Candidate 1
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
      [CANDIDATE_1_SESSION_1, CANDIDATE_1_TRAINING_ID, CANDIDATE_1_SESSION_2]
    );

    // Room booking for Candidate 1 -> TR-01 (Capacity 20)
    await db.query(
      `DELETE FROM booking_room WHERE session_id IN ($1, $2)`,
      [CANDIDATE_1_SESSION_1, CANDIDATE_1_SESSION_2]
    );
    await db.query(
      `INSERT INTO booking_room (id, session_id, room_id, booking_name, detail_booking, start_time, end_time, created_at, updated_at)
       VALUES 
         (gen_random_uuid(), $1, $3, 'Public Workshop: Power BI', 'Class E012', '09:00:00', '17:00:00', NOW(), NOW()),
         (gen_random_uuid(), $2, $3, 'Public Workshop: Power BI', 'Class E012', '09:00:00', '17:00:00', NOW(), NOW())`,
      [CANDIDATE_1_SESSION_1, CANDIDATE_1_SESSION_2, ROOM_TR01_ID]
    );

    // Trainer assignment for Candidate 1 -> Grady Archie
    await db.query(
      `DELETE FROM training_trainer_assignment WHERE training_id = $1`,
      [CANDIDATE_1_TRAINING_ID]
    );
    await db.query(
      `INSERT INTO training_trainer_assignment (id, training_id, trainer_profile_id, assignment_type, assigned_at, created_at, updated_at)
       VALUES (gen_random_uuid(), $1, $2, 'PRIMARY', NOW(), NOW(), NOW())`,
      [CANDIDATE_1_TRAINING_ID, TRAINER_GRADY_ID]
    );

    console.log("Candidate 1 (E012) verified: 5 students, Room TR-01 (Cap 20), Trainer Grady Archie -> FITS (15 seats remaining).");

    // Ensure Candidate 2 (E015) exists and is SCHEDULED with 14 expected students in TR-02 (cap 15)
    await db.query(
      `INSERT INTO training (
         id, account_id, name, course_id, request_form_id, class_code_year,
         class_code, expected_students, training_type, status, base_fee,
         trainer_tests_enabled, created_at, updated_at
       ) VALUES (
         $1, $2, 'Public - Power BI Executive Bootcamp', $3, 'f1a2c3d4-0040-4000-8000-000000000013', $4,
         'E015', 14, 'PUBLIC', 'SCHEDULED', 20000000.00,
         false, NOW(), NOW()
       )
       ON CONFLICT (id) DO UPDATE SET
         name = 'Public - Power BI Executive Bootcamp',
         class_code = 'E015',
         training_type = 'PUBLIC',
         status = 'SCHEDULED',
         expected_students = 14,
         updated_at = NOW()`,
      [CANDIDATE_2_TRAINING_ID, ACCOUNT_ID, COURSE_ID, ONGOING_YEAR]
    );

    // Sessions for Candidate 2
    const sess2Res = await db.query(
      `INSERT INTO training_session (
         id, training_id, session_number, starts_at, ends_at, class_location, created_at, updated_at
       ) VALUES 
         ('f1a2c3d4-0070-4000-8000-000000000015', $1, 1, '2026-11-26 02:00:00+00', '2026-11-26 10:00:00+00', 'OFFLINE', NOW(), NOW())
       ON CONFLICT (training_id, session_number) DO UPDATE SET
         starts_at = EXCLUDED.starts_at,
         ends_at = EXCLUDED.ends_at,
         class_location = 'OFFLINE',
         updated_at = NOW()
       RETURNING id`,
      [CANDIDATE_2_TRAINING_ID]
    );
    const cand2SessionId = sess2Res.rows[0].id;

    // Room booking for Candidate 2 -> TR-02 (Capacity 15)
    await db.query(
      `DELETE FROM booking_room WHERE session_id = $1`,
      [cand2SessionId]
    );
    await db.query(
      `INSERT INTO booking_room (id, session_id, room_id, booking_name, detail_booking, start_time, end_time, created_at, updated_at)
       VALUES 
         (gen_random_uuid(), $1, $2, 'Power BI Bootcamp', 'Class E015', '09:00:00', '17:00:00', NOW(), NOW())`,
      [cand2SessionId, ROOM_TR02_ID]
    );

    // Trainer assignment for Candidate 2 -> Sarah Jenkins
    await db.query(
      `DELETE FROM training_trainer_assignment WHERE training_id = $1`,
      [CANDIDATE_2_TRAINING_ID]
    );
    await db.query(
      `INSERT INTO training_trainer_assignment (id, training_id, trainer_profile_id, assignment_type, assigned_at, created_at, updated_at)
       VALUES (gen_random_uuid(), $1, $2, 'PRIMARY', NOW(), NOW(), NOW())`,
      [CANDIDATE_2_TRAINING_ID, TRAINER_SARAH_ID]
    );

    console.log("Candidate 2 (E015) verified: 14 students, Room TR-02 (Cap 15), Trainer Sarah Jenkins -> OVER CAPACITY (only 1 seat remaining).");

    // Clean up any previous test RF
    await db.query(`DELETE FROM participant WHERE training_id IN ($1, $2) AND full_name LIKE '%(Test Student)%'`, [CANDIDATE_1_TRAINING_ID, CANDIDATE_2_TRAINING_ID]);
    await db.query(`DELETE FROM request_form_session WHERE request_form_course_id = $1`, [TEST_REG_COURSE_ID]);
    await db.query(`DELETE FROM request_form_course WHERE id = $1`, [TEST_REG_COURSE_ID]);
    await db.query(`DELETE FROM request_form WHERE id = $1`, [TEST_REG_FORM_ID]);

    // Next sequence for RF
    const rfSeqRes = await db.query(
      `INSERT INTO request_form_number_sequence (number_year, last_number)
       VALUES ($1, 99)
       ON CONFLICT (number_year) DO UPDATE
       SET last_number = GREATEST(request_form_number_sequence.last_number + 1, 99)
       RETURNING last_number`,
      [ONGOING_YEAR]
    );
    const rfNum = `RF-${ONGOING_YEAR}-${String(rfSeqRes.rows[0].last_number).padStart(4, "0")}`;

    // Create the WAITING Registration Form with 3 students
    const specialInstruction = [
      "Student Name 1: Kevin Sanjaya",
      "Student 1 (Primary): kevin.sanjaya@badminton.id",
      "Student Name 2: Marcus Gideon",
      "Student 2: marcus.gideon@badminton.id",
      "Student Name 3: Hendra Setiawan",
      "Student 3: hendra.setiawan@djarum.com",
      "Training Hours: 09:00 - 17:00",
      "Registration Batch: Public Class Q4 Registration",
    ].join("\n");

    await db.query(
      `INSERT INTO request_form (
         id, request_form_number, form_type, status, training_title,
         training_type, number_student, language, room_rental,
         account_id, field_pic_name, field_pic_number,
         request_date, created_by_subject, created_at, updated_at
       ) VALUES (
         $1, $2, 'REGISTRATION', 'WAITING', 'Public Class: Power BI Fundamental Registration',
         'PUBLIC', 3, 'Indonesia', false,
         $3, 'Kevin Sanjaya', '081299988877',
         '2026-11-25', '10dbd824-5fee-4c0f-b940-3939f9e4e8bd', NOW(), NOW()
       )`,
      [TEST_REG_FORM_ID, rfNum, ACCOUNT_ID]
    );

    await db.query(
      `INSERT INTO request_form_course (
         id, request_form_id, course_id, delivery_type, service_type,
         amount_student, allocated_student, language, room_rental,
         location_type, location_name, special_instruction, created_at, updated_at
       ) VALUES (
         $1, $2, $3, 'PUBLIC', 'STANDARD',
         3, 0, 'Indonesia', false,
         'INTERNAL', 'ExecuTrain Training Center', $4, NOW(), NOW()
       )`,
      [TEST_REG_COURSE_ID, TEST_REG_FORM_ID, COURSE_ID, specialInstruction]
    );

    await db.query(
      `INSERT INTO request_form_session (id, request_form_course_id, requested_date, start_time, end_time, created_at, updated_at)
       VALUES 
         (gen_random_uuid(), $1, '2026-11-26', '09:00:00', '17:00:00', NOW(), NOW()),
         (gen_random_uuid(), $1, '2026-11-27', '09:00:00', '17:00:00', NOW(), NOW())`,
      [TEST_REG_COURSE_ID]
    );

    await db.query("COMMIT");

    console.log("\n========================================================");
    console.log("TEST DUMMY DATA SEEDED SUCCESSFULLY!");
    console.log(`Registration Form ID:     ${TEST_REG_FORM_ID}`);
    console.log(`Registration Form Number: ${rfNum}`);
    console.log(`Status:                   WAITING`);
    console.log(`Course:                   Power BI Fundamental (3 Students)`);
    console.log(`Students:                 Kevin Sanjaya, Marcus Gideon, Hendra Setiawan`);
    console.log(`\nExisting Public Classes for this Course:`);
    console.log(`1. E012: 5 students, Room TR-01 (Cap 20) -> CAN FIT (5 + 3 = 8 <= 20)`);
    console.log(`2. E015: 14 students, Room TR-02 (Cap 15) -> CANNOT FIT (14 + 3 = 17 > 15)`);
    console.log("========================================================");
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    await db.end();
  }
}

main().catch((err) => {
  console.error("Failed to seed test data:", err);
  process.exit(1);
});
