"use strict";

const { Client } = require("pg");

async function main() {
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
    const trainingId = "10000000-0000-4000-8000-000000000011";
    const accountId = "10000000-0000-4000-8000-000000000005";
    const courseId = "c1260000-0000-4000-8000-000000000002"; // Power BI Fundamental
    const trainerSJId = "20000000-0000-4000-8000-000000000001"; // Sarah Jenkins
    const trainerTestId = "10000000-0000-4000-8000-000000000099"; // Test Trainer

    // Ensure trainer_report_note, class_material, and request_form columns exist
    await dbClient.query(`ALTER TABLE training ADD COLUMN IF NOT EXISTS trainer_report_note TEXT;`);
    await dbClient.query(`
      ALTER TABLE class_material
        ADD COLUMN IF NOT EXISTS file_name VARCHAR(255),
        ADD COLUMN IF NOT EXISTS cloudinary_public_id VARCHAR(255),
        ADD COLUMN IF NOT EXISTS cloudinary_resource_type VARCHAR(20),
        ADD COLUMN IF NOT EXISTS cloudinary_format VARCHAR(20),
        ADD COLUMN IF NOT EXISTS uploaded_by_subject VARCHAR(255),
        ADD COLUMN IF NOT EXISTS shared_at TIMESTAMP WITH TIME ZONE;
    `);
    await dbClient.query(`
      ALTER TABLE request_form
        ADD COLUMN IF NOT EXISTS field_pic_name VARCHAR(255),
        ADD COLUMN IF NOT EXISTS field_pic_number VARCHAR(50);
    `);

    // 1. Update Account to PT Hexindo Adiperkasa
    await dbClient.query(
      `UPDATE account SET name = 'PT Hexindo Adiperkasa' WHERE id = $1`,
      [accountId]
    );

    // 2. Update Training E001 to ONGOING
    // Requirements:
    // - Class Code is 4 characters: "E" template + "001" increment -> "E001"
    // - Status is ONGOING
    // - Course is Power BI Fundamental
    await dbClient.query(
      `UPDATE training 
       SET name = 'Power BI Fundamental | 002',
           status = 'ONGOING',
           course_id = $2,
           class_code = 'E001',
           class_code_year = 2026,
           training_type = 'PRIVATE',
           expected_students = 12,
           syllabus_id = '91a6dd50-e7ce-4921-9f3b-24b12711d4d2'
       WHERE id = $1`,
      [trainingId, courseId]
    );

    // 3. Clear old sessions and insert 3 sessions:
    // Session 1: Nov 10, 07:30 - 16:30 WIB (00:30 - 09:30 UTC) -> Finished (9h)
    // Session 2: Nov 11, 07:30 - 16:30 WIB (00:30 - 09:30 UTC) -> Finished (9h)
    // Session 3: Nov 12 (TODAY), 07:30 - 19:30 WIB (00:30 - 12:30 UTC) -> In Progress / Today (Not finished yet!)
    // Dynamic Total Session Hours: Session 1 (9h) + Session 2 (9h) = 18 Hours (Session 3 not added up yet!)
    const session1Id = "40000000-0000-4000-8000-000000000001";
    const session2Id = "40000000-0000-4000-8000-000000000002";
    const session3Id = "40000000-0000-4000-8000-000000000003";

    await dbClient.query(`DELETE FROM booking_room WHERE session_id IN (SELECT id FROM training_session WHERE training_id = $1)`, [trainingId]);
    await dbClient.query(`DELETE FROM attendance WHERE session_id IN (SELECT id FROM training_session WHERE training_id = $1)`, [trainingId]);
    await dbClient.query(`DELETE FROM session_trainer_assignment WHERE session_id IN (SELECT id FROM training_session WHERE training_id = $1)`, [trainingId]);
    await dbClient.query(`DELETE FROM training_session WHERE training_id = $1`, [trainingId]);

    await dbClient.query(
      `INSERT INTO training_session (id, training_id, session_number, starts_at, ends_at, class_location, created_at, updated_at)
       VALUES 
       ($1, $4, 1, '2026-11-10 00:30:00+00', '2026-11-10 09:30:00+00', 'OFFLINE', NOW(), NOW()),
       ($2, $4, 2, '2026-11-11 00:30:00+00', '2026-11-11 09:30:00+00', 'OFFLINE', NOW(), NOW()),
      ($3, $4, 3, '2026-11-12 00:30:00+00', '2026-11-12 12:30:00+00', 'OFFLINE', NOW(), NOW())`,
      [session1Id, session2Id, session3Id, trainingId]
    );

    // Room bookings (07:30 - 16:30 / 19:30 WIB)
    const roomId = "10000000-0000-4000-8000-000000000023"; // Demo Room
    await dbClient.query(
      `INSERT INTO booking_room(id, session_id, room_id, booking_name, detail_booking, start_time, end_time, created_at, updated_at)
       VALUES
        (gen_random_uuid(), $1, $4, 'Power BI Fundamental', 'Session 1', '07:30:00', '16:30:00', NOW(), NOW()),
      (gen_random_uuid(), $2, $4, 'Power BI Fundamental', 'Session 2', '07:30:00', '16:30:00', NOW(), NOW()),
       (gen_random_uuid(), $3, $4, 'Power BI Fundamental', 'Session 3', '07:30:00', '19:30:00', NOW(), NOW())`,
      [session1Id, session2Id, session3Id, roomId]
    );

    // 4. Assign trainers to E001 (Sarah Jenkins is Primary Trainer)
    for (const trId of [trainerSJId, trainerTestId]) {
      const exists = await dbClient.query(
        `SELECT id FROM training_trainer_assignment WHERE training_id = $1 AND trainer_profile_id = $2 AND ended_at IS NULL`,
        [trainingId, trId]
      );
      if (!exists.rows.length) {
        await dbClient.query(
          `INSERT INTO training_trainer_assignment (id, training_id, trainer_profile_id, assignment_type, assigned_at, assigned_by_subject)
           VALUES (gen_random_uuid(), $1, $2, 'PRIMARY', NOW(), 'system')`,
          [trainingId, trId]
        );
      }
    }

    // 5. Participants: 12 students including Rizky Ananda (student@excelearn.co.id)
    const students = [
      ["Rizky Ananda", "student@excelearn.co.id", "Data Analyst", "d76697d3-2db9-4740-8fac-1c374d22f066", "40000000-0000-4000-8000-000000000099", "50000000-0000-4000-8000-d68e185b5f21"],
      ["Ahmad Syahputra", "ahmad.syahputra@hexindo.co.id", "BI Developer", null, null, null],
      ["Bella Safitri", "bella.safitri@hexindo.co.id", "Business Analyst", null, null, null],
      ["Dimas Prasetyo", "dimas.prasetyo@hexindo.co.id", "Finance Analyst", null, null, null],
      ["Eka Wulandari", "eka.wulandari@hexindo.co.id", "Operations Lead", null, null, null],
      ["Fajar Nugraha", "fajar.nugraha@hexindo.co.id", "Supply Chain Analyst", null, null, null],
      ["Gita Gutawa", "gita.gutawa@hexindo.co.id", "Reporting Specialist", null, null, null],
      ["Hendra Wijaya", "hendra.wijaya@hexindo.co.id", "Inventory Controller", null, null, null],
      ["Indah Permata", "indah.permata@hexindo.co.id", "Executive Assistant", null, null, null],
      ["Joko Widodo", "joko.widodo@hexindo.co.id", "Project Manager", null, null, null],
      ["Kevin Sanjaya", "kevin.sanjaya@hexindo.co.id", "IT Specialist", null, null, null],
      ["Luthfi Rahman", "luthfi.rahman@hexindo.co.id", "Database Administrator", null, null, null],
    ];

    await dbClient.query(`DELETE FROM certificate WHERE participant_id IN (SELECT id FROM participant WHERE training_id = $1)`, [trainingId]);
    await dbClient.query(`DELETE FROM evaluation WHERE training_id = $1`, [trainingId]);
    await dbClient.query(`DELETE FROM participant WHERE training_id = $1`, [trainingId]);

    const participantIds = [];
    let rizkyParticipantId = "";

    for (const [name, email, role, fixedSubject, fixedProfileId, fixedPartId] of students) {
      const profileId = fixedProfileId || ("40000000-0000-4000-8000-" + Math.random().toString(16).slice(2, 14).padEnd(12, "0"));
      const partId = fixedPartId || ("50000000-0000-4000-8000-" + Math.random().toString(16).slice(2, 14).padEnd(12, "0"));
      const subject = fixedSubject || ("subj-" + profileId);
      participantIds.push(partId);

      if (email === "student@excelearn.co.id") {
        rizkyParticipantId = partId;
      }

      await dbClient.query(
        `INSERT INTO student_master_profile (id, keycloak_subject, name, email, company_role, account_id, portal_enabled, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, true, NOW(), NOW())
         ON CONFLICT (email) DO UPDATE SET name = $3, company_role = $5, account_id = $6, keycloak_subject = $2`,
        [profileId, subject, name, email, role, accountId]
      );

      await dbClient.query(
        `INSERT INTO participant (id, training_id, student_id, student_subject, full_name, registered_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, NOW(), NOW(), NOW())`,
        [partId, trainingId, profileId, subject, name]
      );
    }

    // 6. Attendance records:
    // - Session 1 (Nov 10): 11 present (including Rizky Ananda), 1 absent (Kevin Sanjaya)
    // - Session 2 (Nov 11): 10 present (including Rizky Ananda), 2 absent (Kevin Sanjaya, Luthfi Rahman)
    // - Session 3 (Nov 12 - TODAY):
    //   8 classmates already checked in this morning.
    //   Kevin Sanjaya and Luthfi Rahman are ABSENT (< 50% total attendance scenario!)
    //   Rizky Ananda has NOT checked in yet! (Waiting / About to check in)
    for (let i = 0; i < participantIds.length; i++) {
      const pId = participantIds[i];
      const isRizky = pId === rizkyParticipantId;
      const isKevin = i === 10;
      const isLuthfi = i === 11;

      // Session 1: Kevin is ABSENT (0/3), others PRESENT
      const s1Status = isKevin ? 'ABSENT' : 'PRESENT';
      await dbClient.query(
        `INSERT INTO attendance (id, participant_id, session_id, status, checkin_time, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, NOW(), NOW())`,
        [pId, session1Id, s1Status, s1Status === 'PRESENT' ? '2026-11-10 00:45:00+00' : null]
      );

      // Session 2: Kevin and Luthfi are ABSENT, others PRESENT
      const s2Status = (isKevin || isLuthfi) ? 'ABSENT' : 'PRESENT';
      await dbClient.query(
        `INSERT INTO attendance (id, participant_id, session_id, status, checkin_time, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, NOW(), NOW())`,
        [pId, session2Id, s2Status, s2Status === 'PRESENT' ? '2026-11-11 00:40:00+00' : null]
      );

      // Session 3 (TODAY):
      // - Students index 1..8 checked in this morning (PRESENT).
      // - Kevin (index 10) and Luthfi (index 11) marked ABSENT.
      // - Rizky (index 0) and Joko (index 9) have NO record yet -> WAITING to check in!
      if (!isRizky && i <= 8) {
        await dbClient.query(
          `INSERT INTO attendance (id, participant_id, session_id, status, checkin_time, created_at, updated_at)
           VALUES (gen_random_uuid(), $1, $2, 'PRESENT', '2026-11-12 00:42:00+00', NOW(), NOW())`,
          [pId, session3Id]
        );
      } else if (isKevin || isLuthfi) {
        await dbClient.query(
          `INSERT INTO attendance (id, participant_id, session_id, status, checkin_time, created_at, updated_at)
           VALUES (gen_random_uuid(), $1, $2, 'ABSENT', NULL, NOW(), NOW())`,
          [pId, session3Id]
        );
      }
    }

    // 7. A couple of evaluations submitted
    await dbClient.query(
      `INSERT INTO evaluation (id, participant_id, training_id, score, comment, submitted_at, created_at, updated_at)
       VALUES 
       (gen_random_uuid(), $1, $3, 95, 'Great practical hands-on examples!', NOW(), NOW(), NOW()),
       (gen_random_uuid(), $2, $3, 90, 'Clear explanations by the trainer.', NOW(), NOW(), NOW())`,
      [participantIds[1], participantIds[2], trainingId]
    );

    console.log("Successfully seeded Active Training E001 (Power BI Fundamental | 002)!");
    console.log("Class Code: E001");
    console.log("Trainer: Sarah Jenkins (trainer@excelearn.co.id)");
    console.log("Student: Rizky Ananda (student@excelearn.co.id)");
    console.log("Session 3 (Today, 07:30 - 16:30 WIB): Rizky Ananda is waiting to check in!");
  } finally {
    await dbClient.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
