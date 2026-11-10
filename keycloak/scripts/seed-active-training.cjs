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
    const trainerSJId = "20000000-0000-4000-8000-000000000001"; // Sarah Jenkins
    const trainerTestId = "10000000-0000-4000-8000-000000000099"; // Test Trainer

    // 1. Update Account to PT Hexindo Adiperkasa
    await dbClient.query(
      `UPDATE account SET name = 'PT Hexindo Adiperkasa' WHERE id = $1`,
      [accountId]
    );

    // 2. Update Training E001 to ONGOING
    await dbClient.query(
      `UPDATE training 
       SET name = 'Power BI Fundamental | 002',
           status = 'ONGOING',
           expected_students = 12,
           syllabus_id = '91a6dd50-e7ce-4921-9f3b-24b12711d4d2'
       WHERE id = $1`,
      [trainingId]
    );

    // 3. Clear old sessions and insert 3 sessions: Nov 8, Nov 10 (today), Nov 12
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
       ($1, $4, 1, '2026-11-08 02:00:00+00', '2026-11-08 10:00:00+00', 'OFFLINE', NOW(), NOW()),
       ($2, $4, 2, '2026-11-10 02:00:00+00', '2026-11-10 10:00:00+00', 'OFFLINE', NOW(), NOW()),
       ($3, $4, 3, '2026-11-12 02:00:00+00', '2026-11-12 10:00:00+00', 'OFFLINE', NOW(), NOW())`,
      [session1Id, session2Id, session3Id, trainingId]
    );

    // Room bookings
    const roomId = "10000000-0000-4000-8000-000000000023"; // Demo Room
    await dbClient.query(
      `INSERT INTO booking_room (id, session_id, room_id, booking_name, detail_booking, start_time, end_time, created_at, updated_at)
       VALUES 
       (gen_random_uuid(), $1, $4, 'Power BI Fundamental', 'Session 1', '09:00:00', '17:00:00', NOW(), NOW()),
       (gen_random_uuid(), $2, $4, 'Power BI Fundamental', 'Session 2', '09:00:00', '17:00:00', NOW(), NOW()),
       (gen_random_uuid(), $3, $4, 'Power BI Fundamental', 'Session 3', '09:00:00', '17:00:00', NOW(), NOW())`,
      [session1Id, session2Id, session3Id, roomId]
    );

    // 4. Assign trainers to E001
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

    // 5. Participants
    const students = [
      ["Rizky Ananda", "rizky.ananda@hexindo.co.id", "Data Analyst"],
      ["Ahmad Syahputra", "ahmad.syahputra@hexindo.co.id", "BI Developer"],
      ["Bella Safitri", "bella.safitri@hexindo.co.id", "Business Analyst"],
      ["Dimas Prasetyo", "dimas.prasetyo@hexindo.co.id", "Finance Analyst"],
      ["Eka Wulandari", "eka.wulandari@hexindo.co.id", "Operations Lead"],
      ["Fajar Nugraha", "fajar.nugraha@hexindo.co.id", "Supply Chain Analyst"],
      ["Gita Gutawa", "gita.gutawa@hexindo.co.id", "Reporting Specialist"],
      ["Hendra Wijaya", "hendra.wijaya@hexindo.co.id", "Inventory Controller"],
      ["Indah Permata", "indah.permata@hexindo.co.id", "Executive Assistant"],
      ["Joko Widodo", "joko.widodo@hexindo.co.id", "Project Manager"],
      ["Kevin Sanjaya", "kevin.sanjaya@hexindo.co.id", "IT Specialist"],
      ["Luthfi Rahman", "luthfi.rahman@hexindo.co.id", "Database Administrator"],
    ];

    await dbClient.query(`DELETE FROM certificate WHERE participant_id IN (SELECT id FROM participant WHERE training_id = $1)`, [trainingId]);
    await dbClient.query(`DELETE FROM evaluation WHERE training_id = $1`, [trainingId]);
    await dbClient.query(`DELETE FROM participant WHERE training_id = $1`, [trainingId]);

    const participantIds = [];
    for (const [name, email, role] of students) {
      const profileId = "40000000-0000-4000-8000-" + Math.random().toString(16).slice(2, 14).padEnd(12, "0");
      const partId = "50000000-0000-4000-8000-" + Math.random().toString(16).slice(2, 14).padEnd(12, "0");
      participantIds.push(partId);

      await dbClient.query(
        `INSERT INTO student_master_profile (id, keycloak_subject, name, email, company_role, account_id, portal_enabled, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, true, NOW(), NOW())
         ON CONFLICT (email) DO UPDATE SET name = $3, company_role = $5, account_id = $6`,
        [profileId, "subj-" + profileId, name, email, role, accountId]
      );

      await dbClient.query(
        `INSERT INTO participant (id, training_id, student_id, student_subject, full_name, registered_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, NOW(), NOW(), NOW())`,
        [partId, trainingId, profileId, "subj-" + profileId, name]
      );
    }

    // 6. Attendance records
    // Session 1: all present
    // Session 2 (today): 9 present, 3 absent
    // Session 3: upcoming (no attendance yet)
    for (let i = 0; i < participantIds.length; i++) {
      const pId = participantIds[i];
      // Session 1
      await dbClient.query(
        `INSERT INTO attendance (id, participant_id, session_id, status, checkin_time, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, 'PRESENT', '2026-11-08 02:15:00+00', NOW(), NOW())`,
        [pId, session1Id]
      );

      // Session 2: first 9 present, last 3 absent
      const s2Status = i < 9 ? 'PRESENT' : 'ABSENT';
      await dbClient.query(
        `INSERT INTO attendance (id, participant_id, session_id, status, checkin_time, created_at, updated_at)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, NOW(), NOW())`,
        [pId, session2Id, s2Status, i < 9 ? '2026-11-10 02:10:00+00' : null]
      );
    }

    // 7. A couple of evaluations submitted
    await dbClient.query(
      `INSERT INTO evaluation (id, participant_id, training_id, score, comment, submitted_at, created_at, updated_at)
       VALUES 
       (gen_random_uuid(), $1, $3, 95, 'Great practical hands-on examples!', NOW(), NOW(), NOW()),
       (gen_random_uuid(), $2, $3, 90, 'Clear explanations by the trainer.', NOW(), NOW(), NOW())`,
      [participantIds[0], participantIds[1], trainingId]
    );

    console.log("Successfully seeded Active Training E001 (Power BI Fundamental | 002) with 12 real students, 3 sessions, and attendance data!");
  } finally {
    await dbClient.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
