import { randomUUID } from "node:crypto";
import { v2 as cloudinary } from "cloudinary";
import { Op } from "sequelize";
import Joi from "joi";
import { Router } from "express";
import { ACCESS_ACTIONS, ROLES } from "@mis/shared-types";
import { env } from "../../config/env";
import { sequelize } from "../../database/sequelize";
import { Account, Course, InAppNotification, Invoice, InvoiceAttachment, InvoiceDetail, Participant, RequestForm, RequestFormCourse, StudentMasterProfile, Training, TrainingSession } from "../../database/models";
import { AppError } from "../../errors/app-error";
import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";
import { validateBody } from "../../utils/joi-validation";
import { appendRequestAuditTrail } from "../audit-trail/audit-trail.service";
import { INVOICE_PUBLISHED_IN_APP_TRIGGER, renderInAppNotification } from "../notifications/notification-template.service";
import { multiplyPrice } from "../trainings/training-completion.policy";
import { nextInvoiceNumber } from "./invoice-number.service";

export const invoicesRouter = Router();
const financePermission = (action: typeof ACCESS_ACTIONS[keyof typeof ACCESS_ACTIONS]) => ({ roles: [ROLES.FINANCE], resourceGroup: "INVOICE" as const, action });
const viewPermission = { roles: [ROLES.FINANCE, ROLES.SALES], resourceGroup: "INVOICE" as const, action: ACCESS_ACTIONS.VIEW };
const allowedReminderDays = [3, 7, 14, 30];
const allowedExtensions: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};
const scaled = (value: string | number) => {
  const raw = String(value);
  if (!/^\d{1,15}(?:\.\d{1,4})?$/.test(raw)) throw new AppError(400, "Invoice prices must be non-negative numbers with up to four decimal places");
  const [whole, fraction = ""] = raw.split(".");
  return BigInt(whole) * 10000n + BigInt(fraction.padEnd(4, "0"));
};
const money = (value: bigint) => `${value / 10000n}.${String(value % 10000n).padStart(4, "0")}`;
const sumAmounts = (values: Array<string | number>) => money(values.reduce((sum, value) => sum + scaled(value), 0n));
function configureCloudinary() {
  if (!env.cloudinaryConfigured) throw new AppError(503, "Invoice attachment storage is not configured");
  cloudinary.config({ cloud_name: env.cloudinaryCloudName, api_key: env.cloudinaryApiKey, api_secret: env.cloudinaryApiSecret, secure: true });
}
function attachmentUrl(publicId: string, extension: string) {
  configureCloudinary();
  return cloudinary.utils.private_download_url(publicId, extension, { resource_type: "raw", type: "authenticated", expires_at: Math.floor(Date.now() / 1000) + 300 });
}
function reminderDays(value: unknown): number[] {
  if (!Array.isArray(value) || value.some((day) => !allowedReminderDays.includes(day)) || new Set(value).size !== value.length) throw new AppError(400, "Reminder days must be selected from 3, 7, 14, or 30 days");
  return [...value].sort((a, b) => a - b);
}
function assertDueDate(value: string) {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) throw new AppError(400, "Enter a valid due date");
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const today = `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}-${parts.find((part) => part.type === "day")?.value}`;
  if (value < today) throw new AppError(400, "Due date cannot be in the past");
}
async function invoiceRows(actorRole: string, subject: string) {
  const where = actorRole === ROLES.SALES ? { status: { [Op.in]: ["PUBLISHED", "PAID"] }, sales_subject: subject } : {};
  return Invoice.findAll({ where, include: [
    { model: Account, as: "account", attributes: ["id", "name"], required: false },
    { model: RequestForm, as: "requestForm", attributes: ["id", "request_form_number", "training_title"], required: false },
    { model: InvoiceDetail, as: "details", attributes: ["id", "training_id", "description", "quantity", "unit_price", "amount"], required: false },
    { model: InvoiceAttachment, as: "attachments", attributes: ["id", "file_name", "file_size", "file_format", "cloudinary_public_id"], required: false },
  ], order: [["created_at", "DESC"]] });
}
function invoiceJson(invoice: Invoice) {
  const item = invoice.toJSON() as Record<string, any>;
  const details = (item.details ?? []).map((detail: Record<string, any>) => ({ id: detail.id, trainingId: detail.training_id, description: detail.description, quantity: detail.quantity, unitPrice: detail.unit_price, amount: detail.amount }));
  const attachments = (item.attachments ?? []).map((file: Record<string, any>) => ({ id: file.id, fileName: file.file_name, fileSize: file.file_size, fileFormat: file.file_format, downloadUrl: attachmentUrl(file.cloudinary_public_id, file.file_format) }));
  return { id: item.id, invoiceNumber: item.invoice_number ?? `DRAFT-${String(item.id).slice(0, 8).toUpperCase()}`, invoiceType: item.invoice_type ?? "PRIVATE", requestFormId: item.request_form_id, requestFormNumber: item.requestForm?.request_form_number ?? null, description: item.description, accountId: item.account_id, accountName: item.account?.name ?? item.bill_to_name, billToName: item.bill_to_name, billToAddress: item.bill_to_address, subtotal: item.subtotal, grandTotal: item.grand_total, status: item.status, dueDate: item.due_date, reminderDays: item.reminder_days ?? [], publishedAt: item.publish_date, createdAt: item.created_at, details, attachments };
}

