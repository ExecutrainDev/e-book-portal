// Explicitly run against a migrated local database. All fixtures and effects roll back.
const assert = require("node:assert/strict");
const test = require("node:test");
const { randomUUID } = require("node:crypto");
process.env.NODE_ENV = "test";
const { sequelize } = require("../dist/database/sequelize");
const m = require("../dist/database/models");
const { refreshRequestFormCompletion, createCompletionInvoice } = require("../dist/modules/trainings/training-completion.service");
const { certificateTrainingDetail, issueCertificates, certificatePdf } = require("../dist/modules/certificates/certificates.service");

test("split RF lifecycle, single invoice, certificate evidence, retry and immutable PDF snapshot", async () => {
  const transaction = await sequelize.transaction();
  const options = { transaction };
  try {
    const suffix = randomUUID().slice(0, 8);
    const industry = await m.Industry.create({ industry_code: `T-${suffix}`, name: `ST34 ${suffix}` }, options);
    const account = await m.Account.create({ account_code: `T-${suffix}`, name: "ST34 Test Account", industry_id: industry.id, account_type: "CORPORATE" }, options);
    const category = await m.CourseCategory.create({ category_code: `T-${suffix}`, name: `ST34 ${suffix}` }, options);
    const course = await m.Course.create({ name: `ST34 Test Course ${suffix}`, course_code: `T-${suffix}`, category_id: category.id, duration_minutes: 480, level: "BEGINNER" }, options);
    const form = await m.RequestForm.create({ request_form_number: `T-ST34-${suffix}`, account_id: account.id, status: "APPROVED" }, options);
    await m.RequestFormCourse.create({ request_form_id: form.id, course_id: course.id, delivery_type: "PRIVATE", service_type: "STANDARD", amount_student: 4, allocated_student: 4,
      invoice_unit_price: "123.4567", invoice_quantity: 4, language: "Indonesian", room_services: "NONE", location_type: "ONLINE" }, options);
    const trainings = [];
    const allSessions = [];
    for (let batch = 0; batch < 2; batch++) {
      const t = await m.Training.create({ account_id: account.id, course_id: course.id, request_form_id: form.id, name: `ST34 batch ${batch}`, class_code: `E00${batch + 1}`, class_code_year: 9998, expected_students: 2, training_type: "PRIVATE", status: "SCHEDULED" }, options);
      trainings.push(t);
      const sessions = [];
      for (const [index, day] of [13, 16].entries()) sessions.push(await m.TrainingSession.create({ training_id: t.id, session_number: index + 1,
        starts_at: new Date(`2026-11-${day}T09:00:00+07:00`), ends_at: new Date(`2026-11-${day}T${batch ? "17" : "16"}:00:00+07:00`) }, options));
      allSessions.push(sessions);
    }
    const participants = [];
    for (let i = 0; i < 2; i++) {
      const subject = randomUUID();
      await m.StudentMasterProfile.create({ keycloak_subject: subject, account_id: account.id, name: `Student ${i}`, email: `${suffix}-${i}@example.test` }, options);
      participants.push(await m.Participant.create({ training_id: trainings[0].id, student_subject: subject, full_name: `Student ${i}` }, options));
    }
    const template = await m.CertificateTemplate.create({ template_name: "Integration Template", series_format: `TEST-${suffix}-{YYYY}-{seq4}`, signature: "Training Director" }, options);
    const alias = await m.CertificateCourseAlias.create({ course_id: course.id, alias_name: "Certificate Course Name" }, options);
    const assessments = [];
    for (const session of allSessions[0]) {
      for (const p of participants) await m.Attendance.create({ participant_id: p.id, session_id: session.id, status: "PRESENT" }, options);
      for (const kind of ["PRE_TEST", "POST_TEST"]) assessments.push(await m.TrainingAssessment.create({ training_id: trainings[0].id, session_id: session.id, kind, title: kind, questions: [{ id: randomUUID(), prompt: "Question", choices: ["A", "B"] }] }, options));
    }
    const beforeFinish = new Date("2026-11-16T16:30:00+07:00");
    let group = await refreshRequestFormCompletion(form.id, transaction, beforeFinish);
    assert.deepEqual(group.trainings.map(t => t.status).sort(), ["COMPLETED", "ONGOING"]);
    assert.equal(group.ready, false);
    assert.equal(await createCompletionInvoice(group, transaction), null);
    await assert.rejects(issueCertificates(trainings[0].id, template.id, transaction, beforeFinish), /All Training batches/);
    const afterFinish = new Date("2026-11-16T17:00:00+07:00");
    group = await refreshRequestFormCompletion(form.id, transaction, afterFinish);
    assert.equal(group.ready, true);
    const invoice = await createCompletionInvoice(group, transaction);
    assert.equal(invoice.status, "DRAFT");
    assert.equal(invoice.grand_total, "493.8268");
    assert.equal((await createCompletionInvoice(group, transaction)).id, invoice.id);
    assert.equal(await m.Invoice.count({ where: { request_form_id: form.id }, transaction }), 1);
    assert.equal(await m.InvoiceDetail.count({ where: { invoice_id: invoice.id }, transaction }), 1);
    await assert.rejects(issueCertificates(trainings[0].id, template.id, transaction, afterFinish), /No participant meets/);
    for (const a of assessments) await m.TrainingAssessmentSubmission.create({ assessment_id: a.id, participant_id: participants[0].id, submitted_at: beforeFinish }, options);
    await assert.rejects(issueCertificates(trainings[0].id, template.id, transaction, afterFinish), /student evaluation/);
    await m.Evaluation.create({ participant_id: participants[0].id, training_id: trainings[0].id, score: 4.5, comment: "Completed" }, options);
    const eligibility = await certificateTrainingDetail(trainings[0].id, transaction, afterFinish);
    assert.equal(eligibility.participants.filter(p => p.eligible).length, 1);
    const issued = await issueCertificates(trainings[0].id, template.id, transaction, afterFinish);
    assert.equal(issued.created.length, 1); assert.equal(issued.skipped.length, 1);
    assert.match(issued.created[0].serial_number, new RegExp(`^TEST-${suffix}-2026-\\d{4}$`));
    const repeated = await issueCertificates(trainings[0].id, template.id, transaction, afterFinish);
    assert.equal(repeated.created.length, 0); assert.equal(repeated.alreadyIssued, 1);
    await alias.update({ alias_name: "Renamed later" }, options);
    await template.update({ signature: "Another director" }, options);
    const saved = await m.Certificate.findByPk(issued.created[0].id, options);
    assert.equal(saved.snapshot.courseName, course.name);
    assert.equal(saved.snapshot.printedCourseName, "Certificate Course Name");
    assert.equal(saved.snapshot.designKey, "EXECUTRAIN");
    assert.equal(saved.snapshot.signee, "Training Director");
    assert.equal(saved.snapshot.accountName, account.name);
    const pdf = await certificatePdf(saved.snapshot);
    assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
    assert.ok(pdf.length > 1000);
  } finally { await transaction.rollback(); await sequelize.close(); }
});
