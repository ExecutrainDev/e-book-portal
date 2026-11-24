"use strict";

const { Client } = require("pg");

const ONGOING_YEAR = 2026;
const ACCOUNT_ID = "10000000-0000-4000-8000-000000000005"; // PT Hexindo Adiperkasa
const COURSE_ID = "c1260000-0000-4000-8000-000000000002";  // Power BI Fundamental
const TRAINER_ID = "20000000-0000-4000-8000-000000000002"; // Grady Archie
const ROOM_ID = "10000000-0000-4000-8000-000000000023";    // TR-01 (Demo Room)

const REG_FORM_ID = "f1a2c3d4-0040-4000-8000-000000000018";
const REG_FORM_COURSE_ID = "f1a2c3d4-0050-4000-8000-000000000018";
const TRAINING_ID = "f1a2c3d4-0030-4000-8000-000000000018";
const CLASS_CODE = "E018";

const SESSION_1_ID = "f1a2c3d4-0060-4000-8000-000000000018";
const SESSION_2_ID = "f1a2c3d4-0060-4000-8000-000000000019";

const BOOK_V1_ID = "5247cf00-9fc3-4b4d-89f5-26425aed6b0e";
const BOOK_V2_ID = "5247cf00-9fc3-4b4d-89f5-26425aed6b0f";