async function participantCounts(trainings: Training[]) {
  const participantRows = trainings.length ? await Participant.findAll({ where: { training_id: { [Op.in]: trainings.map((training) => training.id) } }, attributes: ["training_id", "student_subject", "full_name"] }) : [];
  const subjects = [...new Set(participantRows.map((row) => row.student_subject).filter((value): value is string => Boolean(value)))];
  const profiles = subjects.length ? await StudentMasterProfile.findAll({ where: { keycloak_subject: { [Op.in]: subjects } }, attributes: ["keycloak_subject", "account_id"] }) : [];
  const profileAccounts = new Map(profiles.map((profile) => [profile.keycloak_subject, profile.account_id]));
  const result = new Map<string, Map<string, number>>();
  for (const participant of participantRows) {
    const accountId = participant.student_subject ? profileAccounts.get(participant.student_subject) : null;
    if (!accountId) continue;
    const byAccount = result.get(participant.training_id) ?? new Map<string, number>();
    byAccount.set(accountId, (byAccount.get(accountId) ?? 0) + 1);
    result.set(participant.training_id, byAccount);
  }
  return result;
}

async function completedTrainingGroups() {
  const forms = await RequestForm.findAll({ where: { status: "APPROVED" }, order: [["approved_at", "ASC"]] });
  const result = [];
  for (const form of forms) {
    if (!form.account_id) continue;
    const [courses, trainings] = await Promise.all([
      RequestFormCourse.findAll({ where: { request_form_id: form.id } }),
      Training.findAll({ where: { request_form_id: form.id }, order: [["created_at", "ASC"]] }),
    ]);
    if (courses.length !== 1 || !trainings.length || trainings.some((training) => training.status !== "COMPLETED")) continue;
    const course = courses[0];
    if (Number(course.allocated_student) !== Number(course.amount_student) || trainings.reduce((sum, training) => sum + Number(training.expected_students ?? 0), 0) !== Number(course.amount_student)) continue;
    const sessions = await TrainingSession.findAll({ where: { training_id: { [Op.in]: trainings.map((training) => training.id) } }, order: [["starts_at", "ASC"]] });
    if (!sessions.length || sessions.some((session) => new Date(session.ends_at).getTime() > Date.now())) continue;
    const account = await Account.findByPk(form.account_id, { attributes: ["id", "name", "address"] });
    const courseRecord = course.course_id ? await Course.findByPk(course.course_id, { attributes: ["name"] }) : null;
    if (!account) continue;
    const invoiceRows = await Invoice.findAll({ where: { request_form_id: form.id }, attributes: ["account_id"] });
    const billedAccounts = new Set(invoiceRows.map((invoice) => invoice.account_id));
    const counts = await participantCounts(trainings);
    const trainingItems = trainings.map((training) => ({ id: training.id, name: training.name, classCode: training.class_code, trainingType: training.training_type, expectedStudents: Number(training.expected_students ?? 0), baseFee: String(training.base_fee ?? "0"), dates: sessions.filter((session) => session.training_id === training.id).map((session) => session.starts_at), participantAccounts: [...(counts.get(training.id) ?? new Map())].map(([accountId, count]) => ({ accountId, count })) }));
    const publicTraining = trainings.some((training) => ["PUBLIC", "ONLINE_PUBLIC"].includes(training.training_type));
    let accountRows: Array<{ id: string; name: string; address: string | null; participants: number }>;
    if (publicTraining) {
      const accountIds = new Set<string>();
      for (const accountMap of counts.values()) for (const id of accountMap.keys()) accountIds.add(id);
      if (!accountIds.size) accountIds.add(account.id);
      const accountRowsRaw = await Account.findAll({ where: { id: { [Op.in]: [...accountIds] } }, attributes: ["id", "name", "address"] });
      accountRows = accountRowsRaw.map((row) => ({ id: row.id, name: row.name, address: row.address, participants: [...counts.values()].reduce((total, accountMap) => total + (accountMap.get(row.id) ?? 0), 0) })).filter((row) => row.participants > 0);
      if (!accountRows.length) accountRows = [{ id: account.id, name: account.name, address: account.address, participants: Number(course.amount_student) }];
    } else accountRows = [{ id: account.id, name: account.name, address: account.address, participants: Number(course.amount_student) }];
    accountRows = accountRows.filter((row) => !billedAccounts.has(row.id));
    if (!accountRows.length) continue;
    result.push({ id: trainings[0].id, requestFormId: form.id, requestFormNumber: form.request_form_number, title: form.training_title, courseName: courseRecord?.name ?? course.proposed_course_name ?? form.training_title ?? "Training", trainingType: publicTraining ? "PUBLIC" : "PRIVATE", accountId: account.id, accountName: account.name, pax: Number(course.amount_student), trainings: trainingItems, accounts: accountRows, dates: [...new Set(sessions.map((session) => session.starts_at.toISOString().slice(0, 10)))], dueDate: null });
  }
  return result;
}

