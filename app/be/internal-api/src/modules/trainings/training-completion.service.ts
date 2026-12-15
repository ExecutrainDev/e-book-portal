import { randomUUID } from "node:crypto";
import { Op, type Transaction } from "sequelize";
import { sequelize } from "../../database/sequelize";
import { Account, Course, Invoice, InvoiceDetail, Participant, Quotation, QuotationOrder, RequestForm, RequestFormCourse, StudentMasterProfile, Training, TrainingSession } from "../../database/models";
import { appendAuditTrail } from "../audit-trail/audit-trail.service";
import { backgroundFailure } from "../monitoring/background-failure";
import { multiplyPrice, rfCompletionReady, scheduledStatus } from "./training-completion.policy";
import { nextInvoiceNumber } from "../invoice/invoice-number.service";

const scaledAmount = (value: string | number) => {
  const [whole, fraction = ""] = String(value).split(".");
  return BigInt(whole) * 10000n + BigInt(fraction.padEnd(4, "0").slice(0, 4));
};

// Lock RF first, just like approval. Concurrent workers and certificate issuance
// therefore share one consistent allocation/status view.
export async function refreshRequestFormCompletion(requestFormId: string, transaction: Transaction, now = new Date()) {
  const form = await RequestForm.findByPk(requestFormId, { transaction, lock: transaction.LOCK.UPDATE });
  if (!form) return null;
  const courses = await RequestFormCourse.findAll({ where: { request_form_id: form.id }, transaction, lock: transaction.LOCK.UPDATE });
  const trainings = await Training.findAll({ where: { request_form_id: form.id }, order: [["id", "ASC"]], transaction, lock: transaction.LOCK.UPDATE });
  const sessions = trainings.length ? await TrainingSession.findAll({ where: { training_id: { [Op.in]: trainings.map(t => t.id) } }, transaction, lock: transaction.LOCK.UPDATE }) : [];
  for (const training of trainings) {
    const next = scheduledStatus(training.status, sessions.filter(s => s.training_id === training.id), now) as Training["status"];
    if (next === training.status) continue;
    const before = training.status;
    await training.update({ status: next }, { transaction });
    await appendAuditTrail({ action: "UPDATE", objectType: "TRAINING", objectId: training.id, before: { status: before }, after: { status: next }, processName: "training-schedule-status" }, null, { transaction });
  }
  const ready = rfCompletionReady(form.status, courses, trainings.map(t => ({ course_id: t.course_id, expected_students: t.expected_students, status: t.status, sessions: sessions.filter(s => s.training_id === t.id) })), now);
  return { form, courses, trainings, sessions, ready };
}