async function main() {
  console.log("=== Creating Dummy Training Running Today (2026-11-24) ===");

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

    // 0. Ensure secondary book option exists for testing book change
    await db.query(
      `INSERT INTO book (id, course_id, file_url, cloudinary_public_id, created_at, updated_at)
       VALUES (
         $1, $2,
         'https://res.cloudinary.com/moswslil/image/authenticated/s--7xFSUDcb--/v1794215349/course-syllabi/course-c1260000-0000-4000-8000-000000000002-v2.pdf',
         'course-syllabi/course-c1260000-0000-4000-8000-000000000002-v2',
         NOW(), NOW()
       )
       ON CONFLICT (id) DO UPDATE SET
         file_url = EXCLUDED.file_url,
         updated_at = NOW()`,
      [BOOK_V2_ID, COURSE_ID]
    );
    console.log("Secondary book record verified.");

    // 1. Sequence update
    await db.query(
      `INSERT INTO request_form_number_sequence (number_year, last_number)
       VALUES ($1, 18)
       ON CONFLICT (number_year) DO UPDATE
       SET last_number = GREATEST(request_form_number_sequence.last_number, 18)`,
      [ONGOING_YEAR]
    );
    const rfNum = `RF-${ONGOING_YEAR}-0018`;

    await db.query(
      `INSERT INTO training_class_code_sequence (number_year, last_number)
       VALUES ($1, 18)
       ON CONFLICT (number_year) DO UPDATE
       SET last_number = GREATEST(training_class_code_sequence.last_number, 18)`,
      [ONGOING_YEAR]
    );

    // 2. Insert Request Form (APPROVED)
    await db.query(
      `INSERT INTO request_form (
         id, request_form_number, form_type, status, training_title,
         training_type, number_student, language, room_rental,
         account_id, field_pic_name, field_pic_number, approved_at,
         request_date, created_by_subject, created_at, updated_at
       ) VALUES (
         $1, $2, 'REGISTRATION', 'APPROVED', 'Public - Power BI Analytics & Reporting Intensive (Running Today)',
         'PUBLIC', 10, 'Indonesia', false,
         $3, 'Budi Santoso', '081234567890', NOW(),
         '2026-11-24', '10dbd824-5fee-4c0f-b940-3939f9e4e8bd', NOW(), NOW()
       )
       ON CONFLICT (id) DO UPDATE SET
         request_form_number = $2,
         form_type = 'REGISTRATION',
         status = 'APPROVED',
         training_title = 'Public - Power BI Analytics & Reporting Intensive (Running Today)',
         training_type = 'PUBLIC',
         number_student = 10,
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
         10, 10, 'Indonesia', false,
         'INTERNAL', 'ExecuTrain Jakarta Training Center - TR-01', 'Public running batch today.', NOW(), NOW()
       )
       ON CONFLICT (id) DO UPDATE SET
         delivery_type = 'PUBLIC',
         amount_student = 10,
         allocated_student = 10,
         updated_at = NOW()`,
      [REG_FORM_COURSE_ID, REG_FORM_ID, COURSE_ID]
    );

    // 4. Insert RequestFormSessions
    await db.query(
      `DELETE FROM request_form_session WHERE request_form_course_id = $1`,
      [REG_FORM_COURSE_ID]
    );
    await db.query(
      `INSERT INTO request_form_session (id, request_form_course_id, requested_date, start_time, end_time, created_at, updated_at)
       VALUES 
         (gen_random_uuid(), $1, '2026-11-24', '08:30:00', '17:00:00', NOW(), NOW()),
         (gen_random_uuid(), $1, '2026-11-25', '08:30:00', '17:00:00', NOW(), NOW())`,
      [REG_FORM_COURSE_ID]
    );

    // 5. Insert Training (PUBLIC, ONGOING)
    await db.query(
      `INSERT INTO training (
         id, account_id, name, course_id, request_form_id, class_code_year,
         class_code, expected_students, training_type, status, base_fee,
         book_id, trainer_tests_enabled, created_at, updated_at
       ) VALUES (
         $1, $2, 'Public - Power BI Analytics & Reporting Intensive (Running)', $3, $4, $5,
         $6, 10, 'PUBLIC', 'ONGOING', 15000000.00,
         $7, false, NOW(), NOW()
       )
       ON CONFLICT (id) DO UPDATE SET
         name = 'Public - Power BI Analytics & Reporting Intensive (Running)',
         class_code = $6,
         training_type = 'PUBLIC',
         status = 'ONGOING',
         book_id = $7,
         expected_students = 10,
         updated_at = NOW()`,
      [TRAINING_ID, ACCOUNT_ID, COURSE_ID, REG_FORM_ID, ONGOING_YEAR, CLASS_CODE, BOOK_V1_ID]
    );
    console.log("Training record created (PUBLIC, ONGOING).");

    // 6. Insert Sessions (Session 1 TODAY: 2026-11-24, Session 2 TOMORROW: 2026-11-25)
    // 08:30 WIB = 01:30 UTC, 17:00 WIB = 10:00 UTC
    await db.query(
      `DELETE FROM booking_room WHERE session_id IN (SELECT id FROM training_session WHERE training_id = $1)`,
      [TRAINING_ID]
    );
    await db.query(
      `DELETE FROM attendance WHERE session_id IN (SELECT id FROM training_session WHERE training_id = $1)`,
      [TRAINING_ID]
    );
    await db.query(
      `DELETE FROM training_session WHERE training_id = $1`,
      [TRAINING_ID]
    );

    await db.query(
      `INSERT INTO training_session (
         id, training_id, session_number, starts_at, ends_at, class_location, created_at, updated_at
       ) VALUES 
         ($1, $2, 1, '2026-11-24 01:30:00+00', '2026-11-24 10:00:00+00', 'OFFLINE', NOW(), NOW()),
         ($3, $2, 2, '2026-11-25 01:30:00+00', '2026-11-25 10:00:00+00', 'OFFLINE', NOW(), NOW())`,
      [SESSION_1_ID, TRAINING_ID, SESSION_2_ID]
    );

    // 7. Room Booking (TR-01 / Demo Room)
    await db.query(
      `INSERT INTO booking_room (
         id, session_id, room_id, booking_name, detail_booking, start_time, end_time, created_at, updated_at
       ) VALUES 
         (gen_random_uuid(), $1, $3, 'Public - Power BI Analytics', $4, '08:30:00', '17:00:00', NOW(), NOW()),
         (gen_random_uuid(), $2, $3, 'Public - Power BI Analytics', $4, '08:30:00', '17:00:00', NOW(), NOW())`,
      [SESSION_1_ID, SESSION_2_ID, ROOM_ID, `Registration Form ${rfNum}`]
    );

    // 8. Trainer Assignment (Grady Archie)
    await db.query(
      `DELETE FROM training_trainer_assignment WHERE training_id = $1`,
      [TRAINING_ID]
    );
    await db.query(
      `INSERT INTO training_trainer_assignment (
         id, training_id, trainer_profile_id, assignment_type, assigned_at, created_at, updated_at
       ) VALUES (
         gen_random_uuid(), $1, $2, 'PRIMARY', NOW(), NOW(), NOW()
       )`,
      [TRAINING_ID, TRAINER_ID]
    );

    // 9. Enroll Participants
    await db.query(`DELETE FROM participant WHERE training_id = $1`, [TRAINING_ID]);

    const participants = [
      {
        fullName: "Putra Pratama",
        studentId: "fe4be732-4cd2-451e-87d1-86112437eb88",
        studentSub: "9eeec929-87d4-418a-a75f-1944ae8a3d6c",
        hasAttendance: true,
      },
      {
        fullName: "Kartika Putri",
        studentId: "305af993-ce44-4c56-bccf-ae0471a84c3e",
        studentSub: "fe6f69c3-65c0-4e9c-9492-9c2c8992139f",
        hasAttendance: false,
      },
      {
        fullName: "Lukman Hakim",
        studentId: "5b394a17-6efa-429b-aa0d-dd760f5a989a",
        studentSub: "737cf226-63d0-4c1a-a1a5-c33316b74e6d",
        hasAttendance: false,
      },
    ];

    for (const p of participants) {
      const pRes = await db.query(
        `INSERT INTO participant (id, training_id, student_id, student_subject, full_name, registered_at, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, NOW(), NOW(), NOW())
         RETURNING id`,
        [TRAINING_ID, p.studentId, p.studentSub, p.fullName]
      );
      const participantId = pRes.rows[0].id;

      if (p.hasAttendance) {
        await db.query(
          `INSERT INTO attendance (id, participant_id, session_id, status, checkin_time, created_at, updated_at)
           VALUES (gen_random_uuid(), $1, $2, 'PRESENT', NOW(), NOW(), NOW())`,
          [participantId, SESSION_1_ID]
        );
        console.log(`Enrolled ${p.fullName} (with Session 1 Attendance marked PRESENT).`);
      } else {
        console.log(`Enrolled ${p.fullName}.`);
      }
    }

    await db.query("COMMIT");
    console.log("\n========================================================");
    console.log("RUNNING TODAY DUMMY TRAINING SUCCESSFULLY CREATED!");
    console.log(`Class Code:       ${CLASS_CODE}`);
    console.log(`Training Title:   Public - Power BI Analytics & Reporting Intensive (Running)`);
    console.log(`Type:             PUBLIC`);
    console.log(`Status:           ONGOING (Running Today: Nov 24, 2026)`);
    console.log(`Registration Form:${rfNum} (APPROVED)`);
    console.log(`Trainer:          Grady Archie`);
    console.log(`Room:             TR-01 (Demo Room)`);
    console.log(`Assigned Book:    Version 1 (${BOOK_V1_ID})`);
    console.log(`Available Books:  Version 1 & Version 2 (${BOOK_V2_ID})`);
    console.log(`Sessions:         Nov 24, 2026 & Nov 25, 2026 (08:30 - 17:00 WIB)`);
    console.log(`Participants:     Putra Pratama (attended), Kartika Putri, Lukman Hakim`);
    console.log("========================================================");
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    await db.end();
  }
}

main().catch((err) => {
  console.error("Failed to seed running training:", err);
  process.exit(1);
});
