"use strict";

const { Client } = require("pg");
const crypto = require("crypto");

async function main() {
  console.log("=== Seeding Public Online Training & Waiting Form ===");

  const client = new Client({
    connectionString: "postgresql://mis_internal:LocalInternalDb_2026!@localhost:1433/internal_db",
  });
  await client.connect();

  try {
    await client.query("BEGIN");

    const YEAR = 2026;
    const COURSE_ID = "c1260000-0000-4000-8000-000000000002"; // Power BI Fundamental
    const TRAINER_SARAH = "20000000-0000-4000-8000-000000000001"; // Sarah Jenkins

    // Accounts
    const telkomRes = await client.query("SELECT id FROM account WHERE name ILIKE '%Telkom%' LIMIT 1");
    const bcaRes = await client.query("SELECT id FROM account WHERE name ILIKE '%BCA%' OR name ILIKE '%Mandiri%' LIMIT 1");
    const accountTelkomId = telkomRes.rows[0]?.id || "10000000-0000-4000-8000-000000000006";
    const accountBcaId = bcaRes.rows[0]?.id || "b1a2c3d4-0001-4000-8000-000000000001";

    // Book
    const bookRes = await client.query("SELECT id FROM book WHERE course_id = $1 LIMIT 1", [COURSE_ID]);
    const bookId = bookRes.rows[0]?.id || null;

    // IDs for Existing Public Online Class (E017)
    const E017_TRAINING_ID = "f1a2c3d4-0030-4000-8000-000000000017";
    const E017_CLASS_CODE = "E017";
    const RF104_ID = "f1a2c3d4-0040-4000-8000-000000000104";
    const RF104_COURSE_ID = "f1a2c3d4-0050-4000-8000-000000000104";
    const SESS1_ID = "f1a2c3d4-0060-4000-8000-000000000104";
    const SESS2_ID = "f1a2c3d4-0060-4000-8000-000000000105";

    // Sequence update
    await client.query(
      `INSERT INTO training_class_code_sequence (number_year, last_number)
       VALUES ($1, 17)
       ON CONFLICT (number_year) DO UPDATE
       SET last_number = GREATEST(training_class_code_sequence.last_number, 17)`,
      [YEAR]
    );

    // 1. Insert Request Form for E017 (RF-2026-0104, APPROVED)
    await client.query(
      `INSERT INTO request_form (
         id, request_form_number, form_type, status, training_title,
         training_type, number_student, language, room_rental,
         account_id, field_pic_name, field_pic_number,
         approved_at, request_date, created_by_subject, created_at, updated_at
       ) VALUES (
         $1, 'RF-2026-0104', 'REGISTRATION', 'APPROVED', 'Online Public Workshop: Power BI Fundamental & Dashboards',
         'ONLINE', 5, 'Indonesia', false,
         $2, 'Dimas Prasetyo', '081233445566',
         NOW(), '2026-12-08', '10dbd824-5fee-4c0f-b940-3939f9e4e8bd', NOW(), NOW()
       )
       ON CONFLICT (id) DO UPDATE SET
         status = 'APPROVED',
         form_type = 'REGISTRATION',
         training_type = 'ONLINE',
         updated_at = NOW()`,
      [RF104_ID, accountTelkomId]
    );

    await client.query(
      `INSERT INTO request_form_course (
         id, request_form_id, course_id, delivery_type, service_type,
         amount_student, allocated_student, language, room_rental,
         location_type, special_instruction, created_at, updated_at
       ) VALUES (
         $1, $2, $3, 'ONLINE_PUBLIC', 'STANDARD',
         5, 5, 'Indonesia', false,
         'ONLINE',
         'Training Hours: 09:00 - 17:00\nStudent Name 1: Doni Kurniawan\nStudent 1 (Primary): doni.kurniawan@telkom.co.id\nStudent Name 2: Eka Putri\nStudent 2: eka.putri@telkom.co.id\nStudent Name 3: Fajar Hidayat\nStudent 3: fajar.hidayat@telkom.co.id\nStudent Name 4: Gita Permata\nStudent 4: gita.permata@telkom.co.id\nStudent Name 5: Hari Pratama\nStudent 5: hari.pratama@telkom.co.id',
         NOW(), NOW()
       )
       ON CONFLICT (id) DO UPDATE SET
         delivery_type = 'ONLINE_PUBLIC',
         amount_student = 5,
         allocated_student = 5,
         updated_at = NOW()`,
      [RF104_COURSE_ID, RF104_ID, COURSE_ID]
    );

    // 2. Insert Training E017 (ONLINE_PUBLIC, SCHEDULED)
    await client.query(
      `INSERT INTO training (
         id, account_id, name, course_id, request_form_id, class_code_year,
         class_code, expected_students, training_type, status, base_fee,
         book_id, trainer_tests_enabled, created_at, updated_at
       ) VALUES (
         $1, $2, 'Online Public Workshop: Power BI Fundamental & Dashboards', $3, $4, $5,
         $6, 5, 'ONLINE_PUBLIC', 'SCHEDULED', 12500000.00,
         $7, false, NOW(), NOW()
       )
       ON CONFLICT (id) DO UPDATE SET
         training_type = 'ONLINE_PUBLIC',
         status = 'SCHEDULED',
         expected_students = 5,
         updated_at = NOW()`,
      [E017_TRAINING_ID, accountTelkomId, COURSE_ID, RF104_ID, YEAR, E017_CLASS_CODE, bookId]
    );

    // 3. Sessions for E017 (Online, Zoom URL, No physical room)
    await client.query(`DELETE FROM training_session WHERE id IN ('${SESS1_ID}', '${SESS2_ID}')`).catch(() => {});
    await client.query(
      `INSERT INTO training_session (id, training_id, session_number, starts_at, ends_at, class_location, zoom_url, created_at, updated_at)
       VALUES
         ($1, $3, 1, '2026-12-08 09:00:00+07', '2026-12-08 17:00:00+07', 'ONLINE', 'https://zoom.us/j/online-e017', NOW(), NOW()),
         ($2, $3, 2, '2026-12-09 09:00:00+07', '2026-12-09 17:00:00+07', 'ONLINE', 'https://zoom.us/j/online-e017', NOW(), NOW())`,
      [SESS1_ID, SESS2_ID, E017_TRAINING_ID]
    );

    // 4. Trainer Assignment for E017 (Sarah Jenkins)
    await client.query(`DELETE FROM training_trainer_assignment WHERE training_id = $1`, [E017_TRAINING_ID]).catch(() => {});
    await client.query(
      `INSERT INTO training_trainer_assignment (id, training_id, trainer_profile_id, assignment_type, created_at, updated_at)
       VALUES (gen_random_uuid(), $1, $2, 'PRIMARY', NOW(), NOW())`,
      [E017_TRAINING_ID, TRAINER_SARAH]
    );

    // 5. Participants for E017
    const telkomStudents = [
      "Doni Kurniawan",
      "Eka Putri",
      "Fajar Hidayat",
      "Gita Permata",
      "Hari Pratama",
    ];
    for (const name of telkomStudents) {
      const existing = await client.query("SELECT id FROM participant WHERE training_id = $1 AND full_name = $2", [E017_TRAINING_ID, name]);
      if (existing.rows.length === 0) {
        await client.query(
          `INSERT INTO participant (id, training_id, full_name, registered_at, created_at, updated_at)
           VALUES (gen_random_uuid(), $1, $2, NOW(), NOW(), NOW())`,
          [E017_TRAINING_ID, name]
        );
      }
    }

    // -------------------------------------------------------------
    // 6. Create Public Online Registration Form WAITING for Approval
    // -------------------------------------------------------------
    const RF105_ID = "f1a2c3d4-0040-4000-8000-000000000105";
    const RF105_COURSE_ID = "f1a2c3d4-0050-4000-8000-000000000105";

    await client.query(
      `INSERT INTO request_form_number_sequence (number_year, last_number)
       VALUES ($1, 105)
       ON CONFLICT (number_year) DO UPDATE
       SET last_number = GREATEST(request_form_number_sequence.last_number, 105)`,
      [YEAR]
    );

    await client.query(
      `INSERT INTO request_form (
         id, request_form_number, form_type, status, training_title,
         training_type, number_student, language, room_rental,
         account_id, field_pic_name, field_pic_number,
         request_date, created_by_subject, created_at, updated_at
       ) VALUES (
         $1, 'RF-2026-0105', 'REGISTRATION', 'WAITING', 'Public Online - Power BI Fundamental & Data Modeling',
         'ONLINE', 4, 'Indonesia', false,
         $2, 'Maya Anggraini', '081299887766',
         '2026-12-08', '10dbd824-5fee-4c0f-b940-3939f9e4e8bd', NOW(), NOW()
       )
       ON CONFLICT (id) DO UPDATE SET
         status = 'WAITING',
         form_type = 'REGISTRATION',
         training_type = 'ONLINE',
         number_student = 4,
         training_title = 'Public Online - Power BI Fundamental & Data Modeling',
         updated_at = NOW()`,
      [RF105_ID, accountBcaId]
    );

    await client.query(
      `INSERT INTO request_form_course (
         id, request_form_id, course_id, delivery_type, service_type,
         amount_student, allocated_student, language, room_rental,
         location_type, special_instruction, created_at, updated_at
       ) VALUES (
         $1, $2, $3, 'ONLINE_PUBLIC', 'STANDARD',
         4, 0, 'Indonesia', false,
         'ONLINE',
         'Training Hours: 09:00 - 17:00\nStudent Name 1: Maya Anggraini\nStudent 1 (Primary): maya.anggraini@tokopedia.com\nStudent Name 2: Rizky Ramadhan\nStudent 2: rizky.ramadhan@tokopedia.com\nStudent Name 3: Nadia Safira\nStudent 3: nadia.safira@tokopedia.com\nStudent Name 4: Dimas Setiawan\nStudent 4: dimas.setiawan@tokopedia.com',
         NOW(), NOW()
       )
       ON CONFLICT (id) DO UPDATE SET
         delivery_type = 'ONLINE_PUBLIC',
         amount_student = 4,
         allocated_student = 0,
         special_instruction = 'Training Hours: 09:00 - 17:00\nStudent Name 1: Maya Anggraini\nStudent 1 (Primary): maya.anggraini@tokopedia.com\nStudent Name 2: Rizky Ramadhan\nStudent 2: rizky.ramadhan@tokopedia.com\nStudent Name 3: Nadia Safira\nStudent 3: nadia.safira@tokopedia.com\nStudent Name 4: Dimas Setiawan\nStudent 4: dimas.setiawan@tokopedia.com',
         updated_at = NOW()`,
      [RF105_COURSE_ID, RF105_ID, COURSE_ID]
    );

    await client.query(`DELETE FROM request_form_session WHERE request_form_course_id = $1`, [RF105_COURSE_ID]);
    await client.query(
      `INSERT INTO request_form_session (id, request_form_course_id, requested_date, start_time, end_time, created_at, updated_at)
       VALUES
         (gen_random_uuid(), $1, '2026-12-08', '09:00:00', '17:00:00', NOW(), NOW()),
         (gen_random_uuid(), $1, '2026-12-09', '09:00:00', '17:00:00', NOW(), NOW())`,
      [RF105_COURSE_ID]
    );

    await client.query("COMMIT");
    console.log("\n Public online class & waiting form seeded successfully!");
    console.log("1. Existing Online Class:");
    console.log("   - Code: E017 (ONLINE_PUBLIC, SCHEDULED)");
    console.log("   - Dates: 08 - 09 Dec 2026 (09:00 - 17:00)");
    console.log("   - Trainer: Sarah Jenkins");
    console.log("   - Current Students: 5");
    console.log("2. Waiting Registration Form to Approve:");
    console.log("   - Number: RF-2026-0105 (ONLINE_PUBLIC, WAITING)");
    console.log("   - Dates: 08 - 09 Dec 2026 (09:00 - 17:00)");
    console.log("   - New Students: 4");
    console.log("   - Can be approved as 'New Training' OR merged into existing class 'E017'!");
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Seeding failed:", err);
  } finally {
    await client.end();
  }
}

main();
