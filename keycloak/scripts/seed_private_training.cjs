"use strict";

const { Client } = require("pg");
const crypto = require("crypto");

async function main() {
  console.log("=== Seeding Dummy Private Training (E016) ===");

  const client = new Client({
    connectionString: "postgresql://mis_internal:LocalInternalDb_2026!@localhost:1433/internal_db",
  });
  await client.connect();

  try {
    await client.query("BEGIN");

    // 1. Pick an Account (Prefer BCA or Mandiri)
    let accRes = await client.query("SELECT id, name, industry_id FROM account WHERE name ILIKE '%BCA%' OR name ILIKE '%Bank%' LIMIT 1");
    if (accRes.rows.length === 0) {
      accRes = await client.query("SELECT id, name, industry_id FROM account LIMIT 1");
    }
    const account = accRes.rows[0];
    console.log("Using Account:", account.name, `(${account.id})`);

    // Ensure account has an industry
    if (!account.industry_id) {
      const indRes = await client.query("SELECT id FROM industry LIMIT 1");
      if (indRes.rows.length > 0) {
        await client.query("UPDATE account SET industry_id = $1 WHERE id = $2", [indRes.rows[0].id, account.id]);
        console.log("Attached industry to account.");
      }
    }

    // 2. Pick a Course
    const courseRes = await client.query("SELECT id, name FROM course WHERE status = 'ACTIVE' ORDER BY name ASC LIMIT 1");
    const course = courseRes.rows[0];
    console.log("Using Course:", course.name, `(${course.id})`);

    // 3. Pick a Room (e.g. TR-03 or any available room)
    let roomRes = await client.query("SELECT id, name, capacity FROM room WHERE status = 'ACTIVE' AND name = 'TR-03' LIMIT 1");
    if (roomRes.rows.length === 0) {
      roomRes = await client.query("SELECT id, name, capacity FROM room WHERE status = 'ACTIVE' LIMIT 1");
    }
    const room = roomRes.rows[0];
    console.log("Using Room:", room.name, `(Cap: ${room.capacity})`);

    // 4. Pick a Trainer
    const trainerRes = await client.query("SELECT id, name FROM trainer_profile WHERE status = 'ACTIVE' ORDER BY name ASC LIMIT 1");
    const trainer = trainerRes.rows[0];
    console.log("Using Trainer:", trainer.name, `(${trainer.id})`);

    // 5. Pick or Create a Book
    let bookId = null;
    const bookRes = await client.query("SELECT id FROM book WHERE course_id = $1 LIMIT 1", [course.id]);
    if (bookRes.rows.length > 0) {
      bookId = bookRes.rows[0].id;
    } else {
      bookId = crypto.randomUUID();
      await client.query(
        `INSERT INTO book (id, course_id, file_url, cloudinary_public_id, created_at, updated_at)
         VALUES ($1, $2, 'https://example.com/materials/private-course.pdf', 'materials/private-course', NOW(), NOW())`,
        [bookId, course.id]
      );
    }

    // 6. Ensure PIC Profile
    const picId = "a1c00000-0000-4000-8000-000000000001";
    await client.query(
      `INSERT INTO pic_profile (id, keycloak_subject, name, email, position, status, created_at, updated_at)
       VALUES ($1, 'kc-sub-bambang-haryanto', 'Bambang Haryanto', 'bambang.haryanto@bca.co.id', 'L&D Vice President', 'ACTIVE', NOW(), NOW())
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         email = EXCLUDED.email,
         position = EXCLUDED.position,
         status = 'ACTIVE'`,
      [picId]
    );

    // Check if pic_account_assignment exists and link
    try {
      await client.query(
        `INSERT INTO pic_account_assignment (id, pic_profile_id, account_id, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, NOW(), NOW())
         ON CONFLICT DO NOTHING`,
        [picId, account.id]
      );
    } catch (_) {}

    // 7. Fixed IDs for Private Training & Request Form
    const YEAR = 2026;
    const REQ_FORM_ID = "f1a2c3d4-0040-4000-8000-000000000016";
    const REQ_FORM_COURSE_ID = "f1a2c3d4-0050-4000-8000-000000000016";
    const TRAINING_ID = "f1a2c3d4-0030-4000-8000-000000000016";
    const CLASS_CODE = "E016";
    const SESSION_1_ID = "f1a2c3d4-0060-4000-8000-000000000016";
    const SESSION_2_ID = "f1a2c3d4-0060-4000-8000-000000000017";

    // Sequence updates
    await client.query(
      `INSERT INTO request_form_number_sequence (number_year, last_number)
       VALUES ($1, 26)
       ON CONFLICT (number_year) DO UPDATE
       SET last_number = GREATEST(request_form_number_sequence.last_number, 26)`,
      [YEAR]
    );
    await client.query(
      `INSERT INTO training_class_code_sequence (number_year, last_number)
       VALUES ($1, 16)
       ON CONFLICT (number_year) DO UPDATE
       SET last_number = GREATEST(training_class_code_sequence.last_number, 16)`,
      [YEAR]
    );

    const rfNumber = `REQ-${YEAR}-0026`;

    // 8. Insert Request Form (type = 'REQUEST', status = 'APPROVED')
    await client.query(
      `INSERT INTO request_form (
         id, request_form_number, form_type, status, training_title,
         training_type, number_student, language, room_rental,
         account_id, pic_profile_id, field_pic_name, field_pic_number,
         approved_at, request_date, created_by_subject, created_at, updated_at
       ) VALUES (
         $1, $2, 'REQUEST', 'APPROVED', $3,
         'PRIVATE', 8, 'Indonesia', true,
         $4, $5, 'Bambang Haryanto', '081298765432',
         NOW(), '2026-12-01', '10dbd824-5fee-4c0f-b940-3939f9e4e8bd', NOW(), NOW()
       )
       ON CONFLICT (id) DO UPDATE SET
         request_form_number = $2,
         form_type = 'REQUEST',
         status = 'APPROVED',
         training_title = $3,
         training_type = 'PRIVATE',
         number_student = 8,
         account_id = $4,
         pic_profile_id = $5,
         approved_at = NOW(),
         updated_at = NOW()`,
      [REQ_FORM_ID, rfNumber, `Private Class: ${course.name}`, account.id, picId]
    );

    // 9. Insert Request Form Course
    await client.query(
      `INSERT INTO request_form_course (
         id, request_form_id, course_id, delivery_type, service_type,
         amount_student, allocated_student, language, room_rental, room_pc,
         location_type, location_name, special_instruction, created_at, updated_at
       ) VALUES (
         $1, $2, $3, 'PRIVATE', 'STANDARD',
         8, 8, 'Indonesia', true, 'WITH',
         'INTERNAL', 'ExecuTrain Center - TR-03',
         'Training Hours: 09:00 - 17:00\nSpecial Request: Provide hardcopy manuals, certificates, and catering lunch.',
         NOW(), NOW()
       )
       ON CONFLICT (id) DO UPDATE SET
         delivery_type = 'PRIVATE',
         amount_student = 8,
         allocated_student = 8,
         special_instruction = 'Training Hours: 09:00 - 17:00\nSpecial Request: Provide hardcopy manuals, certificates, and catering lunch.',
         updated_at = NOW()`,
      [REQ_FORM_COURSE_ID, REQ_FORM_ID, course.id]
    );

    // 10. Insert Request Form Sessions
    await client.query(`DELETE FROM request_form_session WHERE request_form_course_id = $1`, [REQ_FORM_COURSE_ID]);
    await client.query(
      `INSERT INTO request_form_session (id, request_form_course_id, requested_date, start_time, end_time, created_at, updated_at)
       VALUES 
         (gen_random_uuid(), $1, '2026-12-01', '09:00:00', '17:00:00', NOW(), NOW()),
         (gen_random_uuid(), $1, '2026-12-02', '09:00:00', '17:00:00', NOW(), NOW())`,
      [REQ_FORM_COURSE_ID]
    );

    // 11. Insert Training (type = 'PRIVATE', status = 'SCHEDULED')
    await client.query(
      `INSERT INTO training (
         id, account_id, name, course_id, request_form_id, class_code_year,
         class_code, expected_students, training_type, status, base_fee,
         book_id, pic_profile_id, trainer_tests_enabled, created_at, updated_at
       ) VALUES (
         $1, $2, $3, $4, $5, $6,
         $7, 8, 'PRIVATE', 'SCHEDULED', 18000000.00,
         $8, $9, false, NOW(), NOW()
       )
       ON CONFLICT (id) DO UPDATE SET
         account_id = $2,
         name = $3,
         course_id = $4,
         request_form_id = $5,
         expected_students = 8,
         training_type = 'PRIVATE',
         status = 'SCHEDULED',
         base_fee = 18000000.00,
         book_id = $8,
         pic_profile_id = $9,
         updated_at = NOW()`,
      [TRAINING_ID, account.id, `Private Class: ${course.name}`, course.id, REQ_FORM_ID, YEAR, CLASS_CODE, bookId, picId]
    );

    // 12. Insert Training Sessions (2 days)
    await client.query(`DELETE FROM attendance WHERE session_id IN ('${SESSION_1_ID}', '${SESSION_2_ID}')`).catch(() => {});
    await client.query(`DELETE FROM booking_room WHERE session_id IN ('${SESSION_1_ID}', '${SESSION_2_ID}')`).catch(() => {});
    await client.query(`DELETE FROM session_trainer_assignment WHERE session_id IN ('${SESSION_1_ID}', '${SESSION_2_ID}')`).catch(() => {});
    await client.query(`DELETE FROM training_session WHERE id IN ('${SESSION_1_ID}', '${SESSION_2_ID}')`).catch(() => {});

    await client.query(
      `INSERT INTO training_session (id, training_id, session_number, starts_at, ends_at, class_location, created_at, updated_at)
       VALUES
         ($1, $3, 1, '2026-12-01 09:00:00+07', '2026-12-01 17:00:00+07', 'OFFLINE', NOW(), NOW()),
         ($2, $3, 2, '2026-12-02 09:00:00+07', '2026-12-02 17:00:00+07', 'OFFLINE', NOW(), NOW())`,
      [SESSION_1_ID, SESSION_2_ID, TRAINING_ID]
    );

    // 13. Room Booking
    await client.query(
      `INSERT INTO booking_room (id, session_id, room_id, start_time, end_time, booking_name, created_at, updated_at)
       VALUES 
         (gen_random_uuid(), $1, $3, '09:00:00', '17:00:00', 'Private Class Session 1', NOW(), NOW()),
         (gen_random_uuid(), $2, $3, '09:00:00', '17:00:00', 'Private Class Session 2', NOW(), NOW())`,
      [SESSION_1_ID, SESSION_2_ID, room.id]
    );

    // 14. Trainer Assignment
    await client.query(`DELETE FROM training_trainer_assignment WHERE training_id = $1`, [TRAINING_ID]).catch(() => {});
    await client.query(
      `INSERT INTO training_trainer_assignment (id, training_id, trainer_profile_id, assignment_type, created_at, updated_at)
       VALUES (gen_random_uuid(), $1, $2, 'PRIMARY', NOW(), NOW())`,
      [TRAINING_ID, trainer.id]
    );

    // 15. Participants (6 corporate students)
    const privateStudents = [
      { name: "Aditya Pratama", email: "aditya.pratama@bca.co.id" },
      { name: "Bella Safitri", email: "bella.safitri@bca.co.id" },
      { name: "Candra Wijaya", email: "candra.wijaya@bca.co.id" },
      { name: "Dina Kartika", email: "dina.kartika@bca.co.id" },
      { name: "Edwin Santoso", email: "edwin.santoso@bca.co.id" },
      { name: "Fitri Handayani", email: "fitri.handayani@bca.co.id" },
    ];

    for (const s of privateStudents) {
      const partId = crypto.randomUUID();
      await client.query(
        `INSERT INTO participant (id, training_id, full_name, registered_at, created_at, updated_at)
         VALUES ($1, $2, $3, NOW(), NOW(), NOW())`,
        [partId, TRAINING_ID, s.name]
      );
    }

    await client.query("COMMIT");
    console.log(`\n Private training seeded successfully!`);
    console.log(`- Class Code: ${CLASS_CODE}`);
    console.log(`- Request Form: ${rfNumber} (form_type: REQUEST)`);
    console.log(`- Account: ${account.name}`);
    console.log(`- PIC: Bambang Haryanto (bambang.haryanto@bca.co.id)`);
    console.log(`- Trainer: ${trainer.name}`);
    console.log(`- Room: ${room.name} (Capacity: ${room.capacity})`);
    console.log(`- Dates: 01 - 02 Dec 2026 (09:00 - 17:00)`);
    console.log(`- Students: ${privateStudents.length} participants enrolled`);
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Seeding failed:", err);
  } finally {
    await client.end();
  }
}

main();
