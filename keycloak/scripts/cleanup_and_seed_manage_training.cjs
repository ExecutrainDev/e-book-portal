const { Client } = require('pg');
const crypto = require('crypto');

async function main() {
  const client = new Client({ connectionString: 'postgresql://mis_internal:LocalInternalDb_2026!@localhost:1433/internal_db' });
  await client.connect();

  console.log('Connected to database. Starting cleanup...');

  // 1. Find trainings to delete (all except E012 and E015)
  const toDelete = await client.query("SELECT id, class_code, name FROM training WHERE class_code NOT IN ('E012', 'E015')");
  console.log(`Found ${toDelete.rows.length} dummy trainings to clean up:`, toDelete.rows.map(r => r.class_code));

  if (toDelete.rows.length > 0) {
    const trainingIds = toDelete.rows.map(r => `'${r.id}'`).join(',');
    
    // Find all sessions of these trainings
    const sessRes = await client.query(`SELECT id FROM training_session WHERE training_id IN (${trainingIds})`);
    const sessionIds = sessRes.rows.map(r => `'${r.id}'`).join(',');

    // Find all participants of these trainings
    const partRes = await client.query(`SELECT id FROM participant WHERE training_id IN (${trainingIds})`);
    const participantIds = partRes.rows.map(r => `'${r.id}'`).join(',');

    // Step A: Disconnect / delete participant dependencies
    if (participantIds.length > 0) {
      await client.query(`DELETE FROM invoice_detail WHERE participant_id IN (${participantIds})`).catch(e => console.log('invoice_detail (p):', e.message));
      await client.query(`DELETE FROM attendance WHERE participant_id IN (${participantIds})`).catch(e => console.log('attendance (p):', e.message));
      await client.query(`DELETE FROM evaluation WHERE participant_id IN (${participantIds})`).catch(e => console.log('evaluation (p):', e.message));
      await client.query(`DELETE FROM certificate WHERE participant_id IN (${participantIds})`).catch(e => console.log('certificate (p):', e.message));
      await client.query(`DELETE FROM trainer_participant_assessment WHERE participant_id IN (${participantIds})`).catch(e => console.log('trainer_participant_assessment (p):', e.message));
      await client.query(`DELETE FROM training_assessment_submission WHERE participant_id IN (${participantIds})`).catch(e => console.log('training_assessment_submission (p):', e.message));
    }

    // Step B: Disconnect / delete session dependencies
    if (sessionIds.length > 0) {
      await client.query(`DELETE FROM attendance WHERE session_id IN (${sessionIds})`).catch(e => console.log('attendance (s):', e.message));
      await client.query(`DELETE FROM booking_room WHERE session_id IN (${sessionIds})`).catch(e => console.log('booking_room (s):', e.message));
      await client.query(`DELETE FROM session_trainer_assignment WHERE session_id IN (${sessionIds})`).catch(e => console.log('session_trainer_assignment (s):', e.message));
      await client.query(`DELETE FROM session_trainer_replacement WHERE session_id IN (${sessionIds})`).catch(e => console.log('session_trainer_replacement (s):', e.message));
      await client.query(`DELETE FROM training_assessment WHERE session_id IN (${sessionIds})`).catch(e => console.log('training_assessment (s):', e.message));
    }

    // Step C: Disconnect / delete training dependencies
    await client.query(`DELETE FROM invoice_detail WHERE training_id IN (${trainingIds})`).catch(e => console.log('invoice_detail (t):', e.message));
    await client.query(`DELETE FROM evaluation WHERE training_id IN (${trainingIds})`).catch(e => console.log('evaluation (t):', e.message));
    await client.query(`DELETE FROM certificate WHERE training_id IN (${trainingIds})`).catch(e => console.log('certificate (t):', e.message));
    await client.query(`DELETE FROM trainer_participant_assessment WHERE training_id IN (${trainingIds})`).catch(e => console.log('trainer_participant_assessment (t):', e.message));
    await client.query(`DELETE FROM class_material WHERE training_id IN (${trainingIds})`).catch(e => console.log('class_material (t):', e.message));
    await client.query(`DELETE FROM training_assessment WHERE training_id IN (${trainingIds})`).catch(e => console.log('training_assessment (t):', e.message));
    await client.query(`UPDATE trainer_booking SET replaced_by_training_id = NULL WHERE replaced_by_training_id IN (${trainingIds})`).catch(e => console.log('trainer_booking (t):', e.message));
    await client.query(`DELETE FROM training_trainer_assignment WHERE training_id IN (${trainingIds})`).catch(e => console.log('training_trainer_assignment (t):', e.message));
    
    // Step D: Delete participants, sessions, and trainings
    if (participantIds.length > 0) {
      await client.query(`DELETE FROM participant WHERE id IN (${participantIds})`);
    }
    if (sessionIds.length > 0) {
      await client.query(`DELETE FROM training_session WHERE id IN (${sessionIds})`);
    }
    await client.query(`DELETE FROM training WHERE id IN (${trainingIds})`);
    console.log('Successfully cleaned up child records and dummy trainings.');
  }

  // 2. Ensure E012 exists and is properly linked
  const e012Id = 'f1a2c3d4-0020-4000-8000-000000000010';
  const rf7Id = 'f1a2c3d4-0020-4000-8000-000000000001'; // Hexindo primary form
  const rf8Id = 'ca9d6d74-6ab8-4637-945a-1edc2c11fabd'; // Telkom merged form

  // Check E012
  const e012Check = await client.query(`SELECT id FROM training WHERE id = '${e012Id}'`);
  if (e012Check.rows.length > 0) {
    await client.query(`
      UPDATE training
      SET expected_students = 7,
          status = 'SCHEDULED',
          request_form_id = '${rf7Id}'
      WHERE id = '${e012Id}'
    `);
    console.log('Updated E012 training expected_students to 7.');
  }

  // Ensure RF-2026-0007 (Hexindo)
  await client.query(`
    UPDATE request_form
    SET status = 'APPROVED',
        review_note = NULL,
        form_type = 'REGISTRATION'
    WHERE id = '${rf7Id}'
  `);
  await client.query(`
    UPDATE request_form_course
    SET special_instruction = 'Training Hours: 09:00 - 17:00\nStudent Name 1: Budi Santoso\nStudent 1 (Primary): budi.santoso@hexindo.co.id\nStudent Name 2: Ani Wijaya\nStudent 2: ani.wijaya@hexindo.co.id\nStudent Name 3: Hendra Gunawan\nStudent 3: hendra.gunawan@hexindo.co.id\nStudent Name 4: Dewi Lestari\nStudent 4: dewi.lestari@hexindo.co.id\nStudent Name 5: Eko Prasetyo\nStudent 5: eko.prasetyo@hexindo.co.id',
        amount_student = 5,
        allocated_student = 5
    WHERE request_form_id = '${rf7Id}'
  `);

  // Ensure RF-2026-0008 (Telkom) is merged into E012
  const telkomAcc = await client.query("SELECT id FROM account WHERE name ILIKE '%Telkom%' LIMIT 1");
  const telkomAccId = telkomAcc.rows[0]?.id;

  await client.query(`
    UPDATE request_form
    SET status = 'APPROVED',
        review_note = 'Approved into existing class E012:::${e012Id}',
        form_type = 'REGISTRATION',
        ${telkomAccId ? `account_id = '${telkomAccId}',` : ''}
        field_pic_name = 'Rian Saputra'
    WHERE id = '${rf8Id}'
  `);
  await client.query(`
    UPDATE request_form_course
    SET special_instruction = 'Training Hours: 09:00 - 17:00\nStudent Name 1: Rian Saputra\nStudent 1 (Primary): rian.saputra@telkom.co.id\nStudent Name 2: Siti Rahmawati\nStudent 2: siti.rahmawati@telkom.co.id',
        amount_student = 2,
        allocated_student = 2
    WHERE request_form_id = '${rf8Id}'
  `);
  console.log('Linked RF-2026-0007 and RF-2026-0008 to E012.');

  // Ensure participants for E012
  const participants = [
    { name: 'Budi Santoso', email: 'budi.santoso@hexindo.co.id' },
    { name: 'Ani Wijaya', email: 'ani.wijaya@hexindo.co.id' },
    { name: 'Hendra Gunawan', email: 'hendra.gunawan@hexindo.co.id' },
    { name: 'Dewi Lestari', email: 'dewi.lestari@hexindo.co.id' },
    { name: 'Eko Prasetyo', email: 'eko.prasetyo@hexindo.co.id' },
    { name: 'Rian Saputra', email: 'rian.saputra@telkom.co.id' }
  ];

  for (const p of participants) {
    const existing = await client.query(`SELECT id FROM participant WHERE training_id = '${e012Id}' AND (full_name = $1 OR student_id IN (SELECT id FROM student_master_profile WHERE email = $2))`, [p.name, p.email]);
    if (existing.rows.length === 0) {
      await client.query(`
        INSERT INTO participant (id, training_id, full_name, registered_at)
        VALUES ($1, $2, $3, NOW())
      `, [crypto.randomUUID(), e012Id, p.name]);
    }
  }

  // 3. Ensure E015 exists (Power BI Executive Bootcamp, Cap 15, Students 14)
  const e015Id = 'f1a2c3d4-0030-4000-8000-000000000015';
  await client.query(`
    UPDATE training
    SET expected_students = 14,
        status = 'SCHEDULED'
    WHERE id = '${e015Id}'
  `);

  // 4. Seed clean WAITING Registration Forms for testing:
  // RF-2026-0102 (Mandiri, 3 students)
  const rf102Id = 'f1a2c3d4-0099-4000-8000-000000000099';
  const mandiriAcc = await client.query("SELECT id FROM account WHERE name ILIKE '%Mandiri%' LIMIT 1");
  const mandiriAccId = mandiriAcc.rows[0]?.id || '10000000-0000-4000-8000-000000000001';
  const powerBiCourse = await client.query("SELECT id FROM course WHERE name ILIKE '%Power BI%' LIMIT 1");
  const courseId = powerBiCourse.rows[0]?.id || 'c1a2c3d4-0001-4000-8000-000000000001';

  await client.query(`
    UPDATE request_form
    SET status = 'WAITING',
        review_note = NULL,
        form_type = 'REGISTRATION',
        account_id = '${mandiriAccId}',
        field_pic_name = 'Agus Setiawan',
        request_form_number = 'RF-2026-0102'
    WHERE id = '${rf102Id}'
  `);
  await client.query(`
    UPDATE request_form_course
    SET course_id = '${courseId}',
        amount_student = 3,
        allocated_student = 0,
        delivery_type = 'PUBLIC',
        special_instruction = 'Training Hours: 09:00 - 17:00\nStudent Name 1: Agus Setiawan\nStudent 1 (Primary): agus.setiawan@bankmandiri.co.id\nStudent Name 2: Maya Indah\nStudent 2: maya.indah@bankmandiri.co.id\nStudent Name 3: Doni Kusuma\nStudent 3: doni.kusuma@bankmandiri.co.id'
    WHERE request_form_id = '${rf102Id}'
  `);

  // RF-2026-0103 (BCA, 2 students)
  const rf103Id = 'f1a2c3d4-0099-4000-8000-000000000103';
  const bcaAcc = await client.query("SELECT id FROM account WHERE name ILIKE '%BCA%' OR name ILIKE '%Central Asia%' LIMIT 1");
  const bcaAccId = bcaAcc.rows[0]?.id || mandiriAccId;

  const existing103 = await client.query(`SELECT id FROM request_form WHERE id = '${rf103Id}'`);
  if (existing103.rows.length === 0) {
    await client.query(`
      INSERT INTO request_form (id, request_form_number, form_type, status, account_id, field_pic_name, created_by_subject, created_at, updated_at)
      VALUES ($1, 'RF-2026-0103', 'REGISTRATION', 'WAITING', $2, 'Kevin Sanjaya', 'system', NOW(), NOW())
    `, [rf103Id, bcaAccId]);
    await client.query(`
      INSERT INTO request_form_course (id, request_form_id, course_id, amount_student, allocated_student, delivery_type, special_instruction, created_at, updated_at)
      VALUES ($1, $2, $3, 2, 0, 'PUBLIC', 'Training Hours: 09:00 - 17:00\nStudent Name 1: Kevin Sanjaya\nStudent 1 (Primary): kevin.sanjaya@bca.co.id\nStudent Name 2: Jessica Wong\nStudent 2: jessica.wong@bca.co.id', NOW(), NOW())
    `, [crypto.randomUUID(), rf103Id, courseId]);
  } else {
    await client.query(`
      UPDATE request_form
      SET status = 'WAITING',
          review_note = NULL,
          form_type = 'REGISTRATION'
      WHERE id = '${rf103Id}'
    `);
    await client.query(`
      UPDATE request_form_course
      SET amount_student = 2,
          allocated_student = 0,
          course_id = '${courseId}',
          delivery_type = 'PUBLIC',
          special_instruction = 'Training Hours: 09:00 - 17:00\nStudent Name 1: Kevin Sanjaya\nStudent 1 (Primary): kevin.sanjaya@bca.co.id\nStudent Name 2: Jessica Wong\nStudent 2: jessica.wong@bca.co.id'
      WHERE request_form_id = '${rf103Id}'
    `);
  }

  console.log('Seeded RF-2026-0102 and RF-2026-0103 as WAITING Registration Forms.');

  // Verification summary
  const trainSummary = await client.query("SELECT class_code, name, status, training_type, expected_students FROM training ORDER BY class_code ASC");
  console.log('\nRemaining trainings in database:');
  for (const t of trainSummary.rows) {
    console.log(`[${t.class_code}] ${t.name} | Status: ${t.status} | Students: ${t.expected_students}`);
  }

  const rfSummary = await client.query("SELECT request_form_number, form_type, status, review_note FROM request_form WHERE status = 'WAITING' ORDER BY request_form_number ASC");
  console.log('\nWaiting registration/request forms:');
  for (const f of rfSummary.rows) {
    console.log(`[${f.request_form_number}] Type: ${f.form_type} | Status: ${f.status}`);
  }

  await client.end();
  console.log('\nCleanup and seeding completed successfully!');
}

main().catch(console.error);
