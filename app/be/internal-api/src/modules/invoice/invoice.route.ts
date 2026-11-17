import { randomUUID } from "node:crypto";
import { Op } from "sequelize";
import Joi from "joi";
import { Router } from "express";
import { ACCESS_ACTIONS, ROLES } from "@mis/shared-types";
import { sequelize } from "../../database/sequelize";
import { Account, Course, Invoice, InvoiceDetail, Quotation, RequestForm, RequestFormCourse, Training, TrainingSession } from "../../database/models";
import { AppError } from "../../errors/app-error";
import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";
import { validateBody } from "../../utils/joi-validation";
import { appendRequestAuditTrail } from "../audit-trail/audit-trail.service";
import { multiplyPrice } from "../trainings/training-completion.policy";

export const invoicesRouter = Router();
const permission = (action: typeof ACCESS_ACTIONS[keyof typeof ACCESS_ACTIONS]) => ({ roles: [ROLES.FINANCE], resourceGroup: "INVOICE" as const, action });

async function readyRequestForms() {
  const forms = await RequestForm.findAll({ where: { status: "APPROVED", quotation_id: null }, order: [["approved_at", "ASC"]] });
  const ready = [];
  for (const form of forms) {
    if (!form.account_id) continue;
    const courses = await RequestFormCourse.findAll({ where: { request_form_id: form.id } });
    const trainings = await Training.findAll({ where: { request_form_id: form.id } });
    if (courses.length !== 1 || !trainings.length) continue;
    const course = courses[0];
    if (Number(course.allocated_student) !== Number(course.amount_student) || trainings.reduce((sum, t) => sum + Number(t.expected_students ?? 0), 0) !== Number(course.amount_student)) continue;
    if (trainings.some((t) => t.status !== "COMPLETED")) continue;
    const sessions = await TrainingSession.findAll({ where: { training_id: { [Op.in]: trainings.map((t) => t.id) } } });
    if (!sessions.length || sessions.some((s) => new Date(s.ends_at).getTime() > Date.now())) continue;
    if (await Invoice.findOne({ where: { request_form_id: form.id }, attributes: ["id"] })) continue;
    const [account, courseName] = await Promise.all([
      Account.findByPk(form.account_id, { attributes: ["id", "name"] }),
      course.course_id ? Course.findByPk(course.course_id, { attributes: ["name"] }) : null,
    ]);
    if (!account) continue;
    ready.push({ id: form.id, requestFormNumber: form.request_form_number, trainingTitle: form.training_title, accountId: account.id, accountName: account.name, courseName: courseName?.name ?? course.proposed_course_name ?? form.training_title ?? "Training", pax: Number(course.amount_student), completedTrainings: trainings.length });
  }
  return ready;
}

invoicesRouter.get("/", authorizedBusinessHandler(permission(ACCESS_ACTIONS.VIEW), async (_auth, _req, res) => {
  const invoices = await Invoice.findAll({ include: [
    { model: Account, as: "account", attributes: ["name"], required: false },
    { model: RequestForm, as: "requestForm", attributes: ["request_form_number", "training_title"], required: false },
    { model: InvoiceDetail, as: "details", attributes: ["id", "description", "quantity", "unit_price", "amount"], required: false },
  ], order: [["created_at", "DESC"]] });
  res.json({ items: invoices.map((invoice) => {
    const item = invoice.toJSON() as {
      id: string; request_form_id: string | null; description: string | null; subtotal: string; grand_total: string;
      status: string; created_at: Date; bill_to_name: string;
      account?: { name: string } | null;
      requestForm?: { request_form_number: string } | null;
      details?: Array<{ id: string; description: string; quantity: number; unit_price: string; amount: string }>;
    };
    return { id: item.id, requestFormId: item.request_form_id, requestFormNumber: item.requestForm?.request_form_number ?? null, description: item.description, accountName: item.account?.name ?? item.bill_to_name, subtotal: item.subtotal, grandTotal: item.grand_total, status: item.status, createdAt: item.created_at, details: item.details ?? [] };
  }), eligibleRequestForms: await readyRequestForms() });
}));