const pageSize = 25;
invoicesRouter.get("/options", authorizedBusinessHandler(financePermission(ACCESS_ACTIONS.VIEW), async (_auth, _req, res) => res.json({ trainings: await completedTrainingGroups() })));
invoicesRouter.get("/", authorizedBusinessHandler(viewPermission, async (auth, req, res) => {
  const all = await invoiceRows(auth.activeRole, auth.userId);
  const query = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
  const status = typeof req.query.status === "string" ? req.query.status.toUpperCase() : "ALL";
  const type = typeof req.query.type === "string" ? req.query.type.toUpperCase() : "ALL";
  const selectedDate = typeof req.query.dueDate === "string" ? req.query.dueDate : "";
  const items = all.map(invoiceJson).filter((item) => (!query || [item.invoiceNumber, item.requestFormNumber, item.accountName, item.description].some((value) => String(value ?? "").toLowerCase().includes(query))) && (status === "ALL" || item.status === status) && (type === "ALL" || item.invoiceType === type) && (!selectedDate || item.dueDate === selectedDate));
  const page = Math.max(1, Number(req.query.page) || 1);
  const eligibleTrainings = auth.activeRole === ROLES.FINANCE ? await completedTrainingGroups() : [];
  const stats = { drafts: all.filter((invoice) => invoice.status === "DRAFT").length, published: all.filter((invoice) => invoice.status === "PUBLISHED").length, paid: all.filter((invoice) => invoice.status === "PAID").length, draftValue: all.filter((invoice) => invoice.status === "DRAFT").reduce((sum, invoice) => sum + Number(invoice.grand_total), 0) };
  return res.json({ items: items.slice((page - 1) * pageSize, page * pageSize), page, pageSize, total: items.length, eligibleTrainings, stats });
}));

const dateSchema = Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required();
const priceSchema = Joi.string().pattern(/^\d{1,15}(?:\.\d{1,4})?$/).required();
const draftSchema = Joi.object({ trainingId: Joi.string().guid().required(), dueDate: dateSchema, reminderDays: Joi.array().items(Joi.number().valid(...allowedReminderDays)).unique().required(), additionalCostPerParticipant: priceSchema.optional(), accountPrices: Joi.array().items(Joi.object({ accountId: Joi.string().guid().required(), unitPrice: priceSchema }).unknown(false)).optional(), description: Joi.string().trim().max(255).allow("").optional() }).unknown(false);

