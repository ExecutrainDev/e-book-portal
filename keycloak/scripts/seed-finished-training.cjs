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
    const finishedTrainingId = "f1a2c3d4-0009-4000-8000-000000000001";
    const courseId = "10000000-0000-4000-8000-000000000003"; // Communication Fundamentals
    const accountId = "10000000-0000-4000-8000-000000000005"; // PT Hexindo Adiperkasa
    const requestFormId = "b5974249-decb-4755-a818-fae6aaf11998"; // RF-2026-0005
    const trainerSJId = "20000000-0000-4000-8000-000000000001"; // Sarah Jenkins (trainer@excelearn.co.id)
    const trainerTestId = "10000000-0000-4000-8000-000000000099"; // Test Trainer
    const roomId = "10000000-0000-4000-8000-000000000023"; // Demo Room

    // 1. Clean existing records for this dummy finished training
    await dbClient.query(`DELETE FROM certificate WHERE participant_id IN (SELECT id FROM participant WHERE training_id = $1)`, [finishedTrainingId]);
    await dbClient.query(`DELETE FROM evaluation WHERE training_id = $1`, [finishedTrainingId]);
    await dbClient.query(`DELETE FROM attendance WHERE session_id IN (SELECT id FROM training_session WHERE training_id = $1)`, [finishedTrainingId]);
    await dbClient.query(`DELETE FROM booking_room WHERE session_id IN (SELECT id FROM training_session WHERE training_id = $1)`, [finishedTrainingId]);
    await dbClient.query(`DELETE FROM session_trainer_assignment WHERE session_id IN (SELECT id FROM training_session WHERE training_id = $1)`, [finishedTrainingId]);
    await dbClient.query(`DELETE FROM participant WHERE training_id = $1`, [finishedTrainingId]);
    await dbClient.query(`DELETE FROM training_session WHERE training_id = $1`, [finishedTrainingId]);
    await dbClient.query(`DELETE FROM training_trainer_assignment WHERE training_id = $1`, [finishedTrainingId]);
    await dbClient.query(`DELETE FROM training WHERE id = $1`, [finishedTrainingId]);

    // 2. Insert Training with status COMPLETED (Finished)
    await dbClient.query(
      `INSERT INTO training (
        id, course_id, account_id, request_form_id, name, class_code, class_code_year,
        training_type, expected_students, status, created_at, updated_at
      ) VALUES (
        $1, $2, $3, $4, 'Communication Fundamentals - Hexindo Batch 1', 'F829A4', 2026,
        'PRIVATE', 8, 'COMPLETED', NOW() - INTERVAL '20 days', NOW() - INTERVAL '10 days'
      )`,
      [finishedTrainingId, courseId, accountId, requestFormId]
    );

    // 3. Insert 2 Finished Sessions in late October 2026
    const session1Id = "f1a2c3d4-0009-4000-8000-000000000011";
    const session2Id = "f1a2c3d4-0009-4000-8000-000000000012";

    await dbClient.query(
      `INSERT INTO training_session (id, training_id, session_number, starts_at, ends_at, class_location, created_at, updated_at)
       VALUES 
       ($1, $3, 1, '2026-10-24 02:00:00+00', '2026-10-24 09:00:00+00', 'OFFLINE', NOW() - INTERVAL '20 days', NOW() - INTERVAL '20 days'),
       ($2, $3, 2, '2026-10-28 02:00:00+00', '2026-10-28 09:00:00+00', 'OFFLINE', NOW() - INTERVAL '20 days', NOW() - INTERVAL '20 days')`,
      [session1Id, session2Id, finishedTrainingId]
    );

    // Room bookings
    await dbClient.query(
      `INSERT INTO booking_room (id, session_id, room_id, booking_name, detail_booking, start_time, end_time, created_at, updated_at)
       VALUES 
       (gen_random_uuid(), $1, $3, 'Communication Fundamentals', 'Finished Session 1', '09:00:00', '16:00:00', NOW() - INTERVAL '20 days', NOW() - INTERVAL '20 days'),
       (gen_random_uuid(), $2, $3, 'Communication Fundamentals', 'Finished Session 2', '09:00:00', '16:00:00', NOW() - INTERVAL '20 days', NOW() - INTERVAL '20 days')`,
      [session1Id, session2Id, roomId]
    );

    // 4. Assign trainers
    for (const trId of [trainerSJId, trainerTestId]) {
      await dbClient.query(
        `INSERT INTO training_trainer_assignment (id, training_id, trainer_profile_id, assignment_type, assigned_at, assigned_by_subject)
         VALUES (gen_random_uuid(), $1, $2, 'PRIMARY', NOW() - INTERVAL '25 days', 'system')`,
        [finishedTrainingId, trId]
      );
    }

    // 5. Participants
    const students = [
      ["Budi Santoso", "budi.santoso@hexindo.co.id", "Corporate Communications"],
      ["Citra Dewi", "citra.dewi@hexindo.co.id", "Public Relations Specialist"],
      ["Dewi Lestari", "dewi.lestari@hexindo.co.id", "Internal Comms Officer"],
      ["Eko Prasetyo", "eko.prasetyo@hexindo.co.id", "Media Relations Lead"],
      ["Fitri Handayani", "fitri.handayani@hexindo.co.id", "Brand Specialist"],
      ["Gunawan Wibowo", "gunawan.wibowo@hexindo.co.id", "Stakeholder Relations"],
      ["Hani Suryani", "hani.suryani@hexindo.co.id", "HR Business Partner"],
      ["Irfan Hakim", "irfan.hakim@hexindo.co.id", "Training Coordinator"],
    ];

    for (let i = 0; i < students.length; i++) {
      const [name, email, role] = students[i];
      const profileId = `f1a2c3d4-0009-5000-8000-${String(i + 1).padStart(12, "0")}`;
      const partId = `f1a2c3d4-0009-4000-8000-${String(i + 1).padStart(12, "0")}`;

      await dbClient.query(
        `INSERT INTO student_master_profile (id, keycloak_subject, name, email, company_role, account_id, portal_enabled, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, true, NOW(), NOW())
         ON CONFLICT (email) DO UPDATE SET name = $3, company_role = $5, account_id = $6`,
        [profileId, "subj-" + profileId, name, email, role, accountId]
      );

      await dbClient.query(
        `INSERT INTO participant (id, training_id, student_id, student_subject, full_name, registered_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, NOW() - INTERVAL '20 days', NOW() - INTERVAL '20 days', NOW() - INTERVAL '20 days')`,
        [partId, finishedTrainingId, profileId, "subj-" + profileId, name]
      );

      // Attendance
      await dbClient.query(
        `INSERT INTO attendance (id, participant_id, session_id, status, checkin_time, created_at, updated_at)
         VALUES 
         (gen_random_uuid(), $1, $2, 'PRESENT', '2026-10-24 02:10:00+00', NOW(), NOW()),
         (gen_random_uuid(), $1, $3, 'PRESENT', '2026-10-28 02:15:00+00', NOW(), NOW())`,
        [partId, session1Id, session2Id]
      );
    }

    console.log("Successfully seeded 1 dummy finished training (COMPLETED) with 2 sessions and 8 participants.");
  } catch (err) {
    console.error("Seeding error:", err);
  } finally {
    await dbClient.end();
  }
}

main();