invoicesRouter.post("/:requestFormId/draft", authorizedBusinessHandler(permission(ACCESS_ACTIONS.CREATE), async (auth, req, res) => {
  const body = validateBody<{ unitPrice: string }>(Joi.object({ unitPrice: Joi.string().pattern(/^\d{1,15}(?:\.\d{1,4})?$/).required() }).unknown(false), req.body);
  if (Number(body.unitPrice) <= 0) throw new AppError(400, "Enter a price greater than zero");
  const item = await sequelize.transaction(async (transaction) => {
    const form = await RequestForm.findByPk(req.params.requestFormId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!form || form.status !== "APPROVED") throw new AppError(404, "Approved Request Form not found");
    if (form.quotation_id) throw new AppError(409, "This Request Form has a Quotation; its draft invoice is generated from the approved Quotation");
    const existing = await Invoice.findOne({ where: { request_form_id: form.id }, transaction, lock: transaction.LOCK.UPDATE });
    if (existing) throw new AppError(409, `An invoice already exists for ${form.request_form_number}`);
    if (!form.account_id) throw new AppError(409, "Request Form has no Account");
    const courses = await RequestFormCourse.findAll({ where: { request_form_id: form.id }, transaction, lock: transaction.LOCK.UPDATE });
    const trainings = await Training.findAll({ where: { request_form_id: form.id }, transaction, lock: transaction.LOCK.UPDATE });
    if (courses.length !== 1 || !trainings.length) throw new AppError(409, "Invoice requires one Course and at least one Training");
    const course = courses[0];
    if (Number(course.allocated_student) !== Number(course.amount_student) || trainings.reduce((sum, t) => sum + Number(t.expected_students ?? 0), 0) !== Number(course.amount_student) || trainings.some((t) => t.status !== "COMPLETED")) throw new AppError(409, "Invoice can be created after all participants are allocated and every Training batch is completed");
    const sessions = await TrainingSession.findAll({ where: { training_id: { [Op.in]: trainings.map((t) => t.id) } }, transaction, lock: transaction.LOCK.UPDATE });
    if (!sessions.length || sessions.some((s) => new Date(s.ends_at).getTime() > Date.now())) throw new AppError(409, "All Training sessions must be finished before creating the invoice");
    const account = await Account.findByPk(form.account_id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!account) throw new AppError(409, "Request Form Account was not found");
    const courseMaster = course.course_id ? await Course.findByPk(course.course_id, { transaction }) : null;
    const quantity = Number(course.amount_student);
    const amount = multiplyPrice(body.unitPrice, quantity);
    const invoice = await Invoice.create({ id: randomUUID(), account_id: account.id, request_form_id: form.id, created_by_subject: auth.userId, sales_subject: form.created_by_subject, bill_to_name: account.name.slice(0, 150), bill_to_address: account.address?.slice(0, 255) ?? null, description: `Request Form ${form.request_form_number}`, subtotal: amount, grand_total: amount, status: "DRAFT", due_date: null, publish_date: null }, { transaction });
    await InvoiceDetail.create({ id: randomUUID(), invoice_id: invoice.id, request_form_id: form.id, training_id: null, participant_id: null, description: `${form.request_form_number} - ${courseMaster?.name ?? course.proposed_course_name ?? form.training_title}`.slice(0, 255), quantity, unit_price: body.unitPrice, amount }, { transaction });
    await course.update({ invoice_unit_price: body.unitPrice, invoice_quantity: quantity }, { transaction });
    await appendRequestAuditTrail(req, { action: "CREATE", objectType: "INVOICE", objectId: invoice.id, after: { request_form_id: form.id, request_form_number: form.request_form_number, status: "DRAFT", quantity, unit_price: body.unitPrice, grand_total: amount }, processName: "finance-create-request-form-invoice" }, transaction);
    return invoice;
  });
  res.status(201).json({ item: { id: item.id, requestFormId: item.request_form_id, grandTotal: item.grand_total, status: item.status } });
}));