invoicesRouter.post("/drafts", authorizedBusinessHandler(financePermission(ACCESS_ACTIONS.CREATE), async (auth, req, res) => {
  const body = validateBody<{ trainingId: string; dueDate: string; reminderDays: number[]; additionalCostPerParticipant?: string; accountPrices?: Array<{ accountId: string; unitPrice: string }>; description?: string }>(draftSchema, req.body);
  const trainingId = body.trainingId;
  assertDueDate(body.dueDate);
  const result = await sequelize.transaction(async (transaction) => {
    const selected = await Training.findByPk(trainingId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!selected || !selected.request_form_id) throw new AppError(404, "Completed Training not found");
    const form = await RequestForm.findByPk(selected.request_form_id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!form || form.status !== "APPROVED") throw new AppError(409, "Training does not belong to an approved Request Form");
    const trainings = await Training.findAll({ where: { request_form_id: form.id }, order: [["created_at", "ASC"]], transaction, lock: transaction.LOCK.UPDATE });
    if (!trainings.length || trainings.some((training) => training.status !== "COMPLETED")) throw new AppError(409, "Every Training batch from this Request Form must be completed before drafting its invoice");
    const sessions = await TrainingSession.findAll({ where: { training_id: { [Op.in]: trainings.map((training) => training.id) } }, transaction, lock: transaction.LOCK.UPDATE });
    if (!sessions.length || sessions.some((session) => new Date(session.ends_at).getTime() > Date.now())) throw new AppError(409, "Every Training session must have finished before drafting its invoice");
    const courses = await RequestFormCourse.findAll({ where: { request_form_id: form.id }, transaction });
    if (courses.length !== 1 || Number(courses[0].allocated_student) !== Number(courses[0].amount_student) || trainings.reduce((total, training) => total + Number(training.expected_students ?? 0), 0) !== Number(courses[0].amount_student)) throw new AppError(409, "Every requested participant must be allocated to a Training batch");
    const isPublic = trainings.some((training) => ["PUBLIC", "ONLINE_PUBLIC"].includes(training.training_type));
    const counts = await participantCounts(trainings);
    let accountRows: Array<{ id: string; count: number }>;
    if (isPublic) {
      const aggregated = new Map<string, number>();
      for (const byAccount of counts.values()) for (const [accountId, count] of byAccount) aggregated.set(accountId, (aggregated.get(accountId) ?? 0) + count);
      if (!aggregated.size && form.account_id) aggregated.set(form.account_id, Number(courses[0].amount_student));
      accountRows = [...aggregated].map(([id, count]) => ({ id, count }));
      if (!body.accountPrices || body.accountPrices.length !== accountRows.length || new Set(body.accountPrices.map((row) => row.accountId)).size !== body.accountPrices.length || accountRows.some((row) => !body.accountPrices!.some((price) => price.accountId === row.id))) throw new AppError(400, "Enter a participant price for each Account in this Public Training");
    } else {
      if (!form.account_id) throw new AppError(409, "Request Form Account is required");
      accountRows = [{ id: form.account_id, count: Number(courses[0].amount_student) }];
      if (body.additionalCostPerParticipant === undefined) throw new AppError(400, "Enter the additional cost per participant");
    }
    const created = [];
    for (const accountRow of accountRows) {
      const existing = await Invoice.findOne({ where: { request_form_id: form.id, account_id: accountRow.id }, transaction, lock: transaction.LOCK.UPDATE });
      if (existing) throw new AppError(409, `An invoice already exists for ${form.request_form_number} and this Account`);
      const account = await Account.findByPk(accountRow.id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!account) throw new AppError(409, "A participant Account could not be found");
      const details: Array<{ trainingId: string | null; description: string; quantity: number; unitPrice: string; amount: string }> = [];
      if (isPublic) {
        const price = body.accountPrices!.find((row) => row.accountId === account.id)!.unitPrice;
        for (const training of trainings) {
          const quantity = counts.get(training.id)?.get(account.id) ?? 0;
          if (!quantity) continue;
          const amount = multiplyPrice(price, quantity);
          details.push({ trainingId: training.id, description: `${training.class_code} · ${training.name} · ${form.request_form_number}`, quantity, unitPrice: price, amount });
        }
      } else {
        const addOnPrice = body.additionalCostPerParticipant!;
        for (const training of trainings) {
          const base = String(training.base_fee ?? "0");
          const participants = Number(training.expected_students ?? 0);
          const addOnAmount = multiplyPrice(addOnPrice, participants);
          if (scaled(base) > 0n) details.push({ trainingId: training.id, description: `${training.class_code} · ${training.name} · Base Fee`, quantity: 1, unitPrice: base, amount: base });
          details.push({ trainingId: training.id, description: `${training.class_code} · ${training.name} · Additional cost (${participants} pax)`, quantity: participants, unitPrice: addOnPrice, amount: addOnAmount });
        }
      }
      const subtotal = sumAmounts(details.map((detail) => detail.amount));
      const invoice = await Invoice.create({ id: randomUUID(), invoice_number: await nextInvoiceNumber(transaction), invoice_type: isPublic ? "PUBLIC" : "PRIVATE", account_id: account.id, request_form_id: form.id, created_by_subject: auth.userId, sales_subject: form.created_by_subject, bill_to_name: account.name.slice(0, 150), bill_to_address: account.address?.slice(0, 255) ?? null, description: body.description?.trim() || `Request Form ${form.request_form_number}`, subtotal, grand_total: subtotal, reminder_days: body.reminderDays, status: "DRAFT", due_date: body.dueDate, publish_date: null }, { transaction });
      await InvoiceDetail.bulkCreate(details.map((detail) => ({ id: randomUUID(), invoice_id: invoice.id, request_form_id: form.id, training_id: detail.trainingId, participant_id: null, description: detail.description.slice(0, 255), quantity: detail.quantity, unit_price: detail.unitPrice, amount: detail.amount })), { transaction });
      await appendRequestAuditTrail(req, { action: "CREATE", objectType: "INVOICE", objectId: invoice.id, after: { invoice_number: invoice.invoice_number, request_form_id: form.id, request_form_number: form.request_form_number, account_id: account.id, total: subtotal, detail_training_ids: [...new Set(details.map((detail) => detail.trainingId).filter(Boolean))] }, processName: "finance-create-training-invoice" }, transaction);
      created.push(invoice);
    }
    return created;
  });
  res.status(201).json({ items: result.map((invoice) => ({ id: invoice.id, invoiceNumber: invoice.invoice_number, requestFormId: invoice.request_form_id, grandTotal: invoice.grand_total, status: invoice.status })) });
}));