export async function createCompletionInvoice(group: NonNullable<Awaited<ReturnType<typeof refreshRequestFormCompletion>>>, transaction: Transaction) {
  if (!group.ready) return null;
  // Once every batch and session on the RF is complete, generate a draft for
  // Finance. Unquoted drafts use zero-priced line items for Finance to fill in.
  const { form, courses } = group;
  const quotation = form.quotation_id ? await Quotation.findByPk(form.quotation_id, { transaction }) : null;
  if (form.quotation_id && !quotation) throw new Error(`RF ${form.request_form_number}: linked quotation was not found`);
  const publicTraining = group.trainings.some(training => ["PUBLIC", "ONLINE_PUBLIC"].includes(training.training_type));
  const existingInvoices = await Invoice.findAll({ where: { request_form_id: form.id }, attributes: ["id", "account_id"], transaction, lock: transaction.LOCK.UPDATE });
  if (quotation && existingInvoices.length) return existingInvoices[0]; // Quotation-backed RFs retain their existing single invoice.

  const accountParticipantCounts = new Map<string, Map<string, number>>();
  if (publicTraining && !quotation) {
    const participants = await Participant.findAll({ where: { training_id: { [Op.in]: group.trainings.map(training => training.id) } }, attributes: ["training_id", "student_subject"], transaction });
    const subjects = [...new Set(participants.map(participant => participant.student_subject).filter((subject): subject is string => Boolean(subject)))];
    const profiles = subjects.length ? await StudentMasterProfile.findAll({ where: { keycloak_subject: { [Op.in]: subjects } }, attributes: ["keycloak_subject", "account_id"], transaction }) : [];
    const profileAccounts = new Map(profiles.map(profile => [profile.keycloak_subject, profile.account_id]));
    for (const participant of participants) {
      const accountId = participant.student_subject ? profileAccounts.get(participant.student_subject) : null;
      if (!accountId) continue;
      const byTraining = accountParticipantCounts.get(participant.training_id) ?? new Map<string, number>();
      byTraining.set(accountId, (byTraining.get(accountId) ?? 0) + 1);
      accountParticipantCounts.set(participant.training_id, byTraining);
    }
  }

  let accountRows: Array<{ accountId: string; participants: number }>;
  if (publicTraining && !quotation) {
    const counts = new Map<string, number>();
    for (const byTraining of accountParticipantCounts.values()) for (const [accountId, count] of byTraining) counts.set(accountId, (counts.get(accountId) ?? 0) + count);
    if (!counts.size && form.account_id) counts.set(form.account_id, courses.reduce((sum, course) => sum + Number(course.amount_student), 0));
    accountRows = [...counts].map(([accountId, participants]) => ({ accountId, participants }));
  } else {
    if (!form.account_id) throw new Error(`RF ${form.request_form_number}: Account required before creating its invoice`);
    accountRows = [{ accountId: form.account_id, participants: courses.reduce((sum, course) => sum + Number(course.amount_student), 0) }];
  }
  const existingAccountIds = new Set(existingInvoices.map(invoice => invoice.account_id));
  accountRows = accountRows.filter(row => !existingAccountIds.has(row.accountId));
  if (!accountRows.length) return existingInvoices[0] ?? null;

  const accountIds = [...new Set(accountRows.map(row => row.accountId))];
  const accountRecords = await Account.findAll({ where: { id: { [Op.in]: accountIds } }, transaction });
  const accountsById = new Map(accountRecords.map(account => [account.id, account]));
  for (const row of accountRows) if (!accountsById.has(row.accountId)) throw new Error(`RF ${form.request_form_number}: Account ${row.accountId} was not found`);

  const linesByAccount = new Map<string, Array<{ id: string; request_form_id: string; training_id: string | null; participant_id: null; description: string; quantity: number; unit_price: string; amount: string }>>();
  for (const row of accountRows) linesByAccount.set(row.accountId, []);
  if (quotation) {
    if (quotation.status !== "APPROVED") throw new Error(`RF ${form.request_form_number}: linked quotation is not approved`);
    for (const course of courses) {
      let unitPrice = course.invoice_unit_price;
      let quantity = course.invoice_quantity;
      if (unitPrice == null || quantity == null) {
        const order = course.course_id ? await QuotationOrder.findOne({ where: { quotation_id: quotation.id, course_id: course.course_id }, transaction }) : null;
        if (!order) throw new Error(`RF ${form.request_form_number}: approved quotation price is unavailable for ${course.proposed_course_name ?? course.course_id ?? "a course"}; invoice was not created`);
        unitPrice ??= order.price;
        quantity ??= course.amount_student;
        await course.update({ invoice_unit_price: unitPrice, invoice_quantity: quantity }, { transaction });
      }
      const master = course.course_id ? await Course.findByPk(course.course_id, { transaction }) : null;
      for (const training of group.trainings.filter(item => item.course_id === course.course_id)) {
        const trainingQuantity = Number(training.expected_students ?? 0);
        if (trainingQuantity < 1) continue;
        linesByAccount.get(accountRows[0].accountId)!.push({ id: randomUUID(), request_form_id: form.id, training_id: training.id, participant_id: null,
          description: `${training.class_code} - ${training.name} - ${form.request_form_number} - ${master?.name ?? course.proposed_course_name ?? form.training_title}`.slice(0, 255),
          quantity: trainingQuantity, unit_price: String(unitPrice), amount: multiplyPrice(unitPrice, trainingQuantity) });
      }
    }
  } else {
    const masterCourses = await Course.findAll({ where: { id: { [Op.in]: [...new Set(courses.map(course => course.course_id).filter((id): id is string => Boolean(id)))] } }, transaction });
    const courseNames = new Map(masterCourses.map(course => [course.id, course.name]));
    for (const row of accountRows) {
      const lines = linesByAccount.get(row.accountId)!;
      for (const training of group.trainings) {
        const participantCount = publicTraining
          ? accountParticipantCounts.get(training.id)?.get(row.accountId) ?? (accountRows.length === 1 ? Number(training.expected_students ?? 0) : 0)
          : Number(training.expected_students ?? 0);
        if (participantCount < 1) continue;
        const course = courses.find(item => item.course_id === training.course_id);
        const courseName = (training.course_id ? courseNames.get(training.course_id) : null) ?? course?.proposed_course_name ?? form.training_title;
        const prefix = `${training.class_code} - ${training.name} - ${form.request_form_number} - ${courseName}`;
        if (!publicTraining) {
          const baseFee = String(training.base_fee ?? "0");
          if (Number(baseFee) > 0) lines.push({ id: randomUUID(), request_form_id: form.id, training_id: training.id, participant_id: null, description: `${prefix} - Base Fee`.slice(0, 255), quantity: 1, unit_price: baseFee, amount: baseFee });
          lines.push({ id: randomUUID(), request_form_id: form.id, training_id: training.id, participant_id: null, description: `${prefix} - Additional cost (${participantCount} pax)`.slice(0, 255), quantity: participantCount, unit_price: "0", amount: "0" });
        } else {
          lines.push({ id: randomUUID(), request_form_id: form.id, training_id: training.id, participant_id: null, description: `${prefix} - ${participantCount} pax`.slice(0, 255), quantity: participantCount, unit_price: "0", amount: "0" });
        }
      }
    }
  }
  if (!accountRows.length) throw new Error(`RF ${form.request_form_number}: no Account could be determined for its invoice`);

  const created = [];
  for (const row of accountRows) {
    const account = accountsById.get(row.accountId)!;
    const lines = linesByAccount.get(row.accountId)!;
    const totalScaled = lines.reduce((sum, line) => sum + scaledAmount(line.amount), 0n);
    const total = `${totalScaled / 10000n}.${String(totalScaled % 10000n).padStart(4, "0")}`;
    const invoice = await Invoice.create({ id: randomUUID(), invoice_number: await nextInvoiceNumber(transaction), invoice_type: publicTraining ? "PUBLIC" : "PRIVATE", account_id: account.id, request_form_id: form.id, created_by_subject: null, sales_subject: form.created_by_subject,
      bill_to_name: account.name.slice(0, 150), bill_to_address: account.address?.slice(0, 255) ?? null, description: `Request Form ${form.request_form_number}`,
      subtotal: total, grand_total: total, status: "DRAFT", due_date: null, publish_date: null }, { transaction });
    await InvoiceDetail.bulkCreate(lines.map(line => ({ ...line, invoice_id: invoice.id })), { transaction });
    await appendAuditTrail({ action: "CREATE", objectType: "INVOICE", objectId: invoice.id, after: { request_form_id: form.id, account_id: account.id, status: "DRAFT", grand_total: total, quotation_backed: Boolean(quotation) }, processName: "all-rf-trainings-completed" }, null, { transaction });
    created.push(invoice);
  }
  return created;
}

