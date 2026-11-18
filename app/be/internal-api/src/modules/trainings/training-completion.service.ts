import { randomUUID } from "node:crypto";
import { Op, type Transaction } from "sequelize";
import { sequelize } from "../../database/sequelize";
import { Account, Course, Invoice, InvoiceDetail, Quotation, QuotationOrder, RequestForm, RequestFormCourse, Training, TrainingSession } from "../../database/models";
import { appendAuditTrail } from "../audit-trail/audit-trail.service";
import { backgroundFailure } from "../monitoring/background-failure";
import { multiplyPrice, rfCompletionReady, scheduledStatus } from "./training-completion.policy";
import { nextInvoiceNumber } from "../invoice/invoice-number.service";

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
  const existing = await Invoice.findOne({ where: { request_form_id: group.form.id }, transaction });
  if (existing) return existing; // Historical invoices and retries never create another bill.
  const { form, courses } = group;
  // Quotation-less RF invoices are created by Finance after reviewing the
  // completed batches and entering the agreed price in the Finance workspace.
  if (!form.quotation_id) return null;
  const account = form.account_id ? await Account.findByPk(form.account_id, { transaction }) : null;
  if (!account) throw new Error(`RF ${form.request_form_number}: Account required before creating its invoice`);
  const quotation = form.quotation_id ? await Quotation.findByPk(form.quotation_id, { transaction }) : null;
  const lines = [];
  for (const course of courses) {
    let unitPrice = course.invoice_unit_price;
    let quantity = course.invoice_quantity;
    if (unitPrice == null || quantity == null) {
      const order = quotation && course.course_id
        ? await QuotationOrder.findOne({ where: { quotation_id: quotation.id, course_id: course.course_id }, transaction })
        : null;
      if (!quotation || quotation.status !== "APPROVED" || !order) {
        throw new Error(`RF ${form.request_form_number}: approved quotation price is unavailable for ${course.proposed_course_name ?? course.course_id ?? "a course"}; invoice was not created`);
      }
      unitPrice ??= order.price;
      quantity ??= course.amount_student;
      await course.update({ invoice_unit_price: unitPrice, invoice_quantity: quantity }, { transaction });
    }
    const master = course.course_id ? await Course.findByPk(course.course_id, { transaction }) : null;
    const courseTrainings = group.trainings.filter((training) => training.course_id === course.course_id);
    for (const training of courseTrainings) {
      const trainingQuantity = Number(training.expected_students ?? 0);
      if (trainingQuantity < 1) continue;
      lines.push({ id: randomUUID(), request_form_id: form.id, training_id: training.id, participant_id: null,
        description: `${training.class_code} - ${training.name} - ${form.request_form_number} - ${master?.name ?? course.proposed_course_name ?? form.training_title}`.slice(0, 255),
        quantity: trainingQuantity, unit_price: unitPrice, amount: multiplyPrice(unitPrice, trainingQuantity) });
    }
  }
  const totalScaled = lines.reduce((sum, line) => sum + BigInt(line.amount.replace(".", "")), 0n);
  const total = multiplyPrice(`${totalScaled / 10000n}.${String(totalScaled % 10000n).padStart(4, "0")}`, 1);
  const invoice = await Invoice.create({ id: randomUUID(), invoice_number: await nextInvoiceNumber(transaction), invoice_type: group.trainings.some((training) => ["PUBLIC", "ONLINE_PUBLIC"].includes(training.training_type)) ? "PUBLIC" : "PRIVATE", account_id: account.id, request_form_id: form.id, created_by_subject: null, sales_subject: form.created_by_subject,
    bill_to_name: account.name.slice(0, 150), bill_to_address: account.address?.slice(0, 255) ?? null, description: `Request Form ${form.request_form_number}`,
    subtotal: total, grand_total: total, status: "DRAFT", due_date: null, publish_date: null }, { transaction });
  await InvoiceDetail.bulkCreate(lines.map(line => ({ ...line, invoice_id: invoice.id })), { transaction });
  await appendAuditTrail({ action: "CREATE", objectType: "INVOICE", objectId: invoice.id, after: { request_form_id: form.id, status: "DRAFT", grand_total: total }, processName: "all-rf-trainings-completed" }, null, { transaction });
  return invoice;
}

export async function processTrainingCompletion(now = new Date()) {
  // Include completed RFs for catch-up after downtime or a previously failed invoice.
  const forms = await RequestForm.findAll({ where: { status: { [Op.in]: ["WAITING", "APPROVED"] } }, attributes: ["id"], order: [["id", "ASC"]] });
  const failures: Error[] = [];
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