invoicesRouter.get("/:id", authorizedBusinessHandler(viewPermission, async (auth, req, res) => {
  const invoice = await Invoice.findByPk(req.params.id, { include: [
    { model: Account, as: "account", attributes: ["id", "name"], required: false },
    { model: RequestForm, as: "requestForm", attributes: ["id", "request_form_number", "training_title"], required: false },
    { model: InvoiceDetail, as: "details", required: false },
    { model: InvoiceAttachment, as: "attachments", required: false },
  ] });
  if (!invoice || (auth.activeRole === ROLES.SALES && (invoice.status !== "PUBLISHED" || invoice.sales_subject !== auth.userId))) throw new AppError(404, "Invoice not found");
  return res.json({ item: invoiceJson(invoice) });
}));

invoicesRouter.put("/:id/draft", authorizedBusinessHandler(financePermission(ACCESS_ACTIONS.EDIT), async (auth, req, res) => {
  const body = validateBody<{ billToName: string; billToAddress: string; description: string; dueDate: string; reminderDays: number[]; details: Array<{ trainingId: string | null; description: string; quantity: number; unitPrice: string }> }>(Joi.object({ billToName: Joi.string().trim().min(1).max(150).required(), billToAddress: Joi.string().allow("").max(255).required(), description: Joi.string().allow("").max(255).required(), dueDate: dateSchema, reminderDays: Joi.array().items(Joi.number().valid(...allowedReminderDays)).unique().required(), details: Joi.array().min(1).max(100).items(Joi.object({ trainingId: Joi.string().guid().allow(null).required(), description: Joi.string().trim().min(1).max(255).required(), quantity: Joi.number().integer().min(1).required(), unitPrice: priceSchema }).unknown(false)).required() }).unknown(false), req.body);
  reminderDays(body.reminderDays);
  assertDueDate(body.dueDate);
  const result = await sequelize.transaction(async (transaction) => {
    const invoice = await Invoice.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!invoice || invoice.status !== "DRAFT") throw new AppError(409, "Only Draft invoices can be edited");
    const detailIds = body.details.map((detail) => detail.trainingId).filter((id): id is string => Boolean(id));
    if (detailIds.length) {
      const found = await Training.findAll({ where: { id: { [Op.in]: detailIds }, request_form_id: invoice.request_form_id }, attributes: ["id"], transaction });
      if (new Set(found.map((training) => training.id)).size !== new Set(detailIds).size) throw new AppError(400, "Invoice detail references a Training outside its Request Form");
    }
    const mapped = body.details.map((detail) => ({ ...detail, amount: multiplyPrice(detail.unitPrice, detail.quantity) }));
    const subtotal = sumAmounts(mapped.map((detail) => detail.amount));
    await InvoiceDetail.destroy({ where: { invoice_id: invoice.id }, transaction });
    await InvoiceDetail.bulkCreate(mapped.map((detail) => ({ id: randomUUID(), invoice_id: invoice.id, request_form_id: invoice.request_form_id, training_id: detail.trainingId, participant_id: null, description: detail.description, quantity: detail.quantity, unit_price: detail.unitPrice, amount: detail.amount })), { transaction });
    const before = { bill_to_name: invoice.bill_to_name, bill_to_address: invoice.bill_to_address ?? "", description: invoice.description ?? "", due_date: invoice.due_date ? String(invoice.due_date).slice(0, 10) : "", reminder_days: invoice.reminder_days, subtotal: invoice.subtotal };
    await invoice.update({ bill_to_name: body.billToName.trim(), bill_to_address: body.billToAddress.trim() || null, description: body.description.trim() || null, due_date: body.dueDate, reminder_days: body.reminderDays, subtotal, grand_total: subtotal }, { transaction });
    await appendRequestAuditTrail(req, { action: "UPDATE", objectType: "INVOICE", objectId: invoice.id, before: { bill_to_name: before.bill_to_name, bill_to_address: before.bill_to_address, description: before.description, due_date: before.due_date, reminder_days: before.reminder_days.join(","), subtotal: before.subtotal }, after: { bill_to_name: body.billToName.trim(), bill_to_address: body.billToAddress.trim(), description: body.description.trim(), due_date: body.dueDate, reminder_days: body.reminderDays.join(","), subtotal }, processName: "finance-edit-invoice-draft" }, transaction);
    return invoice;
  });
  return res.json({ item: { id: result.id, subtotal: result.subtotal, grandTotal: result.grand_total, status: result.status } });
}));