export async function processTrainingCompletion(now = new Date()) {
  // Refresh every scheduled/running class independently of its Request Form.
  // This keeps old or non-standard RF records from leaving a Training stuck
  // in ONGOING after its final session has ended.
  const scheduledTrainings = await Training.findAll({
    where: { status: { [Op.in]: ["SCHEDULED", "ONGOING"] } },
    attributes: ["id"],
    order: [["id", "ASC"]],
  });
  const failures: Error[] = [];
  for (const row of scheduledTrainings) {
    try {
      await sequelize.transaction(async (transaction) => {
        const training = await Training.findByPk(row.id, { transaction, lock: transaction.LOCK.UPDATE });
        if (!training) return;
        const sessions = await TrainingSession.findAll({
          where: { training_id: training.id },
          attributes: ["id", "training_id", "starts_at", "ends_at"],
          transaction,
        });
        const next = scheduledStatus(training.status, sessions, now) as Training["status"];
        if (next === training.status) return;
        const before = training.status;
        await training.update({ status: next }, { transaction });
        await appendAuditTrail({
          action: "UPDATE",
          objectType: "TRAINING",
          objectId: training.id,
          before: { status: before },
          after: { status: next },
          processName: "training-schedule-status",
        }, null, { transaction });
      });
    } catch (error) {
      failures.push(error instanceof Error ? error : new Error(String(error)));
    }
  }

  // Include completed RFs for catch-up after downtime or a previously failed invoice.
  const forms = await RequestForm.findAll({ where: { status: { [Op.in]: ["WAITING", "APPROVED"] } }, attributes: ["id"], order: [["id", "ASC"]] });
  for (const form of forms) {
    try {
      // Status transitions must persist even when financial data needs correction.
      await sequelize.transaction(t => refreshRequestFormCompletion(form.id, t, now));
      await sequelize.transaction(async t => {
        const group = await refreshRequestFormCompletion(form.id, t, now);
        if (group) await createCompletionInvoice(group, t);
      });
    } catch (error) { failures.push(error instanceof Error ? error : new Error(String(error))); }
  }
  if (failures.length) throw new AggregateError(failures, failures.map(e => e.message).join("; "));
}

export function startTrainingCompletionWorker() {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try { await processTrainingCompletion(); backgroundFailure.clear("training-completion"); }
    catch (error) { backgroundFailure.record("training-completion", error); }
    finally { running = false; }
  };
  void run();
  const timer = setInterval(() => void run(), 30_000);
  timer.unref();
  return () => clearInterval(timer);
}