invoicesRouter.post("/:id/publish", authorizedBusinessHandler(financePermission(ACCESS_ACTIONS.EDIT), async (auth, req, res) => {
  const result = await sequelize.transaction(async (transaction) => {
    const invoice = await Invoice.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!invoice || invoice.status !== "DRAFT") throw new AppError(409, "Only Draft invoices can be published");
    const details = await InvoiceDetail.findAll({ where: { invoice_id: invoice.id }, transaction, lock: transaction.LOCK.UPDATE });
    if (!invoice.due_date || !details.length || Number(invoice.grand_total) <= 0 || details.some((detail) => Number(detail.unit_price) <= 0)) throw new AppError(409, "Complete the due date and enter a price for every invoice line before publishing");
    await invoice.update({ status: "PUBLISHED", publish_date: new Date() }, { transaction });
    if (invoice.sales_subject) {
      const notification = await renderInAppNotification(INVOICE_PUBLISHED_IN_APP_TRIGGER, {
        invoice_number: invoice.invoice_number ?? "",
        bill_to_name: invoice.bill_to_name,
      }, transaction);
      if (notification) {
        await InAppNotification.create({
          id: randomUUID(),
          recipient_subject: invoice.sales_subject,
          event_key: `invoice-published:${invoice.id}`,
          title: notification.title,
          message: notification.message,
          target_path: "/sales/invoice-list",
          created_at: new Date(),
          read_at: null,
          action_taken_at: null,
        }, { transaction });
      }
    }
    await appendRequestAuditTrail(req, { action: "UPDATE", objectType: "INVOICE", objectId: invoice.id, before: { status: "DRAFT", publish_date: null }, after: { status: "PUBLISHED", publish_date: invoice.publish_date?.toISOString() ?? new Date().toISOString() }, processName: "finance-publish-invoice" }, transaction);
    return invoice;
  });
  return res.json({ item: { id: result.id, status: result.status, publishedAt: result.publish_date } });
}));

invoicesRouter.post("/:id/attachments", authorizedBusinessHandler(financePermission(ACCESS_ACTIONS.EDIT), async (auth, req, res) => {
  const body = validateBody<{ fileName: string; contentBase64: string }>(Joi.object({ fileName: Joi.string().trim().min(1).max(255).required(), contentBase64: Joi.string().max(14_000_000).required() }).unknown(false), req.body);
  const extension = body.fileName.split(".").pop()?.toLowerCase() ?? "";
  if (!Object.hasOwn(allowedExtensions, extension) || !/^[A-Za-z0-9+/]+={0,2}$/.test(body.contentBase64)) throw new AppError(400, "Invoice files must be PDF, Office documents, PowerPoint, or Excel files no larger than 10 MB");
  const buffer = Buffer.from(body.contentBase64, "base64");
  const validSignature = extension === "pdf" ? buffer.subarray(0, 5).equals(Buffer.from("%PDF-")) : ["doc", "ppt"].includes(extension) ? buffer.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) : buffer.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  if (!buffer.length || buffer.length > 10 * 1024 * 1024 || !validSignature) throw new AppError(400, "The selected document is invalid or exceeds 10 MB");
  const invoice = await Invoice.findOne({ where: { id: req.params.id, status: "DRAFT" } });
  if (!invoice) throw new AppError(409, "Attachments can only be added to Draft invoices");
  configureCloudinary();
  const publicId = `invoices/${invoice.id}/${randomUUID()}.${extension}`;
  const uploaded = await new Promise<{ publicId: string; assetId: string }>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({ resource_type: "raw", type: "authenticated", access_mode: "authenticated", public_id: publicId, overwrite: false }, (error, response) => error || !response ? reject(error ?? new Error("Invoice attachment upload failed")) : resolve({ publicId: response.public_id, assetId: response.asset_id }));
    stream.end(buffer);
  }).catch((error) => { throw new AppError(502, error instanceof Error ? `Invoice attachment upload failed: ${error.message}` : "Invoice attachment upload failed"); });
  const attachment = await InvoiceAttachment.create({ id: randomUUID(), invoice_id: invoice.id, file_name: body.fileName, file_size: buffer.length, file_format: extension, cloudinary_public_id: uploaded.publicId, cloudinary_asset_id: uploaded.assetId });
  await appendRequestAuditTrail(req, { action: "CREATE", objectType: "INVOICE_ATTACHMENT", objectId: attachment.id, after: { invoice_id: invoice.id, file_name: attachment.file_name, file_size: attachment.file_size }, processName: "finance-attach-invoice-document" });
  return res.status(201).json({ item: { id: attachment.id, fileName: attachment.file_name, fileSize: attachment.file_size, fileFormat: extension, downloadUrl: attachmentUrl(attachment.cloudinary_public_id, extension) } });
}));

invoicesRouter.delete("/:id/attachments/:attachmentId", authorizedBusinessHandler(financePermission(ACCESS_ACTIONS.EDIT), async (auth, req, res) => {
  const attachment = await InvoiceAttachment.findOne({ where: { id: req.params.attachmentId, invoice_id: req.params.id } });
  if (!attachment) throw new AppError(404, "Invoice attachment not found");
  const invoice = await Invoice.findOne({ where: { id: attachment.invoice_id, status: "DRAFT" } });
  if (!invoice) throw new AppError(409, "Attachments can only be removed from Draft invoices");
  await attachment.destroy();
  if (env.cloudinaryConfigured) { configureCloudinary(); await cloudinary.uploader.destroy(attachment.cloudinary_public_id, { resource_type: "raw", type: "authenticated" }).catch(() => undefined); }
  await appendRequestAuditTrail(req, { action: "DELETE", objectType: "INVOICE_ATTACHMENT", objectId: attachment.id, before: { invoice_id: invoice.id, file_name: attachment.file_name, file_size: attachment.file_size }, processName: "finance-remove-invoice-document" });
  return res.json({ deleted: true });
}));

// Finance draft creation: one selected Training identifies the RF. All batches
// from that RF are included, and Public creates one invoice for each Account.
