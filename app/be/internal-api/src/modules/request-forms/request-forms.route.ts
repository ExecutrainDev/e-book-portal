import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";
import { randomUUID } from "node:crypto";
import { Op, QueryTypes, col, fn, where, type Transaction } from "sequelize";
import { Router } from "express";
import { ACCESS_ACTIONS, ROLES, type ActiveRoleAuthContext } from "@mis/shared-types";
import { env } from "../../config/env";
import { createBlobReadUrl, deleteBlob, isAzureBlobKey, uploadBlob } from "../../services/azure-blob-storage";
import { sequelize } from "../../database/sequelize";
import {
  Account,
  Attendance,
  BookingRoom,
  Certificate,
  ClassMaterial,
  Course,
  CourseCategory,
  CoursePracticeFile,
  Evaluation,
  InAppNotification,
  Industry,
  Invoice,
  InvoiceDetail,
  Participant,
  Quotation,
  QuotationOrder,
  RequestForm,
  RequestFormAttachment,
  RequestFormCourse,
  RequestFormNumberSequence,
  RequestFormSession,
  Room,
  RoomReservation,
  Book,
  SessionTrainerAssignment,
  StudentMasterProfile,
  Training,
  TrainingSession,
  TrainingAssessment,
  TrainingAssessmentSubmission,
  TrainingTrainerAssignment,
  TrainerBooking,
  TrainerProfile,
  TrainerUnavailableDate,
} from "../../database/models";
import { authorizeActiveRole } from "../../middlewares/authorize.middleware";
import { authorizeCapability } from "../../middlewares/authorize-capability.middleware";
import { AppError } from "../../errors/app-error";
import { appendRequestAuditTrail } from "../audit-trail/audit-trail.service";
import Joi from "joi";
import { validateBody } from "../../utils/joi-validation";
import { isPastJakartaDate, trainingDates } from "./training-dates";
import { studentPicClient } from "../../integrations/student-api/student-api.client";
import { keycloakAccountProvisioner } from "../accounts/keycloak-account-provisioner";
import { sendRequestFormSubmissionEmail, sendRequestFormUpdateEmail, type RequestFormUpdateEvent } from "./request-form-email.service";
import { REQUEST_FORM_SUBMITTED_IN_APP_TRIGGER, renderInAppNotification } from "../notifications/notification-template.service";
import { generateRequestFormPdf } from "./request-form-document";
import { createRequestFormRevisionSnapshot, renderRequestFormRevisionChanges } from "./request-form-revision.service";
import { REQUEST_FORM_SLA_DURATION_MS } from "./request-form-sla";
import type { MailAttachment } from "../quotations/sales-mailbox.service";
import { recordExpiredAttendance } from "../trainings/attendance.service";
import { updateAccumulatedTrainerRating } from "../trainings/trainer-rating.service";

const SENT_AT_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Jakarta",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export const requestFormsRouter = Router();
export const requestFormReviewRouter = Router();

const DELIVERY_TYPES = ["PUBLIC", "PRIVATE", "INHOUSE", "ONLINE_PUBLIC", "ONLINE_PRIVATE"] as const;
const SERVICE_TYPES = ["STANDARD", "CUSTOMIZED", "CEO"] as const;
const ROOM_SERVICES = ["INTERNET", "LAN", "SNACKS", "LUNCH"] as const;
const ALLOWED_FILE_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};
type DeliveryType = (typeof DELIVERY_TYPES)[number];
type ServiceType = (typeof SERVICE_TYPES)[number];
type SessionInput = { date: string };
type CourseInput = {
  courseId: string | null;
  proposedCourseName: string | null;
  amountStudent: number;
  amountObserver?: number | null;
  deliveryType: DeliveryType;
  classFormat: "ONLINE" | "OFFLINE" | "INHOUSE" | "HYBRID";
  serviceType: ServiceType;
  language: string;
  roomRental: boolean | null;
  roomPc: "WITH" | "WITHOUT" | null;
  roomServices: (typeof ROOM_SERVICES)[number][];
  locationType: "INTERNAL" | "CLIENT" | "ONLINE";
  locationName: string;
  locationAddress: string;
  specialInstruction: string;
  trainingHours?: string;
  sessions: SessionInput[];
};
type AttachmentInput = { fileName: string; contentBase64: string };
type FormInput = { formType: "REQUEST" | "REGISTRATION"; quotationId: string | null; accountId: string; picId: string; fieldPicName: string; fieldPicNumber: string; poReference: string; trainingTitle: string; courses: CourseInput[] };
type QuoteLine = { course_id: string; amount_student: number; class_type: DeliveryType; course_name: string; duration_minutes: number };
type RequestFormRow = { id: string; request_form_number: string; quotation_id: string | null; account_id: string; pic_profile_id: string; created_by_subject: string; status: "DRAFT" | "WAITING" | "REVISION" | "APPROVED" | "CANCELLED"; review_note: string | null; po_reference: string | null; training_title: string | null; training_id?: string | null; account_name?: string; pic_name?: string; quotation_code?: string; created_at: Date; updated_at: Date };
const pageNumber = (value: unknown, fallback: number, max: number) => value === undefined ? fallback : typeof value === "string" && /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= max ? Number(value) : null;
const escapeLike = (value: string) => `%${value.replace(/[\\%_]/g, "\\$&")}%`;
const isUuid = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value);
const validDate = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
};

async function nextRequestFormNumber(transaction: Transaction) {
  const year = Number(
    new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Asia/Jakarta" }).format(new Date())
  );
  const [sequence, created] = await RequestFormNumberSequence.findOrCreate({
    where: { number_year: year },
    defaults: { number_year: year, last_number: 1 },
    transaction,
  });
  if (!created) await sequence.increment("last_number", { by: 1, transaction });
  await sequence.reload({ transaction });
  return `RF-${year}-${String(sequence.last_number).padStart(4, "0")}`;
}

function parseInput(body: unknown, existingSessionDates: ReadonlySet<string> = new Set()): FormInput {
  const raw = validateBody<Record<string, unknown>>(Joi.object({
    formType: Joi.string().valid("REQUEST", "REGISTRATION").optional(),
    quotationId: Joi.alternatives().try(Joi.string().guid({ version: ["uuidv4", "uuidv5"] }), Joi.valid(null, "")).optional(),
    accountId: Joi.alternatives().try(Joi.string().guid({ version: ["uuidv4", "uuidv5"] }), Joi.valid("")).optional(),
    picId: Joi.alternatives().try(Joi.string().guid({ version: ["uuidv4", "uuidv5"] }), Joi.valid(null, "")).optional(),
    fieldPicName: Joi.string().allow("").max(255).optional(),
    fieldPicNumber: Joi.string().allow("").max(50).optional(),
    // Accept the previous client payload during rolling deployments; these values
    // are normalized into Request Form fields and removed from special instructions.
    customPicName: Joi.string().allow("").max(255).optional(),
    customPicNumber: Joi.string().allow("").max(50).optional(),
    poReference: Joi.string().max(150).optional(),
    trainingTitle: Joi.string().max(255).optional(),
    courses: Joi.array().length(1).items(Joi.object({
      courseId: Joi.alternatives().try(Joi.string().guid({ version: ["uuidv4", "uuidv5"] }), Joi.valid(null)).required(),
      proposedCourseName: Joi.string().trim().min(1).max(150).optional(),
      amountStudent: Joi.number().integer().min(1).max(100000).required(),
      deliveryType: Joi.string().valid(...DELIVERY_TYPES).required(),
      classFormat: Joi.string().valid("ONLINE", "OFFLINE", "INHOUSE", "HYBRID").required(),
      serviceType: Joi.string().valid(...SERVICE_TYPES).required(),
      language: Joi.string().trim().min(1).max(50).required(),
      roomRental: Joi.boolean().allow(null).required(),
      roomPc: Joi.string().valid("WITH", "WITHOUT").allow(null).required(),
      roomServices: Joi.array().items(Joi.string().valid(...ROOM_SERVICES)).required(),
      locationType: Joi.string().valid("INTERNAL", "CLIENT", "ONLINE").required(),
      locationName: Joi.string().allow("").max(150).required(),
      locationAddress: Joi.string().allow("").max(500).required(),
      specialInstruction: Joi.string().allow("").max(4000).optional(),
      trainingHours: Joi.string().allow("").max(100).optional(),
      amountObserver: Joi.number().integer().min(0).max(100000).allow(null).optional(),
      studentEmails: Joi.array().items(Joi.string().allow("").max(255)).optional(),
      sessions: Joi.array().max(100).items(Joi.object({ date: Joi.string().pattern(/^(?:\d{4}-\d{2}-\d{2})?$/).required() }).unknown(false)).required(),
    }).unknown(false)).required(),
  }).unknown(false), body);
  const formType = raw.formType === "REGISTRATION" ? "REGISTRATION" : raw.formType === "REQUEST" || raw.formType === undefined ? "REQUEST" : null;
  if (!formType) throw new AppError(400, "Invalid form type");
  const quotationId = raw.quotationId === null || raw.quotationId === undefined || raw.quotationId === "" ? null : raw.quotationId;
  if (quotationId !== null && !isUuid(quotationId)) throw new AppError(400, "Select a valid approved Quotation");
  const hasPicId = isUuid(raw.picId);
  let fieldPicName = String(raw.fieldPicName ?? raw.customPicName ?? "").trim();
  let fieldPicNumber = String(raw.fieldPicNumber ?? raw.customPicNumber ?? "").trim();
  if ((!quotationId && (!isUuid(raw.accountId) || (formType === "REQUEST" && !hasPicId))) || (quotationId && ((raw.accountId !== undefined && raw.accountId !== "" && !isUuid(raw.accountId)) || (raw.picId !== undefined && raw.picId !== "" && !isUuid(raw.picId)))) || !Array.isArray(raw.courses) || raw.courses.length !== 1) throw new AppError(400, formType === "REQUEST" ? "Select an Account, PIC, and exactly one Course" : "Select an Account and exactly one Course");
  if (raw.poReference !== undefined && (typeof raw.poReference !== "string" || raw.poReference.length > 150)) throw new AppError(400, "PO/SPK reference must be 150 characters or fewer");
  const courses = raw.courses.map((entry): CourseInput => {
    if (!entry || typeof entry !== "object") throw new AppError(400, "Invalid Course detail");
    const course = entry as Record<string, unknown>;
    if (
      (!isUuid(course.courseId) && !(course.courseId === null && formType === "REQUEST" && !quotationId && typeof course.proposedCourseName === "string" && Boolean(course.proposedCourseName.trim()))) ||
      (isUuid(course.courseId) && course.proposedCourseName !== undefined) ||
      !Number.isSafeInteger(course.amountStudent) ||
      Number(course.amountStudent) < 1 ||
      !DELIVERY_TYPES.includes(course.deliveryType as DeliveryType) ||
      !SERVICE_TYPES.includes(course.serviceType as ServiceType) ||
      typeof course.language !== "string" ||
      !course.language.trim() ||
      course.language.length > 50 ||
      (course.roomRental !== null && typeof course.roomRental !== "boolean") ||
      (course.roomPc !== null && course.roomPc !== "WITH" && course.roomPc !== "WITHOUT") ||
      (course.roomRental && course.roomPc === null) ||
      !Array.isArray(course.roomServices) ||
      course.roomServices.some(
        (service) => !ROOM_SERVICES.includes(service as (typeof ROOM_SERVICES)[number])
      ) ||
      !["INTERNAL", "CLIENT", "ONLINE"].includes(String(course.locationType)) ||
      typeof course.locationName !== "string" ||
      course.locationName.length > 150 ||
      typeof course.locationAddress !== "string" ||
      course.locationAddress.length > 500 ||
      (course.classFormat === "ONLINE" ? course.locationType !== "ONLINE" : course.locationType === "ONLINE") ||
      (course.classFormat === "INHOUSE" && course.locationType !== "CLIENT") ||
      (formType === "REGISTRATION" && course.classFormat === "INHOUSE") ||
      ((course.classFormat === "OFFLINE" || course.classFormat === "HYBRID") && course.locationType !== "INTERNAL") ||
      (course.locationType === "CLIENT" &&
        !course.locationName.trim() &&
        !course.locationAddress.trim()) ||
      (course.specialInstruction !== undefined &&
        (typeof course.specialInstruction !== "string" ||
          course.specialInstruction.length > 4000)) ||
      !Array.isArray(course.sessions) ||
      course.sessions.length > 100
    )
      throw new AppError(
        400,
        "Enter valid Course details, location, class options, and session schedule"
      );
    const sessions = course.sessions.flatMap((session): SessionInput[] => {
      if (!session || typeof session !== "object")
        throw new AppError(400, "Invalid session schedule");
      const value = session as Record<string, unknown>;
      if (value.date === "") return [];
      if (!validDate(value.date)) throw new AppError(400, "Each session requires a valid date");
      if (isPastJakartaDate(value.date) && !existingSessionDates.has(value.date))
        throw new AppError(400, "Past training dates cannot be selected");
      return [{ date: value.date }];
    });
    if (new Set(sessions.map((session) => session.date)).size !== sessions.length)
      throw new AppError(400, "A date can only be selected once for each Course");
    const roomRental = course.roomRental as boolean | null;
    const roomServices = [...new Set(course.roomServices as (typeof ROOM_SERVICES)[number][])];
    return {
      courseId: isUuid(course.courseId) ? course.courseId : null,
      proposedCourseName: isUuid(course.courseId) ? null : String(course.proposedCourseName).trim(),
      amountStudent: Number(course.amountStudent),
      deliveryType: course.deliveryType as DeliveryType,
      classFormat: course.classFormat as CourseInput["classFormat"],
      serviceType: course.serviceType as ServiceType,
      language: course.language.trim(),
      roomRental,
      roomPc: roomRental === true ? (course.roomPc as "WITH" | "WITHOUT" | null) : null,
      roomServices: roomRental === true ? roomServices : [],
      locationType: course.locationType as CourseInput["locationType"],
      locationName: course.locationName.trim(),
      locationAddress: course.locationAddress.trim(),
      specialInstruction:
        typeof course.specialInstruction === "string" ? course.specialInstruction.trim() : "",
      sessions,
      trainingHours: typeof course.trainingHours === "string" ? course.trainingHours.trim() : "",
      amountObserver: course.amountObserver !== undefined && course.amountObserver !== null ? Number(course.amountObserver) : null,
    };
  });
  if (!quotationId) {
    const legacyInstructions = courses[0].specialInstruction.split("\n");
    for (const line of legacyInstructions) {
      const nameMatch = line.match(/^(?:Field )?PIC Name:\s*(.+)$/i);
      const numberMatch = line.match(/^(?:Field )?PIC Number:\s*(.+)$/i);
      if (!fieldPicName && nameMatch) fieldPicName = nameMatch[1].trim();
      if (!fieldPicNumber && numberMatch) fieldPicNumber = numberMatch[1].trim();
    }
    courses[0].specialInstruction = legacyInstructions
      .filter((line) => !/^(?:Field )?PIC (?:Name|Number):/i.test(line.trim()))
      .join("\n")
      .trim();
    if (Boolean(fieldPicName) !== Boolean(fieldPicNumber)) {
      throw new AppError(400, "Enter both the Field PIC name and phone number, or use the selected PIC");
    }
  }
  if (new Set(courses.map((course) => course.courseId ?? course.proposedCourseName?.toLowerCase())).size !== courses.length) throw new AppError(400, "A Course may only be added once to a Request Form");
  return { formType, quotationId: quotationId as string | null, accountId: typeof raw.accountId === "string" ? raw.accountId : "", picId: typeof raw.picId === "string" ? raw.picId : "", fieldPicName: quotationId ? "" : fieldPicName, fieldPicNumber: quotationId ? "" : fieldPicNumber, poReference: typeof raw.poReference === "string" ? raw.poReference.trim() : "", trainingTitle: typeof raw.trainingTitle === "string" ? raw.trainingTitle.trim() : "", courses };
}

async function deriveTrainingTitle(courses: CourseInput[]) {
  const rows = await Course.findAll({
    where: { id: { [Op.in]: courses.map((course) => course.courseId).filter((id): id is string => Boolean(id)) } },
    attributes: ["id", "name"],
    raw: true,
  });
  const names = new Map(rows.map((row) => [row.id, row.name]));
  const title = courses
    .map((course) => course.proposedCourseName ?? names.get(course.courseId ?? ""))
    .filter(Boolean)
    .join(" + ");
  if (!title || title.length > 255)
    throw new AppError(400, "Could not create a Training Title from the selected Courses");
  return title;
}

async function validateAccountAndPic(
  accountId: string,
  picId: string,
  actor: ActiveRoleAuthContext,
  formType: FormInput["formType"]
) {
  const account = await Account.findOne({
    where: {
      id: accountId,
      status: "ACTIVE",
      account_type: formType === "REGISTRATION" ? { [Op.in]: ["CORPORATE", "PERSONAL"] } : "CORPORATE",
    },
  });
  if (!account) throw new AppError(400, "Choose an active Account");
  if (isUuid(picId)) {
    const pic = await studentPicClient.get(actor, picId);
    if (
      !pic ||
      pic.status !== "ACTIVE" ||
      !pic.assignments.some(
        (assignment) => assignment.account_id === accountId && !assignment.ended_at
      )
    )
      throw new AppError(400, "Choose an active PIC belonging to that Account");
  }
}

async function approvedQuotation(
  quotationId: string,
  salesSubject: string,
  actor: ActiveRoleAuthContext
) {
  const quote = await Quotation.findOne({
    where: {
      id: quotationId,
      created_by_subject: salesSubject,
      status: "APPROVED",
      deleted_at: null,
    },
    include: [
      {
        model: Account,
        as: "account",
        where: { status: "ACTIVE", account_type: "CORPORATE" },
        required: true,
      },
    ],
  });
  if (!quote)
    throw new AppError(400, "Only your own active Approved Quotation can be selected");
  const pic = quote.pic_profile_id
    ? await studentPicClient.get(actor, quote.pic_profile_id).catch(() => null)
    : null;
  if (pic && pic.status === "INACTIVE")
    throw new AppError(400, "The PIC assigned to this Quotation is inactive");
  const lines = await QuotationOrder.findAll({
    where: { quotation_id: quotationId },
    include: [
      { model: Course, as: "course", attributes: ["name", "duration_minutes"], required: true },
    ],
  });
  if (!lines.length) throw new AppError(409, "The approved Quotation has no Course details");
  const account = quote.get("account") as Account | null;
  return {
    quote: {
      ...quote.toJSON(),
      account_name: account?.name ?? "",
      account_address: account?.address ?? "",
      account_fax_number: account?.fax_number ?? "",
      pic_name: pic?.name ?? "",
      pic_email: pic?.email ?? "",
      pic_phone_number: pic?.phone_number ?? "",
    },
    lines: lines.map((line) => ({
      course_id: line.course_id,
      amount_student: line.amount_student,
      class_type: line.class_type,
      course_name: (line.get("course") as Course).name,
      duration_minutes: (line.get("course") as Course).duration_minutes,
    })),
  };
}

async function validateCourses(courses: CourseInput[], allowInactive = false) {
  const ids = courses.map((course) => course.courseId).filter((id): id is string => Boolean(id));
  const rows = await Course.findAll({
    where: {
      id: { [Op.in]: ids },
      ...(allowInactive ? {} : { status: "ACTIVE" }),
    },
    attributes: ["id"],
    raw: true,
  });
  if (rows.length !== ids.length)
    throw new AppError(400, "One or more Courses are inactive or unavailable");
}

async function requestFormMailAttachments(detail: Awaited<ReturnType<typeof readForm>>): Promise<MailAttachment[]> {
  const item = detail.item as RequestFormRow & Record<string, any>;
  const courses = detail.courses as Array<Record<string, any>>;
  const firstCourse = courses[0];
  const classFormat = String(firstCourse?.class_format ?? "OFFLINE").toUpperCase() as "ONLINE" | "OFFLINE" | "INHOUSE" | "HYBRID";
  const instructions = courses.flatMap((course) => String(course.special_instruction ?? "").split("\n")).map((line) => line.trim()).filter(Boolean);
  const valueAfter = (pattern: RegExp) => instructions.find((line) => pattern.test(line))?.match(pattern)?.[1]?.trim() ?? "";
  let salesRep = "Sales Team";
  if (item.created_by_subject) {
    const identity = await keycloakAccountProvisioner.getIdentity(item.created_by_subject).catch(() => null);
    if (identity) salesRep = [identity.firstName, identity.lastName].filter(Boolean).join(" ") || identity.username || salesRep;
  }
  const sessionDates = [...new Set(courses.flatMap((course) => (course.sessions ?? []).map((session: any) => {
    const raw = session.date;
    return raw instanceof Date ? raw.toISOString().slice(0, 10) : String(raw).slice(0, 10);
  })))].sort();
  const notes = instructions.filter((line) => !/^(?:Has (?:Souvenir|Hardcopy Certificate|Hardcopy Manual Book|Training Report):|Training Hours:|(?:Ada )?Pre-Training Assessment|(?:Pre & Post Test|Ada Pre dan Post Test)|Amount Observer:|(?:Field )?PIC (?:Name|Number):)/i.test(line));
  const checklistItems: string[] = [];
  if (firstCourse?.room_rental) {
    const pcOption = firstCourse.room_pc === "WITH" ? "With PC" : firstCourse.room_pc === "WITHOUT" ? "Without PC" : "";
    checklistItems.push(pcOption ? `Room Rental: ${pcOption}` : "Room Rental");
  }
  const checklistLabels: Array<[RegExp, string]> = [
    [/^Has Souvenir:\s*Yes$/i, "Souvenir"],
    [/^Has Hardcopy Certificate:\s*Yes$/i, "Hardcopy Certificate"],
    [/^Has Hardcopy Manual Book:\s*Yes$/i, "Hardcopy Manual Book"],
    [/^Has Training Report:\s*Yes$/i, "Training Report"],
    [/^(?:Pre-Training Assessment(?: \(Level 1 Evaluation\))?|Ada Pre-Training Assessment \(Evaluasi Level 1\)):\s*Yes$/i, "Pre-Training Assessment"],
    [/^(?:Pre & Post Test(?: \(Level 2 Evaluation\))?|Ada Pre dan Post Test \(Evaluasi Level 2\)):\s*Yes$/i, "Pre & Post Test"],
  ];
  for (const [pattern, label] of checklistLabels) {
    if (instructions.some((line) => pattern.test(line))) checklistItems.push(label);
  }
  const pdf = await generateRequestFormPdf({
    requestFormNumber: item.request_form_number,
    submittedAt: item.created_at,
    salesRep,
    trainingTitle: item.training_title || courses.map((course) => course.course_name).filter(Boolean).join(", "),
    sessionDates,
    studentCount: courses.reduce((sum, course) => sum + Number(course.amount_student || 0), 0),
    companyName: item.account_name || "",
    fieldPicName: item.field_pic_name || item.pic_name || "",
    fieldPicPhone: item.field_pic_number || item.pic_phone_number || "",
    location: classFormat === "ONLINE"
      ? "Online"
      : classFormat === "INHOUSE"
        ? [firstCourse?.location_name, firstCourse?.location_address].filter(Boolean).join(", ")
        : "ExecuTrain of Jakarta",
    classFormat,
    serviceType: firstCourse?.service_type || "STANDARD",
    language: firstCourse?.language || item.language || "",
    trainingHours: valueAfter(/^Training Hours:\s*(.+)$/i),
    amountObserver: firstCourse?.amount_observer != null && Number(firstCourse.amount_observer) > 0 ? Number(firstCourse.amount_observer) : null,
    checklistItems,
    requirements: {
      roomRental: firstCourse?.room_rental === true,
      roomPc: firstCourse?.room_pc === "WITH" || firstCourse?.room_pc === "WITHOUT" ? firstCourse.room_pc : null,
      roomServices: Array.isArray(firstCourse?.room_services) ? firstCourse.room_services : [],
      prePostTest: checklistItems.includes("Pre & Post Test"),
      trainingReport: checklistItems.includes("Training Report"),
    },
    notes: notes.join("\n"),
  });
  const attachments: MailAttachment[] = [{ filename: `${item.request_form_number}.pdf`, content: pdf, contentType: "application/pdf" }];
  for (const attachment of detail.attachments) {
    if (!attachment.download_url) throw new Error(`Request Form attachment ${attachment.file_name} is not available in Azure Blob Storage`);
    const response = await fetch(attachment.download_url, { signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error(`Could not retrieve Request Form attachment ${attachment.file_name} (HTTP ${response.status})`);
    const advertisedSize = Number(response.headers.get("content-length") ?? 0);
    if (advertisedSize > 10 * 1024 * 1024) throw new Error(`Request Form attachment ${attachment.file_name} exceeds 10 MB`);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (!bytes.byteLength || bytes.byteLength > 10 * 1024 * 1024) throw new Error(`Request Form attachment ${attachment.file_name} is empty or exceeds 10 MB`);
    const extension = String(attachment.file_format).toLowerCase();
    attachments.push({
      filename: String(attachment.file_name).replace(/[\\/\\:*?"<>|]/g, "_").slice(0, 255),
      content: bytes,
      contentType: ALLOWED_FILE_TYPES[extension] ?? "application/octet-stream",
    });
  }
  return attachments;
}

async function notifyRequestFormUpdate(formId: string, event: RequestFormUpdateEvent, actor: ActiveRoleAuthContext, note?: string) {
  try {
    const detail = await readForm(formId, actor);
    const form = detail.item as RequestFormRow & Record<string, any>;
    const attachments = await requestFormMailAttachments(detail);
    const [account, identity] = await Promise.all([
      form.account_id ? Account.findByPk(form.account_id, { attributes: ["name"] }) : null,
      keycloakAccountProvisioner.getIdentity(actor.userId).catch(() => null),
    ]);
    const actorName = identity ? [identity.firstName, identity.lastName].filter(Boolean).join(" ") || identity.username : "";
    await sendRequestFormUpdateEmail({
      requestFormId: form.id,
      event,
      formType: (form as any).form_type === "REGISTRATION" ? "REGISTRATION" : "REQUEST",
      requestFormNumber: form.request_form_number,
      accountName: account?.name ?? "",
      trainingTitle: form.training_title ?? "",
      updatedBy: actorName || "Sistem MIS",
      note,
      attachments,
    });
  } catch (error) {
    console.error("[Email Notification] Failed to prepare request form update email:", error);
  }
}

async function readForm(id: string, actor: ActiveRoleAuthContext, subject?: string) {
  const form = await RequestForm.findOne({
    where: { id, ...(subject ? { created_by_subject: subject } : {}) },
    include: [
      {
        model: Account,
        as: "account",
        required: false,
        include: [{ model: Industry, as: "industry", required: false }],
      },
      { model: Quotation, as: "quotation", required: false },
      {
        model: RequestFormCourse,
        as: "courses",
        required: false,
        include: [
          { model: Course, as: "course", required: false },
          { model: RequestFormSession, as: "sessions", required: false },
        ],
      },
      { model: RequestFormAttachment, as: "attachments", required: false },
    ],
  });
  if (!form) throw new AppError(404, "Request Form not found");
  const [training, pic, invoiceRows] = await Promise.all([
    Training.findOne({
      where: { request_form_id: id },
      attributes: ["id"],
      order: [["created_at", "DESC"]],
      raw: true,
    }),
    form.pic_profile_id ? studentPicClient.get(actor, form.pic_profile_id).catch(() => null) : Promise.resolve(null),
    Invoice.findAll({ where: { request_form_id: id }, attributes: ["status"], raw: true }),
  ]);
  const invoiceIssued = invoiceRows.length > 0 && invoiceRows.every((invoice) => invoice.status === "PUBLISHED" || invoice.status === "PAID");
  const account = form.get("account") as Account | null;
  const quotation = form.get("quotation") as Quotation | null;
  const accountIndustry = account?.get("industry") as Industry | null;
  const rawCourses = form.get("courses") as RequestFormCourse[] | undefined;
  let customPicName: string | null = form.field_pic_name?.trim() || null;
  let customPicNumber: string | null = form.field_pic_number?.trim() || null;
  const courseInstructions = String(rawCourses?.[0]?.special_instruction ?? form.special_instruction ?? "");
  if (!customPicName || !customPicNumber) {
    for (const instrLine of courseInstructions.split("\n")) {
      const nameMatch = instrLine.match(/^(?:Field )?PIC Name:\s*(.+)$/i);
      if (!customPicName && nameMatch) customPicName = nameMatch[1].trim();
      const numMatch = instrLine.match(/^(?:Field )?PIC Number:\s*(.+)$/i);
      if (!customPicNumber && numMatch) customPicNumber = numMatch[1].trim();
    }
  }
  const hasCustomFieldPic = Boolean(customPicName || customPicNumber);
  const item = { ...form.toJSON(), account_name: account?.name ?? null, account_address: account?.address ?? null, account_fax_number: account?.fax_number ?? null, industry_name: accountIndustry?.name ?? null, pic_name: pic?.name ?? null, pic_email: pic?.email ?? null, pic_phone_number: pic?.phone_number ?? null, field_pic_name: customPicName ?? pic?.name ?? null, field_pic_number: customPicNumber ?? pic?.phone_number ?? null, field_pic_is_same_as_pic: !hasCustomFieldPic, quotation_code: quotation?.quotation_code ?? null, quotation_class_type: quotation?.class_type ?? null, training_id: training?.id ?? null, invoice_issued: invoiceIssued };
  const courses = (form.get("courses") as RequestFormCourse[]).map((entry) => {
    const course = entry.get("course") as Course | null;
    const sessions = entry.get("sessions") as RequestFormSession[];
    return {
      ...entry.toJSON(),
      course_name: course?.name ?? entry.proposed_course_name,
      course_status: course?.status ?? null,
      duration_minutes: course?.duration_minutes ?? null,
      room_services: JSON.parse(String(entry.room_services || "[]")) as string[],
      sessions: sessions.map((session) => ({ id: session.id, date: session.requested_date })),
      amount_observer: (() => {
        const match = String(entry.special_instruction ?? "").match(/^Amount Observer:\s*(\d+)$/im);
        return match ? Number(match[1]) : null;
      })(),
    };
  });
  const attachments = (form.get("attachments") as RequestFormAttachment[]).map((attachment) => ({
    id: attachment.id,
    file_name: attachment.file_name,
    file_size: attachment.file_size,
    file_format: attachment.file_format,
    created_at: attachment.created_at,
    download_url: requestFormDownloadUrl(attachment.azure_blob_key),
  }));
  return { item, courses, attachments };
}

async function sessionsOnDates(dates: string[], transaction?: Transaction) {
  if (!dates.length) return [];
  const sorted = [...dates].sort();
  const start = new Date(`${sorted[0]}T00:00:00+07:00`);
  const end = new Date(`${sorted[sorted.length - 1]}T23:59:59.999+07:00`);
  const candidates = await TrainingSession.findAll({
    where: { starts_at: { [Op.gte]: start, [Op.lte]: end } },
    include: [
      {
        model: Training,
        as: "training",
        where: { status: { [Op.in]: ["SCHEDULED", "ONGOING"] } },
        attributes: ["id"],
        required: true,
      },
    ],
    ...(transaction ? { transaction } : {}),
  });
  const wanted = new Set(dates);
  return candidates.filter((session) =>
    wanted.has(localDateTimeParts(new Date(session.starts_at)).date)
  );
}

function localDateTimeParts(value: Date) {
  const local = new Date(value.getTime() + 7 * 60 * 60 * 1000).toISOString();
  return { date: local.slice(0, 10), time: local.slice(11, 16) };
}
function sessionTimeForDate(session: TrainingSession, date: string) {
  const startsAt = localDateTimeParts(new Date(session.starts_at));
  const endsAt = localDateTimeParts(new Date(session.ends_at));
  const day = startsAt.date;
  if (day !== date) return null;
  return { start: startsAt.time, end: endsAt.time };
}
async function trainingLabels(trainingIds: string[], transaction?: Transaction) {
  if (!trainingIds.length) return new Map<string, { name: string; code: string }>();
  const trainings = await Training.findAll({
    where: { id: { [Op.in]: trainingIds } },
    attributes: ["id", "name", "request_form_id"],
    ...(transaction ? { transaction } : {}),
  });
  const forms = await RequestForm.findAll({
    where: { id: { [Op.in]: trainings.map((training) => training.request_form_id) } },
    attributes: ["id", "request_form_number"],
    ...(transaction ? { transaction } : {}),
  });
  return new Map(
    trainings.map((training) => [
      training.id,
      {
        name: training.name,
        code:
          forms.find((form) => form.id === training.request_form_id)?.request_form_number ??
          "Training",
      },
    ])
  );
}

async function trainerScheduleConflicts(
  trainerId: string,
  dates: string[],
  startTime: string,
  endTime: string,
  transaction?: Transaction,
  excludeTrainingId?: string,
) {
  const sessions = await sessionsOnDates(dates, transaction);
  const matching = sessions.filter((session) => {
    if (session.training_id === excludeTrainingId) return false;
    const date = localDateTimeParts(new Date(session.starts_at)).date;
    const time = sessionTimeForDate(session, date);
    const requestStart = new Date(`${date}T${startTime}:00+07:00`).getTime();
    const requestEnd = new Date(`${date}T${endTime}:00+07:00`).getTime();
    return (
      dates.includes(date) &&
      time &&
      new Date(session.starts_at).getTime() < requestEnd &&
      new Date(session.ends_at).getTime() > requestStart
    );
  });
  const trainingIds = [...new Set(matching.map((session) => session.training_id))];
  const sessionIds = matching.map((session) => session.id);
  const [trainingAssignments, sessionAssignments, standaloneBookings] = await Promise.all([
    trainingIds.length
      ? TrainingTrainerAssignment.findAll({
        where: {
          trainer_profile_id: trainerId,
          training_id: { [Op.in]: trainingIds },
          ended_at: null,
        },
        attributes: ["training_id"],
        ...(transaction ? { transaction, lock: transaction.LOCK.UPDATE } : {}),
      })
      : Promise.resolve([]),
    sessionIds.length
      ? SessionTrainerAssignment.findAll({
        where: {
          trainer_profile_id: trainerId,
          session_id: { [Op.in]: sessionIds },
          ended_at: null,
        },
        attributes: ["session_id"],
        ...(transaction ? { transaction, lock: transaction.LOCK.UPDATE } : {}),
      })
      : Promise.resolve([]),
    TrainerBooking.findAll({
      where: { trainer_profile_id: trainerId, booking_date: { [Op.in]: dates }, status: "BOOKED" },
      attributes: ["id", "booking_date", "reason", "detail_booking"],
      ...(transaction ? { transaction, lock: transaction.LOCK.UPDATE } : {}),
    }),
  ]);
  const assignedTrainingIds = new Set(
    trainingAssignments.map((assignment) => assignment.training_id)
  );
  const assignedSessionIds = new Set(sessionAssignments.map((assignment) => assignment.session_id));
  const conflictingSessions = matching.filter(
    (session) => assignedTrainingIds.has(session.training_id) || assignedSessionIds.has(session.id)
  );
  const labels = await trainingLabels(
    [...new Set(conflictingSessions.map((session) => session.training_id))],
    transaction
  );
  return {
    classes: conflictingSessions.map((session) => {
      const label = labels.get(session.training_id);
      return {
        name: label?.name ?? "Training",
        code: label?.code ?? "Training",
        date: localDateTimeParts(new Date(session.starts_at)).date,
        startTime: localDateTimeParts(new Date(session.starts_at)).time,
        endTime: localDateTimeParts(new Date(session.ends_at)).time,
      };
    }),
    bookings: standaloneBookings.map((booking) => ({
      id: booking.id,
      date: String(booking.booking_date).slice(0, 10),
      reason: booking.reason === "OTHERS" ? booking.detail_booking : booking.reason,
      detail: booking.detail_booking,
    })),
  };
}

async function trainerUnavailableConflicts(
  trainerId: string,
  dates: string[],
  transaction?: Transaction
) {
  if (!dates.length) return [];
  return TrainerUnavailableDate.findAll({
    where: { trainer_profile_id: trainerId, unavailable_date: { [Op.in]: dates } },
    order: [["unavailable_date", "ASC"]],
    ...(transaction ? { transaction, lock: transaction.LOCK.UPDATE } : {}),
  });
}
const displayDate = (date: string) =>
  `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;

function requestedTrainingTimeRange(specialInstruction: unknown) {
  const match = String(specialInstruction ?? "").match(/(?:^|\n)\s*Training Hours:\s*(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})\b/i);
  if (!match) return null;
  const startTime = match[1].padStart(5, "0");
  const endTime = match[2].padStart(5, "0");
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(startTime) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(endTime) || endTime <= startTime) return null;
  return { startTime, endTime };
}

async function roomScheduleConflicts(
  roomId: string,
  dates: string[],
  startTime: string,
  endTime: string,
  transaction?: Transaction
) {
  const sessions = await sessionsOnDates(dates, transaction);
  const sessionIds = sessions.map((session) => session.id);
  const sessionById = new Map(sessions.map((session) => [session.id, session]));
  const [roomBookings, reservations] = await Promise.all([
    sessionIds.length
      ? BookingRoom.findAll({
        where: { room_id: roomId, session_id: { [Op.in]: sessionIds } },
        attributes: ["session_id", "start_time", "end_time"],
        ...(transaction ? { transaction, lock: transaction.LOCK.UPDATE } : {}),
      })
      : Promise.resolve([]),
    RoomReservation.findAll({
      where: {
        room_id: roomId,
        booking_date: { [Op.in]: dates },
        status: "BOOKED",
        start_time: { [Op.lt]: `${endTime}:00` },
        end_time: { [Op.gt]: `${startTime}:00` },
      },
      ...(transaction ? { transaction, lock: transaction.LOCK.UPDATE } : {}),
    }),
  ]);
  const conflictingBookings = roomBookings.filter((booking) => {
    const session = sessionById.get(booking.session_id);
    const date = session ? localDateTimeParts(new Date(session.starts_at)).date : "";
    if (!session || !date || !dates.includes(date)) return false;
    const requestStart = new Date(`${date}T${startTime}:00+07:00`).getTime();
    const requestEnd = new Date(`${date}T${endTime}:00+07:00`).getTime();
    return (
      new Date(session.starts_at).getTime() < requestEnd &&
      new Date(session.ends_at).getTime() > requestStart
    );
  });
  const conflictingSessions = conflictingBookings
    .map((booking) => sessionById.get(booking.session_id))
    .filter((session): session is TrainingSession => Boolean(session));
  const labels = await trainingLabels(
    [...new Set(conflictingSessions.map((session) => session.training_id))],
    transaction
  );
  return {
    classes: conflictingSessions.map((session) => {
      const label = labels.get(session.training_id);
      return {
        name: label?.name ?? "Training",
        code: label?.code ?? "Training",
        date: localDateTimeParts(new Date(session.starts_at)).date,
        startTime: localDateTimeParts(new Date(session.starts_at)).time,
        endTime: localDateTimeParts(new Date(session.ends_at)).time,
      };
    }),
    bookings: reservations.map((booking) => ({
      date: String(booking.booking_date).slice(0, 10),
      reason:
        booking.reason === "OTHERS" ? (booking.reason_detail ?? "Other booking") : booking.reason,
      detail: booking.detail_booking,
      startTime: booking.start_time.slice(0, 5),
      endTime: booking.end_time.slice(0, 5),
    })),
  };
}

type ScheduleConflictSet = {
  classes: Array<{
    name?: string;
    code?: string;
    date: string;
    startTime: string;
    endTime: string;
  }>;
  bookings: Array<{ date: string; startTime?: string; endTime?: string }>;
};
function conflictMessage(resource: "Trainer" | "Room", conflicts: ScheduleConflictSet) {
  const classConflict = conflicts.classes[0];
  if (classConflict)
    return `${resource} conflicts with ${classConflict.code} (${classConflict.name}) on ${classConflict.date}, ${classConflict.startTime}-${classConflict.endTime}.`;
  const booking = conflicts.bookings[0];
  if (booking)
    return `${resource} has a standalone booking on ${booking.date}${"startTime" in booking ? `, ${booking.startTime}-${booking.endTime}` : ""}.`;
  return `${resource} is unavailable for the selected schedule.`;
}

async function saveCourses(
  requestFormId: string,
  courses: CourseInput[],
  transaction: Transaction
) {
  const courseRows: Array<Record<string, unknown>> = [];
  const sessionRows: Array<Record<string, unknown>> = [];
  for (const course of courses) {
    const courseRowId = randomUUID();
    courseRows.push({
      id: courseRowId,
      request_form_id: requestFormId,
      course_id: course.courseId,
      proposed_course_name: course.proposedCourseName,
      delivery_type: course.deliveryType,
      class_format: course.classFormat,
      service_type: course.serviceType,
      amount_student: course.amountStudent,
      language: course.language,
      room_rental: course.roomRental,
      room_pc: course.roomPc,
      room_services: JSON.stringify(course.roomServices),
      location_type: course.locationType,
      location_name: course.locationType === "CLIENT" ? course.locationName : null,
      location_address: course.locationType === "CLIENT" ? course.locationAddress : null,
      special_instruction: course.specialInstruction || null,
    });
    for (const session of course.sessions)
      sessionRows.push({
        id: randomUUID(),
        request_form_course_id: courseRowId,
        requested_date: session.date,
        start_time: null,
        end_time: null,
      });
  }
  if (courseRows.length) await RequestFormCourse.bulkCreate(courseRows, { transaction });
  if (sessionRows.length) await RequestFormSession.bulkCreate(sessionRows, { transaction });
}

function requestFormDownloadUrl(blobKey: string) {
  return isAzureBlobKey(blobKey) ? createBlobReadUrl(blobKey) : null;
}

function syllabusDownloadUrl(publicId: unknown) {
  if (!isAzureBlobKey(publicId)) return null;
  return createBlobReadUrl(publicId);
}

async function uploadAttachment(formId: string, formType: RequestForm["form_type"], input: AttachmentInput) {
  const extension = input.fileName.includes(".") ? input.fileName.split(".").pop()?.toLowerCase() ?? "" : "";
  const registrationForm = formType === "REGISTRATION";
  if (
    (registrationForm && !Object.hasOwn(ALLOWED_FILE_TYPES, extension)) ||
    input.fileName.length > 255 ||
    input.contentBase64.length > 14_000_000 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(input.contentBase64)
  )
    throw new AppError(400, registrationForm ? "Only Word or PDF files no larger than 10 MB are allowed" : "Files must be no larger than 10 MB");
  const buffer = Buffer.from(input.contentBase64, "base64");
  if (
    buffer.byteLength > 10 * 1024 * 1024 ||
    buffer.byteLength === 0 ||
    (registrationForm && extension === "pdf" && !buffer.subarray(0, 5).equals(Buffer.from("%PDF-")))
  )
    throw new AppError(400, registrationForm ? "Only valid Word or PDF files no larger than 10 MB are allowed" : "Files must be no larger than 10 MB");
  const storedExtension = /^[a-z0-9]{1,10}$/.test(extension) ? extension : "bin";
  const publicId = `request-forms/${formId}/${randomUUID()}.${storedExtension}`;
  const contentTypes: Record<string, string> = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", mp4: "video/mp4", mov: "video/quicktime" };
  const asset = await uploadBlob({ container: contentTypes[extension]?.startsWith("image/") ? "image" : contentTypes[extension]?.startsWith("video/") ? "video" : "documents", blobName: publicId, buffer, contentType: contentTypes[extension] ?? "application/octet-stream", downloadName: input.fileName }).catch((error) => {
    throw new AppError(
      502,
      error instanceof Error
        ? `Attachment upload failed: ${error.message}`
        : "Attachment upload failed"
    );
  });
  const id = randomUUID();
  await RequestFormAttachment.create({
    id,
    request_form_id: formId,
    file_name: input.fileName,
    file_size: buffer.byteLength,
    file_format: storedExtension,
    azure_blob_key: asset.blobKey,
    azure_etag: asset.etag ?? "",
  });
  return {
    id,
    file_name: input.fileName,
    file_size: buffer.byteLength,
    file_format: extension,
    download_url: requestFormDownloadUrl(asset.blobKey),
  };
}

requestFormsRouter.use(authorizeActiveRole(ROLES.SALES));

requestFormsRouter.get(
  "/:id/monitoring",
  authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.VIEW),
  authorizedBusinessHandler({ resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.VIEW, roles: ["sales"] }, async (auth, req, res) => {
    res.set("Cache-Control", "no-store");
    const form = await RequestForm.findOne({
      where: { id: req.params.id, created_by_subject: auth.userId },
      include: [{ model: RequestFormCourse, as: "courses", required: false }],
    });
    if (!form) throw new AppError(404, "Request Form not found");
    if (form.status !== "APPROVED") throw new AppError(409, "Class monitoring is available after the form is approved");

    const courses = (form.get("courses") as RequestFormCourse[] | undefined) ?? [];
    const registrationStudents = form.form_type === "REGISTRATION"
      ? courses.flatMap((course) => parseRegistrationStudentsHelper(course.special_instruction))
      : [];
    const registrationEmails = new Set(registrationStudents.map((student) => student.email.trim().toLowerCase()).filter(Boolean));

    const trainings = await Training.findAll({
      where: { request_form_id: form.id },
      include: [
        { model: Course, as: "course", attributes: ["name"], required: false },
        { model: TrainingSession, as: "sessions", attributes: ["id", "session_number", "starts_at", "ends_at"], required: false },
      ],
      order: [["created_at", "ASC"]],
    });

    // A Registration Form can join a public class created from another form.
    // Approval records the joined Training ID in its review note.
    const joinedTrainingId = form.form_type === "REGISTRATION"
      ? form.review_note?.match(/:::([0-9a-f-]{36})$/i)?.[1]
      : null;
    if (joinedTrainingId && !trainings.some((training) => training.id === joinedTrainingId)) {
      const joinedTraining = await Training.findByPk(joinedTrainingId, {
        include: [
          { model: Course, as: "course", attributes: ["name"], required: false },
          { model: TrainingSession, as: "sessions", attributes: ["id", "session_number", "starts_at", "ends_at"], required: false },
        ],
      });
      if (joinedTraining) trainings.push(joinedTraining);
    }

    if (!trainings.length) return res.json({ requestForm: { id: form.id, number: form.request_form_number, formType: form.form_type }, items: [] });
    const trainingIds = trainings.map((training) => training.id);
    const trainingParticipants = await Participant.findAll({ where: { training_id: { [Op.in]: trainingIds } }, order: [["full_name", "ASC"]] });
    const allParticipantIds = trainingParticipants.map((participant) => participant.id);
    const subjects = [...new Set(trainingParticipants.map((participant) => participant.student_subject).filter((value): value is string => Boolean(value)))];
    const studentIds = [...new Set(trainingParticipants.map((participant) => participant.student_id).filter((value): value is string => Boolean(value)))];
    const profiles = subjects.length || studentIds.length
      ? await StudentMasterProfile.findAll({ where: { [Op.or]: [...(subjects.length ? [{ keycloak_subject: { [Op.in]: subjects } }] : []), ...(studentIds.length ? [{ id: { [Op.in]: studentIds } }] : [])] }, attributes: ["id", "keycloak_subject", "email"] })
      : [];
    const profileBySubject = new Map(profiles.map((profile) => [profile.keycloak_subject, profile]));
    const profileById = new Map(profiles.map((profile) => [profile.id, profile]));
    const participantProfile = (participant: Participant) => (participant.student_subject ? profileBySubject.get(participant.student_subject) : undefined)
      ?? (participant.student_id ? profileById.get(participant.student_id) : undefined);

    const sessions = trainings.flatMap((training) => (training.get("sessions") as TrainingSession[] | undefined) ?? []);
    const sessionIds = sessions.map((session) => session.id);
    const [attendanceRows, evaluationRows, assessments] = await Promise.all([
      sessionIds.length && allParticipantIds.length
        ? Attendance.findAll({ where: { session_id: { [Op.in]: sessionIds }, participant_id: { [Op.in]: allParticipantIds } }, attributes: ["participant_id", "session_id", "status"] })
        : [],
      allParticipantIds.length
        ? Evaluation.findAll({ where: { participant_id: { [Op.in]: allParticipantIds }, training_id: { [Op.in]: trainingIds } }, attributes: ["participant_id", "training_id"] })
        : [],
      TrainingAssessment.findAll({ where: { training_id: { [Op.in]: trainingIds }, status: "PUBLISHED" }, attributes: ["id", "training_id", "kind"] }),
    ]);
    const assessmentIds = assessments.map((assessment) => assessment.id);
    const submissionRows = assessmentIds.length && allParticipantIds.length
      ? await TrainingAssessmentSubmission.findAll({ where: { assessment_id: { [Op.in]: assessmentIds }, participant_id: { [Op.in]: allParticipantIds } }, attributes: ["assessment_id", "participant_id", "score"] })
      : [];

    const items = trainings.map((training) => {
      const course = training.get("course") as Course | null;
      const trainingSessions = ((training.get("sessions") as TrainingSession[] | undefined) ?? [])
        .slice().sort((left, right) => left.session_number - right.session_number);
      let participants = trainingParticipants.filter((participant) => participant.training_id === training.id);
      if (form.form_type === "REGISTRATION") {
        participants = participants.filter((participant) => {
          if (participant.source_request_form_id) return participant.source_request_form_id === form.id;
          const profile = participantProfile(participant);
          const email = profile?.email?.trim().toLowerCase();
          return Boolean(email && registrationEmails.has(email));
        });
      } else {
        // A public class may also contain participants brought in by other
        // Registration Forms. Keep those participants private to their source Sales.
        participants = participants.filter((participant) =>
          !participant.source_request_form_id || participant.source_request_form_id === form.id,
        );
      }
      const currentAssessments = assessments.filter((assessment) => assessment.training_id === training.id);
      const preTest = currentAssessments.find((assessment) => assessment.kind === "PRE_TEST");
      const postTest = currentAssessments.find((assessment) => assessment.kind === "POST_TEST");
      const submissionsFor = (assessmentId: string | undefined, participantId: string) => assessmentId
        ? submissionRows.find((submission) => submission.assessment_id === assessmentId && submission.participant_id === participantId)
        : undefined;
      return {
        id: training.id,
        name: training.name,
        courseName: course?.name ?? training.name,
        classCode: training.class_code,
        status: training.status,
        trainingType: training.training_type,
        sessions: trainingSessions.map((session) => ({ id: session.id, number: session.session_number, startsAt: session.starts_at })),
        participants: participants.map((participant) => {
          const evaluation = evaluationRows.find((row) => row.training_id === training.id && row.participant_id === participant.id);
          const preSubmission = submissionsFor(preTest?.id, participant.id);
          const postSubmission = submissionsFor(postTest?.id, participant.id);
          return {
            id: participant.id,
            name: participant.full_name,
            attendance: trainingSessions.map((session) => ({
              sessionId: session.id,
              status: attendanceRows.find((row) => row.participant_id === participant.id && row.session_id === session.id)?.status ?? "WAITING",
            })),
            evaluationStatus: evaluation ? "SUBMITTED" : "NOT_SUBMITTED",
            preTest: { status: !preTest ? "NOT_CONFIGURED" : preSubmission ? "SUBMITTED" : "NOT_SUBMITTED", score: preSubmission?.score ?? null },
            postTest: { status: !postTest ? "NOT_CONFIGURED" : postSubmission ? "SUBMITTED" : "NOT_SUBMITTED", score: postSubmission?.score ?? null },
          };
        }),
      };
    });
    return res.json({ requestForm: { id: form.id, number: form.request_form_number, formType: form.form_type }, items });
  }),
);

requestFormsRouter.get(
  "/options",
  authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.CREATE),
  authorizedBusinessHandler(
    { resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.CREATE, roles: ["sales"] },
    async (auth, req, res) => {
      const formType = req.query.formType ?? "REQUEST";
      if (formType !== "REQUEST" && formType !== "REGISTRATION")
        throw new AppError(400, "Invalid form type");
      const [accounts, courses, allQuotations] = await Promise.all([
        Account.findAll({
          where: {
            status: "ACTIVE",
            account_type: formType === "REGISTRATION" ? { [Op.in]: ["CORPORATE", "PERSONAL"] } : "CORPORATE",
          },
          attributes: ["id", "account_code", "name"],
          order: [["name", "ASC"]],
          raw: true,
        }),
        Course.findAll({
          where: { status: "ACTIVE" },
          attributes: ["id", "name", "duration_minutes"],
          order: [["name", "ASC"]],
          raw: true,
        }),
        Quotation.findAll({
          where: { created_by_subject: req.auth!.userId, status: "APPROVED", deleted_at: null },
          include: [
            {
              model: Account,
              as: "account",
              where: { status: "ACTIVE", account_type: "CORPORATE" },
              attributes: ["name"],
              required: true,
            },
          ],
          order: [["updated_at", "DESC"]],
        }),
      ]);
      const allowedTypes =
        formType === "REGISTRATION"
          ? ["PUBLIC", "ONLINE_PUBLIC"]
          : ["PRIVATE", "INHOUSE", "ONLINE_PRIVATE"];
      const quotations = allQuotations.filter((quotation) =>
        allowedTypes.includes(quotation.class_type)
      );
      const picProfileIds = [
        ...new Set(
          quotations
            .map((quotation) => quotation.pic_profile_id)
            .filter((id): id is string => Boolean(id))
        ),
      ];
      const pics = picProfileIds.length
        ? (
          await studentPicClient
            .list(req.auth!, { profileIds: picProfileIds, status: "ALL" })
            .catch(() => ({ items: [] }))
        ).items
        : [];
      return res.json({
        accounts,
        courses,
        quotations: quotations.map((quotation) => ({
          id: quotation.id,
          quotation_code: quotation.quotation_code,
          class_type: quotation.class_type,
          account_name: (quotation.get("account") as Account).name,
          pic_name: pics.find((pic) => pic.id === quotation.pic_profile_id)?.name ?? null,
        })),
      });
    }
  )
);

requestFormsRouter.get(
  "/accounts/:accountId/pics",
  authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.CREATE),
  authorizedBusinessHandler(
    { resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.CREATE, roles: ["sales"] },
    async (auth, req, res) => {
      const account = await Account.findOne({
        where: { id: req.params.accountId, status: "ACTIVE" },
      });
      if (!account) throw new AppError(404, "Account not found");
      const items = (
        await studentPicClient.list(req.auth!, { accountId: req.params.accountId })
      ).items
        .filter(
          (pic) =>
            pic.status !== "INACTIVE" && pic.assignments.some((assignment) => !assignment.ended_at)
        )
        .map(({ id, name, email }) => ({ id, name, email }));
      return res.json({ items });
    }
  )
);

requestFormsRouter.get(
  "/quotations/:quotationId/preview",
  authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.CREATE),
  authorizedBusinessHandler(
    { resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.CREATE, roles: ["sales"] },
    async (auth, req, res) => {
      const { quote, lines } = await approvedQuotation(
        req.params.quotationId,
        req.auth!.userId,
        req.auth!
      );
      const formType = req.query.formType ?? "REQUEST";
      const compatible =
        formType === "REGISTRATION"
          ? ["PUBLIC", "ONLINE_PUBLIC"].includes(quote.class_type)
          : formType === "REQUEST"
            ? ["PRIVATE", "INHOUSE", "ONLINE_PRIVATE"].includes(quote.class_type)
            : false;
      if (!compatible)
        throw new AppError(400, "This approved Quotation does not match the selected form menu");
      return res.json({ quote, lines });
    }
  )
);

requestFormsRouter.get("/", authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.VIEW), authorizedBusinessHandler({ resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.VIEW, roles: ["sales"] }, async (auth, req, res) => {
  const page = pageNumber(req.query.page, 1, 1_000_000); const pageSize = pageNumber(req.query.pageSize, 8, 100);
  if (!page || !pageSize) throw new AppError(400, "Invalid pagination");
  const status = req.query.status ?? "ALL"; const search = req.query.search; const deliveryType = req.query.deliveryType ?? "ALL"; const accountId = req.query.accountId ?? "ALL"; const formType = req.query.formType ?? "REQUEST";
  if (formType !== "REQUEST" && formType !== "REGISTRATION") throw new AppError(400, "Invalid form type");
  if (status !== "ALL" && !["DRAFT", "WAITING", "REVISION", "APPROVED", "CANCELLED"].includes(String(status))) throw new AppError(400, "Invalid Request Form status");
  if (deliveryType !== "ALL" && !["ONLINE", "OFFLINE", "INHOUSE", "HYBRID"].includes(String(deliveryType))) throw new AppError(400, "Invalid Request Form class format");
  if (accountId !== "ALL" && !isUuid(accountId)) throw new AppError(400, "Invalid Request Form account");
  if (search !== undefined && (typeof search !== "string" || search.length > 150)) throw new AppError(400, "Invalid search");
  const where: Record<string, unknown> = { created_by_subject: req.auth!.userId, form_type: formType };
  if (status !== "ALL") where.status = status;
  if (accountId !== "ALL") where.account_id = accountId;
  if (deliveryType !== "ALL") {
    const matchingCourses = await RequestFormCourse.findAll({ where: { class_format: deliveryType }, attributes: ["request_form_id"], raw: true });
    where.id = { [Op.in]: [...new Set(matchingCourses.map((course) => course.request_form_id))] };
  }
  if (search) {
    // Resolve association matches before the paginated query. Sequelize puts
    // joined aliases outside its pagination subquery, so referring to those
    // aliases in the inner WHERE produces PostgreSQL's missing-FROM error.
    const matchingForms = await sequelize.query<{ id: string }>(
      `SELECT rf.id
       FROM request_form AS rf
       WHERE rf.po_reference ILIKE :pattern
          OR EXISTS (
            SELECT 1 FROM quotation AS q
            WHERE q.id = rf.quotation_id AND q.quotation_code ILIKE :pattern
          )
          OR EXISTS (
            SELECT 1 FROM account AS a
            WHERE a.id = rf.account_id AND a.name ILIKE :pattern
          )
          OR EXISTS (
            SELECT 1
            FROM request_form_course AS rfc
            LEFT JOIN course AS c ON c.id = rfc.course_id
            WHERE rfc.request_form_id = rf.id
              AND (c.name ILIKE :pattern OR rfc.proposed_course_name ILIKE :pattern)
          )`,
      { replacements: { pattern: escapeLike(search) }, type: QueryTypes.SELECT },
    );
    const whereSymbols = where as Record<PropertyKey, unknown>;
    whereSymbols[Op.and] = [
      ...((whereSymbols[Op.and] as unknown[] | undefined) ?? []),
      { id: { [Op.in]: [...new Set(matchingForms.map((form) => form.id))] } },
    ];
  }
  const include: any[] = [
    { model: Account, as: "account", attributes: ["name"], required: true },
    { model: Quotation, as: "quotation", attributes: ["quotation_code"], required: false },
    { model: RequestFormCourse, as: "courses", required: false, include: [{ model: Course, as: "course", attributes: ["name"], required: false }, { model: RequestFormSession, as: "sessions", attributes: ["requested_date"], required: false }] },
    { model: RequestFormAttachment, as: "attachments", attributes: ["id"], required: false },
  ];
  const { rows, count } = await RequestForm.findAndCountAll({ where, include, distinct: true, order: [["created_at", "DESC"], ["id", "DESC"]], limit: pageSize, offset: (page - 1) * pageSize });
  const ids = rows.map((row) => row.id);
  const trainings = ids.length ? await Training.findAll({ where: { request_form_id: { [Op.in]: ids } }, attributes: ["id", "request_form_id", "expected_students"], order: [["created_at", "DESC"]], raw: true }) : [];
  const invoiceRows = ids.length ? await Invoice.findAll({ where: { request_form_id: { [Op.in]: ids } }, attributes: ["request_form_id", "status"], raw: true }) : [];
  const invoicesByForm = new Map<string, string[]>();
  for (const invoice of invoiceRows) {
    if (!invoice.request_form_id) continue;
    const statuses = invoicesByForm.get(invoice.request_form_id) ?? [];
    statuses.push(invoice.status);
    invoicesByForm.set(invoice.request_form_id, statuses);
  }
  const picRows = rows.length ? (await studentPicClient.list(req.auth!, { profileIds: [...new Set(rows.map((row) => row.pic_profile_id).filter((id): id is string => Boolean(id)))], status: "ALL" }).catch(() => ({ items: [] }))).items : [];
  const items = rows.map((row) => {
    const account = row.get("account") as Account; const pic = picRows.find((candidate) => candidate.id === row.pic_profile_id); const quotation = row.get("quotation") as Quotation | null;
    const courses = row.get("courses") as RequestFormCourse[]; const attachments = row.get("attachments") as RequestFormAttachment[];
    const names = courses.map((entry) => (entry.get("course") as Course | undefined)?.name ?? entry.proposed_course_name).filter(Boolean);
    const dates = courses.flatMap((entry) => (entry.get("sessions") as RequestFormSession[] | undefined) ?? []).map((session) => String(session.requested_date).slice(0, 10));
    let picName = pic?.name ?? null;
    if (!picName) {
      const match = String(courses[0]?.special_instruction ?? "").match(/^(?:Field )?PIC Name:\s*(.+)$/im);
      if (match) picName = match[1].trim();
    }
    const invoiceStatuses = invoicesByForm.get(row.id) ?? [];
    const invoiceIssued = invoiceStatuses.length > 0 && invoiceStatuses.every((status) => status === "PUBLISHED" || status === "PAID");
    return { id: row.id, request_form_number: row.request_form_number, form_type: row.get("form_type"), quotation_id: row.quotation_id, status: row.status, invoice_issued: invoiceIssued, po_reference: row.po_reference, review_note: row.review_note, created_at: row.created_at, updated_at: row.updated_at, account_name: account.name, pic_name: picName, quotation_code: quotation?.quotation_code ?? null, training_id: trainings.find((training) => training.request_form_id === row.id)?.id ?? null, course_count: courses.length, attachment_count: attachments.length, requested_course: names.join(", "), delivery_type: courses.map((entry) => entry.class_format ?? entry.delivery_type).sort()[0] ?? null, students: courses.reduce((sum, entry) => sum + Number(entry.amount_student), 0) || null, requested_dates: dates.join(",") || null };
  });
  return res.json({ items, page, pageSize, total: count });
}));

requestFormsRouter.get(
  "/:id",
  authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.VIEW),
  authorizedBusinessHandler(
    { resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.VIEW, roles: ["sales"] },
    async (auth, req, res) => res.json(await readForm(req.params.id, req.auth!, req.auth!.userId))
  )
);

requestFormsRouter.post(
  "/",
  authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.CREATE),
  authorizedBusinessHandler(
    { resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.CREATE, roles: ["sales"] },
    async (auth, req, res) => {
      const input = parseInput(req.body);
      let accountId = input.accountId;
      let picId = input.picId;
      let courseInputs = input.courses;
      if (input.quotationId) {
        const { quote, lines } = await approvedQuotation(
          input.quotationId,
          req.auth!.userId,
          req.auth!
        );
        const actualType =
          quote.class_type === "PUBLIC" || quote.class_type === "ONLINE_PUBLIC"
            ? "REGISTRATION"
            : "REQUEST";
        if (input.formType !== actualType)
          throw new AppError(400, "The selected Quotation belongs to a different form type");
        const deliveryType = quote.class_type as DeliveryType;
        accountId = quote.account_id;
        picId = quote.pic_profile_id;
        courseInputs = lines
          .filter((line) => input.courses.some((course) => course.courseId === line.course_id))
          .map((line) => {
            const provided = input.courses.find((course) => course.courseId === line.course_id);
            const classFormat = provided?.classFormat ?? (deliveryType.startsWith("ONLINE") ? "ONLINE" : deliveryType === "INHOUSE" ? "INHOUSE" : "OFFLINE");
            const locationType = classFormat === "ONLINE" ? "ONLINE" : classFormat === "INHOUSE" ? "CLIENT" : "INTERNAL";
            return {
              courseId: line.course_id,
              proposedCourseName: null,
              amountStudent: Number(line.amount_student),
              deliveryType,
              classFormat,
              serviceType: provided?.serviceType ?? "STANDARD",
              language: provided?.language ?? "Indonesia",
              roomRental: provided?.roomRental ?? null,
              roomPc: provided?.roomPc ?? null,
              roomServices: provided?.roomServices ?? [],
              locationType,
              locationName: locationType === "CLIENT" ? (provided?.locationName ?? "") : "",
              locationAddress: locationType === "CLIENT" ? (provided?.locationAddress ?? "") : "",
              specialInstruction: provided?.specialInstruction ?? "",
              sessions: provided?.sessions ?? [],
            };
          });
        if (
          input.courses.some((course) => !lines.some((line) => line.course_id === course.courseId))
        )
          throw new AppError(
            400,
            "Request Form Courses must come from the selected Approved Quotation"
          );
      } else {
        await validateAccountAndPic(accountId, picId, req.auth!, input.formType);
        const allowed =
          input.formType === "REGISTRATION"
            ? ["PUBLIC", "ONLINE_PUBLIC"]
            : ["PRIVATE", "INHOUSE", "ONLINE_PRIVATE"];
        if (courseInputs.some((course) => !allowed.includes(course.deliveryType)))
          throw new AppError(
            400,
            "Course type does not match the selected Request/Registration Form menu"
          );
      }
      await validateCourses(courseInputs);
      const trainingTitle = await deriveTrainingTitle(courseInputs);
      const id = randomUUID();
      const now = new Date();
      await sequelize.transaction(async (transaction) => {
        const requestFormNumber = await nextRequestFormNumber(transaction);
        await RequestForm.create(
          {
            id,
            request_form_number: requestFormNumber,
            form_type: input.formType,
            quotation_id: input.quotationId,
            created_by_subject: req.auth!.userId,
            reviewed_by_subject: null,
            attachment_file: null,
            training_title: trainingTitle,
            request_date: null,
            language: null,
            training_type: null,
            number_student: null,
            room_rental: false,
            special_instruction: null,
            approved_at: null,
            account_id: accountId,
            pic_profile_id: isUuid(picId) ? picId : null,
            field_pic_name: input.quotationId ? null : input.fieldPicName || null,
            field_pic_number: input.quotationId ? null : input.fieldPicNumber || null,
            status: "DRAFT",
            po_reference: input.poReference || null,
            review_note: null,
          },
          { transaction }
        );
        await saveCourses(id, courseInputs, transaction);
        await appendRequestAuditTrail(
          req,
          {
            action: "CREATE",
            objectType: "REQUEST_FORM",
            objectId: id,
            after: {
              status: "DRAFT",
              quotation_id: input.quotationId,
              account_id: accountId,
              pic_profile_id: isUuid(picId) ? picId : null,
              field_pic_name: input.quotationId ? null : input.fieldPicName || null,
              field_pic_number: input.quotationId ? null : input.fieldPicNumber || null,
              course_count: courseInputs.length,
            },
            processName: "request-form-create",
          },
          transaction
        );
      });
      return res.status(201).json(await readForm(id, req.auth!, req.auth!.userId));
    }
  )
);

requestFormsRouter.put(
  "/:id",
  authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.EDIT),
  authorizedBusinessHandler(
    { resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.EDIT, roles: ["sales"] },
    async (auth, req, res) => {
      const old = await RequestForm.findOne({
        where: { id: req.params.id, created_by_subject: req.auth!.userId },
      });
      if (!old) throw new AppError(404, "Request Form not found");
      if (old.status !== "DRAFT" && old.status !== "REVISION")
        throw new AppError(409, "Only a Draft or returned Revision Request Form can be edited");
      const oldCourses = await RequestFormCourse.findAll({
        where: { request_form_id: old.id },
        attributes: ["id"],
      });
      const oldSessions = oldCourses.length
        ? await RequestFormSession.findAll({
            where: { request_form_course_id: { [Op.in]: oldCourses.map((course) => course.id) } },
            attributes: ["requested_date"],
          })
        : [];
      const existingSessionDates = new Set(oldSessions.map((session) => String(session.requested_date).slice(0, 10)));
      const input = parseInput(req.body, existingSessionDates);
      if (input.formType !== old.get("form_type"))
        throw new AppError(400, "Form type cannot be changed");
      let accountId = input.accountId;
      let picId = input.picId;
      let courseInputs = input.courses;
      if (old.quotation_id) {
        if (input.quotationId !== old.quotation_id)
          throw new AppError(400, "The source Approved Quotation cannot be changed");
        const { quote, lines } = await approvedQuotation(
          old.quotation_id,
          req.auth!.userId,
          req.auth!
        );
        if (input.courses.some((course) => !lines.some((row) => row.course_id === course.courseId)))
          throw new AppError(
            400,
            "Only Courses included in the source Approved Quotation can be selected"
          );
        if (!old.account_id || !old.pic_profile_id)
          throw new AppError(409, "The Request Form has no linked Account or PIC");
        accountId = old.account_id;
        picId = old.pic_profile_id;
        courseInputs = input.courses.map((course) => {
          const original = lines.find((row) => row.course_id === course.courseId)!;
          return {
            ...course,
            amountStudent: Number(original.amount_student),
            deliveryType: quote.class_type as DeliveryType,
          };
        });
      } else {
        await validateAccountAndPic(accountId, picId, req.auth!, input.formType);
        const allowed =
          input.formType === "REGISTRATION"
            ? ["PUBLIC", "ONLINE_PUBLIC"]
            : ["PRIVATE", "INHOUSE", "ONLINE_PRIVATE"];
        if (courseInputs.some((course) => !allowed.includes(course.deliveryType)))
          throw new AppError(
            400,
            "Course type does not match the selected Request/Registration Form menu"
          );
      }
      await validateCourses(courseInputs, Boolean(old.quotation_id));
      const trainingTitle = await deriveTrainingTitle(courseInputs);
      const transaction = await sequelize.transaction();
      try {
        const oldCourses = await RequestFormCourse.findAll({
          where: { request_form_id: old.id },
          attributes: ["id"],
          transaction,
        });
        const oldCourseIds = oldCourses.map((course) => course.id);
        if (oldCourseIds.length)
          await RequestFormSession.destroy({
            where: { request_form_course_id: { [Op.in]: oldCourseIds } },
            transaction,
          });
        await RequestFormCourse.destroy({ where: { request_form_id: old.id }, transaction });
        await saveCourses(old.id, courseInputs, transaction);
        await old.update(
          {
            quotation_id: old.quotation_id,
            account_id: accountId,
            pic_profile_id: isUuid(picId) ? picId : null,
            field_pic_name: old.quotation_id ? old.field_pic_name : input.fieldPicName || null,
            field_pic_number: old.quotation_id ? old.field_pic_number : input.fieldPicNumber || null,
            po_reference: input.poReference || null,
            training_title: trainingTitle,
          },
          { transaction }
        );
        const before: Record<string, unknown> = {};
        const after: Record<string, unknown> = {};
        const nextFieldPicName = old.quotation_id ? old.field_pic_name : input.fieldPicName || null;
        const nextFieldPicNumber = old.quotation_id ? old.field_pic_number : input.fieldPicNumber || null;
        if ((old.field_pic_name ?? null) !== (nextFieldPicName ?? null)) {
          before.field_pic_name = old.field_pic_name;
          after.field_pic_name = nextFieldPicName;
        }
        if ((old.field_pic_number ?? null) !== (nextFieldPicNumber ?? null)) {
          before.field_pic_number = old.field_pic_number;
          after.field_pic_number = nextFieldPicNumber;
        }
        if ((old.po_reference ?? null) !== (input.poReference || null)) {
          before.po_reference = old.po_reference;
          after.po_reference = input.poReference || null;
        }
        if (Object.keys(before).length)
          await appendRequestAuditTrail(
            req,
            {
              action: "UPDATE",
              objectType: "REQUEST_FORM",
              objectId: old.id,
              before,
              after,
              processName: "request-form-edit",
            },
            transaction
          );
        await transaction.commit();
      } catch (error) {
        await transaction.rollback();
        throw error;
      }
      return res.json(await readForm(old.id, req.auth!, req.auth!.userId));
    }
  )
);

requestFormsRouter.post(
  "/:id/attachments",
  authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.EDIT),
  authorizedBusinessHandler(
    { resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.EDIT, roles: ["sales"] },
    async (auth, req, res) => {
      const form = await RequestForm.findOne({
        where: { id: req.params.id, created_by_subject: req.auth!.userId },
      });
      if (!form) throw new AppError(404, "Request Form not found");
      if (form.status !== "DRAFT" && form.status !== "REVISION")
        throw new AppError(
          409,
          "Attachments can only be changed on Draft or Revision Request Forms"
        );
      const file = req.body as AttachmentInput;
      if (!file || typeof file.fileName !== "string" || typeof file.contentBase64 !== "string")
        throw new AppError(400, "Choose an attachment file");
      return res.status(201).json({ item: await uploadAttachment(form.id, form.form_type, file) });
    }
  )
);

requestFormsRouter.delete(
  "/:id/attachments/:attachmentId",
  authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.EDIT),
  authorizedBusinessHandler(
    { resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.EDIT, roles: ["sales"] },
    async (auth, req, res) => {
      const form = await RequestForm.findOne({
        where: { id: req.params.id, created_by_subject: req.auth!.userId },
      });
      if (!form) throw new AppError(404, "Request Form not found");
      if (form.status !== "DRAFT" && form.status !== "REVISION")
        throw new AppError(
          409,
          "Attachments can only be changed on Draft or Revision Request Forms"
        );
      const attachment = await RequestFormAttachment.findOne({
        where: { id: req.params.attachmentId, request_form_id: form.id },
      });
      if (!attachment) throw new AppError(404, "Attachment not found");
      await attachment.destroy();
      if (attachment.azure_blob_key.includes("/")) await deleteBlob(attachment.azure_blob_key).catch(() => undefined);
      return res.status(204).end();
    }
  )
);

requestFormsRouter.get(
  "/:id/attachments/:attachmentId",
  authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.VIEW),
  authorizedBusinessHandler(
    { resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.VIEW, roles: ["sales"] },
    async (auth, req, res) => {
      const [form, attachment] = await Promise.all([
        RequestForm.findOne({
          where: { id: req.params.id, created_by_subject: req.auth!.userId },
          attributes: ["id"],
        }),
        RequestFormAttachment.findOne({
          where: { id: req.params.attachmentId, request_form_id: req.params.id },
          attributes: ["azure_blob_key", "file_format"],
        }),
      ]);
      if (!form || !attachment) throw new AppError(404, "Attachment not found");
      return res.json({
        url: requestFormDownloadUrl(attachment.azure_blob_key),
        expiresInSeconds: 300,
      });
    }
  )
);

requestFormsRouter.post(
  "/:id/submit",
  authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.EDIT),
  authorizedBusinessHandler(
    { resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.EDIT, roles: ["sales"] },
    async (auth, req, res) => {
      const detail = await readForm(req.params.id, req.auth!, req.auth!.userId);
      const item = detail.item as RequestFormRow;
      if (item.status !== "DRAFT" && item.status !== "REVISION")
        throw new AppError(409, "Only a Draft or returned Revision Request Form can be submitted");
      if (
        !detail.courses.length ||
        detail.courses.some((course) => !(course.sessions as unknown[]).length)
      )
        throw new AppError(
          400,
          "Add at least one scheduled session for every Course before submitting"
        );
      const before = item.status;
      const revisionSnapshot = (item as any).revision_snapshot;
      const revisionChanges = before === "REVISION" || revisionSnapshot
        ? renderRequestFormRevisionChanges(
            revisionSnapshot,
            detail as unknown as Parameters<typeof renderRequestFormRevisionChanges>[1],
          )
        : undefined;
      const now = new Date();
      const slaDueAt = new Date(now.getTime() + REQUEST_FORM_SLA_DURATION_MS);
      await sequelize.transaction(async (transaction) => {
        const proposedCourses = await RequestFormCourse.findAll({
          where: { request_form_id: item.id, proposed_course_name: { [Op.ne]: null } },
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        for (const proposal of proposedCourses) {
          if (proposal.course_id) continue;
          const name = proposal.proposed_course_name?.trim();
          if (!name) throw new AppError(400, "Enter a Course name before submitting");
          const normalizedName = name.toLowerCase();
          await sequelize.query("SELECT pg_advisory_xact_lock(hashtext(:name))", {
            replacements: { name: normalizedName }, transaction,
          });
          const matchingName = where(fn("lower", fn("btrim", col("name"))), normalizedName);
          let course = await Course.findOne({
            where: { status: "UNASSIGNED", [Op.and]: matchingName }, transaction,
          });
          if (!course) course = await Course.findOne({
            where: { status: "ACTIVE", [Op.and]: matchingName }, transaction,
          });
          if (!course) {
            course = await Course.create({
              id: randomUUID(), name, course_code: null, category_id: null,
              duration_minutes: null, level: null, module_url: null, status: "UNASSIGNED",
            }, { transaction });
            await appendRequestAuditTrail(req, {
              action: "CREATE", objectType: "COURSE", objectId: course.id,
              after: { name, status: "UNASSIGNED", request_form_id: item.id },
              processName: "request-form-propose-course",
            }, transaction);
          }
          await proposal.update({ course_id: course.id }, { transaction });
        }
        await RequestForm.update(
          {
            status: "WAITING",
            review_note: null,
            reviewed_by_subject: null,
            sla_due_at: slaDueAt,
            sla_notified_at: null,
            revision_snapshot: null,
          },
          { where: { id: item.id }, transaction }
        );
        await appendRequestAuditTrail(
          req,
          {
            action: "UPDATE",
            objectType: "REQUEST_FORM",
            objectId: item.id,
            before: { status: before },
            after: { status: "WAITING" },
            processName: "request-form-submit",
          },
          transaction
        );

        try {
          const admins = await keycloakAccountProvisioner.listRoleMembers(ROLES.ADMIN);
          if (admins.length) {
            const formTypeName = (item as any).form_type === "REGISTRATION" ? "Registration Form" : "Request Form";
            const formNumber = item.request_form_number;
            const accountName = (detail as any).account?.name || item.account_name || "";
            const trainingTitle = item.training_title || "";
            const eventKey = `REQUEST_FORM_SUBMITTED:${item.id}:${now.toISOString()}`;
            const notification = await renderInAppNotification(REQUEST_FORM_SUBMITTED_IN_APP_TRIGGER, {
              form_type: formTypeName,
              request_form_number: formNumber,
              account_name: accountName,
              training_title: trainingTitle,
              submitted_at: `${SENT_AT_FORMATTER.format(now)} WIB`,
            }, transaction);
            if (notification) {
              await InAppNotification.bulkCreate(
                admins.map((admin) => ({
                  id: randomUUID(),
                  recipient_subject: admin.userId,
                  event_key: eventKey,
                  title: notification.title,
                  message: notification.message.slice(0, 500),
                  target_path: "/admin/trainings?tab=requested",
                  created_at: now,
                  read_at: null,
                  action_taken_at: null,
                })),
                { transaction }
              );
            }
          }
        } catch (notifErr) {
          console.error("Failed to notify admins of request form submission:", notifErr);
        }
      });

      const formType = (item as any).form_type === "REGISTRATION" ? "REGISTRATION" : "REQUEST";
      const accountName = (detail as any).account?.name || (item as any).account_name || "";
      const trainingTitle = (item as any).training_title || "";

      let submitterName: string | undefined;
      let submitterEmail: string | undefined;
      try {
        const salesIdentity = await keycloakAccountProvisioner.getIdentity(req.auth!.userId);
        submitterName = [salesIdentity.firstName, salesIdentity.lastName].filter(Boolean).join(" ") || salesIdentity.username;
        submitterEmail = salesIdentity.email;
      } catch {
        // Fallback if sales identity is not reachable
      }

      const courses = detail.courses as Array<Record<string, any>>;
      const firstCourse = courses[0];
      const trainingDates = [...new Set(courses.flatMap((course) =>
        (course.sessions ?? []).map((session: any) => session.date instanceof Date ? session.date.toISOString().slice(0, 10) : String(session.date).slice(0, 10))
      ))].sort();
      const deliveryType = String(courses[0]?.class_format ?? "OFFLINE").toUpperCase();
      const studentCount = courses.reduce((sum, course) => sum + Math.max(0, Number(course.amount_student) || 0), 0);
      const location = deliveryType === "INHOUSE"
        ? firstCourse?.location_name || firstCourse?.location_address || (detail.item as any).account_address || ""
        : deliveryType === "ONLINE" ? "Online" : "";

      if (formType === "REQUEST") {
        void requestFormMailAttachments(detail)
          .then((attachments) => sendRequestFormSubmissionEmail({
            requestFormId: item.id,
            senderUserId: req.auth!.userId,
            formType,
            requestFormNumber: item.request_form_number,
            accountName,
            trainingTitle,
            deliveryType,
            trainingDates,
            location,
            studentCount,
            submittedAt: now,
            attachments,
            revisionChanges,
            submittedBy: { name: submitterName, email: submitterEmail },
          }))
          .catch((error) => console.error("[Email Notification] Failed to prepare Request Form email attachments:", error));
      } else {
        console.info("[Email Notification] Registration Form submission email skipped.");
      }

      return res.json({ item: { id: item.id, status: "WAITING" } });
    }
  )
);

requestFormsRouter.post(
  "/:id/withdraw",
  authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.EDIT),
  authorizedBusinessHandler(
    { resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.EDIT, roles: ["sales"] },
    async (auth, req, res) => {
      const transaction = await sequelize.transaction();
      try {
        const form = await RequestForm.findOne({
          where: { id: req.params.id, created_by_subject: req.auth!.userId },
          transaction,
          lock: transaction.LOCK.UPDATE,
        });
        if (!form) throw new AppError(404, "Request Form not found");
        if (form.status !== "WAITING")
          throw new AppError(409, "Only a Waiting Request Form can be withdrawn");
        const revisionSnapshot = createRequestFormRevisionSnapshot(
          await readForm(form.id, req.auth!) as unknown as Parameters<typeof createRequestFormRevisionSnapshot>[0],
        );
        const [updated] = await RequestForm.update(
          {
            status: "DRAFT",
            revision_snapshot: revisionSnapshot,
            review_note: null,
            reviewed_by_subject: null,
            sla_due_at: null,
            sla_notified_at: null,
          },
          {
            where: { id: form.id, created_by_subject: req.auth!.userId, status: "WAITING" },
            transaction,
          }
        );
        if (!updated)
          throw new AppError(409, "The Request Form has already been processed by Admin");
        const actionTakenAt = new Date();
        await InAppNotification.update(
          {
            title: "Request Form Ditarik oleh Sales",
            message: `Request Form ${form.request_form_number} ditarik kembali oleh Sales.`,
            action_taken_at: actionTakenAt,
          },
          {
            where: {
              event_key: { [Op.like]: `%:${form.id}:%` },
              action_taken_at: null,
            },
            transaction,
          }
        );
        await appendRequestAuditTrail(
          req,
          {
            action: "UPDATE",
            objectType: "REQUEST_FORM",
            objectId: form.id,
            before: { status: "WAITING" },
            after: { status: "DRAFT" },
            processName: "request-form-withdraw",
          },
          transaction
        );
        await transaction.commit();
        return res.json({ item: { id: form.id, status: "DRAFT" } });
      } catch (error) {
        await transaction.rollback();
        throw error;
      }
    }
  )
);

requestFormsRouter.delete(
  "/:id",
  authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.DELETE),
  authorizedBusinessHandler(
    { resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.DELETE, roles: ["sales"] },
    async (auth, req, res) => {
      const form = await RequestForm.findOne({
        where: { id: req.params.id, created_by_subject: req.auth!.userId },
      });
      if (!form) throw new AppError(404, "Request Form not found");
      if (form.status !== "DRAFT")
        throw new AppError(409, "Only a Draft Request Form can be deleted");
      const attachments = await RequestFormAttachment.findAll({
        where: { request_form_id: form.id },
        attributes: ["azure_blob_key"],
      });
      await sequelize.transaction(async (transaction) => {
        await appendRequestAuditTrail(
          req,
          {
            action: "DELETE",
            objectType: "REQUEST_FORM",
            objectId: form.id,
            before: {
              status: form.status,
              account_id: form.account_id,
              quotation_id: form.quotation_id,
            },
            processName: "request-form-delete-draft",
          },
          transaction
        );
        const courseRows = await RequestFormCourse.findAll({
          where: { request_form_id: form.id },
          attributes: ["id"],
          transaction,
        });
        await RequestFormAttachment.destroy({ where: { request_form_id: form.id }, transaction });
        if (courseRows.length)
          await RequestFormSession.destroy({
            where: { request_form_course_id: { [Op.in]: courseRows.map((course) => course.id) } },
            transaction,
          });
        await RequestFormCourse.destroy({ where: { request_form_id: form.id }, transaction });
        await form.destroy({ transaction });
      });
      if (attachments.length) {
        await Promise.all(
          attachments.filter((asset) => asset.azure_blob_key.includes("/")).map((asset) => deleteBlob(asset.azure_blob_key).catch(() => undefined))
        );
      }
      return res.status(204).end();
    }
  )
);

requestFormReviewRouter.use(authorizeActiveRole(ROLES.ADMIN));
requestFormReviewRouter.get(
  "/trainings/calendar",
  authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.VIEW),
  authorizedBusinessHandler(
    { resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.VIEW, roles: ["admin"] },
    async (auth, req, res) => {
      const startDate = req.query.startDate;
      const endDate = req.query.endDate;
      const start = validDate(startDate) ? new Date(`${startDate}T00:00:00+07:00`) : null;
      const end = validDate(endDate)
        ? new Date(new Date(`${endDate}T00:00:00+07:00`).getTime() + 86_400_000)
        : null;
      if (!start || !end || end <= start || end.getTime() - start.getTime() > 42 * 86_400_000) {
        throw new AppError(400, "Choose a valid calendar date range no longer than 42 days.");
      }

      const [sessionRows, trainerBookings, unavailableDates, roomReservations] = await Promise.all([
        TrainingSession.findAll({
          where: { starts_at: { [Op.gte]: start, [Op.lt]: end } },
          order: [
            ["starts_at", "ASC"],
            ["session_number", "ASC"],
          ],
          include: [
            {
              model: Training,
              as: "training",
              attributes: [
                "id",
                "name",
                "training_type",
                "expected_students",
                "status",
                "request_form_id",
                "course_id",
              ],
              where: { status: { [Op.in]: ["SCHEDULED", "ONGOING", "COMPLETED"] } },
              required: true,
              include: [
                {
                  model: Course,
                  as: "course",
                  attributes: ["id", "name"],
                  required: true,
                  include: [
                    {
                      model: CourseCategory,
                      as: "category",
                      attributes: ["id", "product_type"],
                      required: true,
                    },
                  ],
                },
                {
                  model: RequestForm,
                  as: "requestForm",
                  attributes: ["request_form_number", "training_title"],
                  required: true,
                },
              ],
            },
            {
              model: BookingRoom,
              as: "roomBookings",
              attributes: ["room_id", "start_time", "end_time"],
              required: false,
              include: [
                {
                  model: Room,
                  as: "room",
                  attributes: ["id", "name", "capacity"],
                  required: false,
                },
              ],
            },
          ],
        }),
        TrainerBooking.findAll({
          where: { booking_date: { [Op.between]: [startDate, endDate] }, status: "BOOKED" },
          order: [["booking_date", "ASC"]],
          raw: true,
        }),
        TrainerUnavailableDate.findAll({
          where: { unavailable_date: { [Op.between]: [startDate, endDate] } },
          order: [["unavailable_date", "ASC"]],
          raw: true,
        }),
        RoomReservation.findAll({
          where: { booking_date: { [Op.between]: [startDate, endDate] }, status: "BOOKED" },
          order: [["booking_date", "ASC"], ["start_time", "ASC"]],
          include: [{ model: Room, as: "room", attributes: ["id", "room_code", "name", "capacity"], required: true }],
        }),
      ]);

      const sessionIds = sessionRows.map((session) => session.id);
      const trainingIds = [...new Set(sessionRows.map((session) => session.training_id))];
      const trainerIds = [
        ...new Set([
          ...trainerBookings.map((booking) => booking.trainer_profile_id),
          ...unavailableDates.map((item) => item.trainer_profile_id),
        ]),
      ];
      const [trainingAssignments, sessionAssignments, participantCounts, bookedTrainerProfiles] =
        await Promise.all([
          trainingIds.length
            ? TrainingTrainerAssignment.findAll({
              where: { training_id: { [Op.in]: trainingIds }, ended_at: null },
              include: [
                {
                  model: TrainerProfile,
                  as: "trainerProfile",
                  attributes: ["id", "name", "email", "specialization"],
                  required: true,
                },
              ],
            })
            : Promise.resolve([]),
          sessionIds.length
            ? SessionTrainerAssignment.findAll({
              where: { session_id: { [Op.in]: sessionIds }, ended_at: null },
              include: [
                {
                  model: TrainerProfile,
                  as: "trainerProfile",
                  attributes: ["id", "name", "email", "specialization"],
                  required: true,
                },
              ],
            })
            : Promise.resolve([]),
          trainingIds.length
            ? (Participant.findAll({
              attributes: ["training_id", [sequelize.fn("COUNT", sequelize.col("id")), "count"]],
              where: { training_id: { [Op.in]: trainingIds } },
              group: ["training_id"],
              raw: true,
            }) as unknown as Promise<Array<{ training_id: string; count: string | number }>>)
            : Promise.resolve([]),
          trainerIds.length
            ? TrainerProfile.findAll({
              where: { id: { [Op.in]: trainerIds } },
              attributes: ["id", "name", "email", "specialization"],
            })
            : Promise.resolve([]),
        ]);

      const trainerFor = (row: TrainingSession) => {
        const direct = trainingAssignments
          .filter((assignment) => assignment.training_id === row.training_id)
          .map((assignment) => assignment.get("trainerProfile") as TrainerProfile);
        const assignedToSession = sessionAssignments
          .filter((assignment) => assignment.session_id === row.id)
          .map((assignment) => assignment.get("trainerProfile") as TrainerProfile);
        return [
          ...new Map(
            [...direct, ...assignedToSession].map((profile) => [
              profile.id,
              {
                id: profile.id,
                name: profile.name ?? profile.email ?? "Trainer",
                specialization: profile.specialization,
              },
            ])
          ).values(),
        ];
      };
      const countByTraining = new Map(
        participantCounts.map((entry) => [entry.training_id, Number(entry.count)])
      );
      const items = sessionRows.map((session) => {
        const training = session.get("training") as Training;
        const course = training.get("course") as Course;
        const category = course.get("category") as CourseCategory;
        const requestForm = training.get("requestForm") as RequestForm;
        const roomBooking = (session.get("roomBookings") as BookingRoom[]).find(Boolean);
        const room = roomBooking?.get("room") as Room | undefined;
        return {
          sessionId: session.id,
          sessionNumber: session.session_number,
          startsAt: session.starts_at,
          endsAt: session.ends_at,
          classLocation: session.class_location,
          trainingId: training.id,
          title: training.name,
          trainingType: training.training_type,
          status: training.status,
          expectedStudents: training.expected_students,
          participantCount: countByTraining.get(training.id) ?? 0,
          requestFormNumber: requestForm.request_form_number,
          courseName: course.name,
          categoryId: category.id,
          categoryName: category.product_type,
          room: room ? { id: room.id, name: room.name, capacity: room.capacity } : null,
          roomStartTime: roomBooking?.start_time ?? null,
          roomEndTime: roomBooking?.end_time ?? null,
          trainers: trainerFor(session),
        };
      });
      const profileById = new Map(bookedTrainerProfiles.map((profile) => [profile.id, profile]));
      const standaloneTrainerBookings = trainerBookings.map((booking) => {
        const profile = profileById.get(booking.trainer_profile_id);
        return {
          id: booking.id,
          date: String(booking.booking_date).slice(0, 10),
          trainerId: booking.trainer_profile_id,
          trainerName: profile?.name ?? profile?.email ?? "Trainer",
          specialization: profile?.specialization ?? "",
          reason:
            booking.reason === "OTHERS"
              ? (booking.reason_detail ?? "Others")
              : String(booking.reason)
                .toLowerCase()
                .replace(/^./, (letter) => letter.toUpperCase()),
          detailBooking: booking.detail_booking,
        };
      });
      const standaloneUnavailableDates = unavailableDates.map((item) => {
        const profile = profileById.get(item.trainer_profile_id);
        return {
          id: item.id,
          date: String(item.unavailable_date).slice(0, 10),
          trainerId: item.trainer_profile_id,
          trainerName: profile?.name ?? profile?.email ?? "Trainer",
          reason: item.reason,
        };
      });
      const standaloneRoomBookings = roomReservations.map((booking) => {
        const room = booking.get("room") as Room;
        return {
          id: booking.id,
          date: String(booking.booking_date).slice(0, 10),
          roomId: booking.room_id,
          roomCode: room.room_code,
          roomName: room.name,
          roomCapacity: room.capacity,
          startTime: booking.start_time.slice(0, 5),
          endTime: booking.end_time.slice(0, 5),
          reason: booking.reason === "OTHERS" ? booking.reason_detail ?? "Other booking" : booking.reason,
          detailBooking: booking.detail_booking,
        };
      });
      return res.json({
        items,
        trainerBookings: standaloneTrainerBookings,
        unavailableDates: standaloneUnavailableDates,
        roomBookings: standaloneRoomBookings,
      });
    }
  )
);

requestFormReviewRouter.get("/trainings/:id/detail", authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.VIEW), authorizedBusinessHandler({ resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.VIEW, roles: ["admin"] }, async (auth, req, res) => {
  const training = await Training.findByPk(req.params.id, {
    include: [
      { model: RequestForm, as: "requestForm", required: true },
      { model: Account, as: "account", required: true, include: [{ model: Industry, as: "industry", required: false }] },
      { model: Course, as: "course", required: true },
      { model: TrainingSession, as: "sessions", required: false, include: [{ model: BookingRoom, as: "roomBookings", required: false, include: [{ model: Room, as: "room", required: false }] }] },
      { model: TrainingTrainerAssignment, as: "trainerAssignments", where: { ended_at: null }, required: false, include: [{ model: TrainerProfile, as: "trainerProfile", required: true }] },
    ]
  });
  if (!training) throw new AppError(404, "Training not found");

  const additionalFormRows = await RequestForm.findAll({
    where: {
      id: { [Op.ne]: training.request_form_id },
      [Op.or]: [
        { review_note: { [Op.like]: `%:::${training.id}%` } },
        { review_note: `Approved into existing class ${training.class_code}` },
        { review_note: { [Op.like]: `Approved into existing class ${training.class_code}%` } },
      ],
    },
    attributes: ["id"],
    order: [["created_at", "ASC"]],
  });

  const mergedCancelledTrainings = await Training.findAll({
    where: {
      status: "CANCELLED",
      request_form_id: { [Op.ne]: null },
      [Op.or]: [
        { trainer_report_note: { [Op.like]: `%:::${training.id}%` } },
        { trainer_report_note: { [Op.like]: `Merged into training ${training.class_code}%` } },
      ],
    },
    attributes: ["request_form_id"],
  });

  const allFormIds = [
    ...new Set([
      training.request_form_id,
      ...additionalFormRows.map((r) => r.id),
      ...mergedCancelledTrainings.map((t) => t.request_form_id),
    ]),
  ].filter((id): id is string => Boolean(id));

  const formDetails = await Promise.all(allFormIds.map((id) => readForm(id, req.auth!)));
  const form = formDetails[0] ?? (await readForm(training.request_form_id, req.auth!));
  const account = training.get("account") as Account; const industry = account.get("industry") as Industry | null;
  const course = training.get("course") as Course;
  const bookRows = await Book.findAll({ where: { course_id: course.id }, attributes: ["id", "file_url", "azure_blob_key", "created_at"], order: [["created_at", "DESC"], ["id", "DESC"]], raw: true });
  const bookOptions = bookRows.map((book) => {
    const createdAt = book.created_at instanceof Date ? book.created_at : new Date(String(book.created_at));
    const label = Number.isNaN(createdAt.getTime()) ? "Book" : `V ${createdAt.getUTCDate()}.${createdAt.getUTCMonth() + 1}.${createdAt.getUTCFullYear()}`;
    const downloadUrl = syllabusDownloadUrl(book.azure_blob_key) || book.file_url;
    return { id: book.id, label, file_url: downloadUrl };
  });
  const activeTrainerAssignments = (training.get("trainerAssignments") as TrainingTrainerAssignment[]) ?? [];
  const primaryTrainerAssignment = activeTrainerAssignments
    .filter((assignment) => assignment.assignment_type === "PRIMARY")
    .sort((a, b) => b.assigned_at.getTime() - a.assigned_at.getTime())[0];
  const trainer = primaryTrainerAssignment?.get("trainerProfile") as TrainerProfile | undefined;
  const coTrainers = activeTrainerAssignments
    .filter((assignment) => assignment.assignment_type === "ASSISTANT")
    .map((assignment) => {
      const profile = assignment.get("trainerProfile") as TrainerProfile;
      return { id: profile.id, name: profile.name ?? profile.email };
    });
  const sessionRows = training.get("sessions") as TrainingSession[];
  const booking = sessionRows.flatMap((session) => session.get("roomBookings") as BookingRoom[]).map((row) => row.get("room") as Room | null).find(Boolean);
  const sessions = sessionRows.sort((a, b) => a.session_number - b.session_number).map(({ id, session_number, starts_at, ends_at, class_location }) => ({ id, session_number, starts_at, ends_at, class_location }));
  const assignedBook = bookOptions.find((item) => item.id === training.book_id);

  let isMerged = false;
  let mergedIntoClassCode: string | null = null;
  let mergedIntoTrainingId: string | null = null;
  let mergedIntoTrainingName: string | null = null;

  if (training.status === "CANCELLED" && training.trainer_report_note?.includes("Merged into training")) {
    isMerged = true;
    const rawNote = training.trainer_report_note;
    const match = rawNote.match(/Merged into training\s+([^\s:]+)(?:::([0-9a-fA-F-]+))?/);
    if (match) {
      mergedIntoClassCode = match[1];
      if (match[2]) {
        mergedIntoTrainingId = match[2];
        const target = await Training.findByPk(mergedIntoTrainingId, { attributes: ["id", "class_code", "name"] });
        mergedIntoTrainingName = target?.name ?? null;
        if (target?.class_code) mergedIntoClassCode = target.class_code;
      } else {
        const target = await Training.findOne({
          where: { class_code: mergedIntoClassCode },
          attributes: ["id", "class_code", "name"],
          order: [["created_at", "DESC"]],
        });
        if (target) {
          mergedIntoTrainingId = target.id;
          mergedIntoTrainingName = target.name;
        }
      }
    }
  }

  const sessionDates = [...new Set(sessions.map((s) => localDateTimeParts(new Date(s.starts_at)).date))];
  const trainerProfiles = await TrainerProfile.findAll({
    where: { status: "ACTIVE" },
    attributes: ["id", "name", "email", "status", "rating"],
    order: [["name", "ASC"]],
    raw: true,
  });
  const rawRooms = await Room.findAll({
    where: { status: "ACTIVE" },
    attributes: ["id", "room_code", "name", "capacity", "facilities"],
    order: [["capacity", "ASC"], ["name", "ASC"]],
    raw: true,
  });

  const overlappingSessions = sessionDates.length ? await sessionsOnDates(sessionDates) : [];
  const otherSessionIds = overlappingSessions.filter((s) => s.training_id !== training.id).map((s) => s.id);
  const otherTrainingIds = [...new Set(overlappingSessions.filter((s) => s.training_id !== training.id).map((s) => s.training_id))];

  const [trainerBookings, trainerUnavailableDates, otherTrainerAssignments, otherSessionTrainers, roomReservations, roomSessionBookings] = await Promise.all([
    trainerProfiles.length && sessionDates.length
      ? TrainerBooking.findAll({
          where: {
            trainer_profile_id: { [Op.in]: trainerProfiles.map((t) => t.id) },
            booking_date: { [Op.in]: sessionDates },
            status: "BOOKED",
          },
          attributes: ["trainer_profile_id"],
          raw: true,
        })
      : Promise.resolve([]),
    trainerProfiles.length && sessionDates.length
      ? TrainerUnavailableDate.findAll({
          where: {
            trainer_profile_id: { [Op.in]: trainerProfiles.map((t) => t.id) },
            unavailable_date: { [Op.in]: sessionDates },
          },
          attributes: ["trainer_profile_id"],
          raw: true,
        })
      : Promise.resolve([]),
    otherTrainingIds.length
      ? TrainingTrainerAssignment.findAll({
          where: { training_id: { [Op.in]: otherTrainingIds }, ended_at: null },
          attributes: ["trainer_profile_id"],
          raw: true,
        })
      : Promise.resolve([]),
    otherSessionIds.length
      ? SessionTrainerAssignment.findAll({
          where: { session_id: { [Op.in]: otherSessionIds }, ended_at: null },
          attributes: ["trainer_profile_id"],
          raw: true,
        })
      : Promise.resolve([]),
    sessionDates.length
      ? RoomReservation.findAll({
          where: { booking_date: { [Op.in]: sessionDates }, status: "BOOKED" },
          attributes: ["room_id"],
          raw: true,
        })
      : Promise.resolve([]),
    otherSessionIds.length
      ? BookingRoom.findAll({
          where: { session_id: { [Op.in]: otherSessionIds } },
          attributes: ["room_id"],
          raw: true,
        })
      : Promise.resolve([]),
  ]);

  const bookedTrainerIds = new Set([
    ...trainerBookings.map((b) => b.trainer_profile_id),
    ...trainerUnavailableDates.map((u) => u.trainer_profile_id),
    ...otherTrainerAssignments.map((a) => a.trainer_profile_id),
    ...otherSessionTrainers.map((a) => a.trainer_profile_id),
  ]);

  const bookedRoomIds = new Set([
    ...roomReservations.map((r) => r.room_id),
    ...roomSessionBookings.map((r) => r.room_id),
  ]);

  const trainerOptions = trainerProfiles.map((t) => ({
    id: t.id,
    name: t.name ?? t.email,
    email: t.email,
    rating: Number(t.rating ?? 0),
    is_booked: bookedTrainerIds.has(t.id),
  }));

  const roomOptions = rawRooms.map((r) => ({
    id: r.id,
    room_code: r.room_code,
    name: r.name,
    capacity: r.capacity,
    facilities: r.facilities,
    is_booked: bookedRoomIds.has(r.id),
  }));

  return res.json({
    training: {
      ...training.toJSON(),
      training_dates: trainingDates(sessions.map((session) => session.starts_at)),
      course_name: course.name,
      account_name: account.name,
      industry_id: account.industry_id,
      industry_name: industry?.name ?? null,
      pic_name: form.item.pic_name,
      pic_email: form.item.pic_email,
      trainer_id: trainer?.id ?? null,
      trainer_name: trainer?.name ?? null,
      co_trainers: coTrainers,
      co_trainer_ids: coTrainers.map((item) => item.id),
      trainer_options: trainerOptions,
      room_id: booking?.id ?? null,
      room_name: booking?.name ?? null,
      room_capacity: booking?.capacity ?? null,
      room_options: roomOptions,
      book_id: training.book_id,
      book_label: assignedBook?.label ?? null,
      book_url: assignedBook?.file_url ?? null,
      book_options: bookOptions,
      is_merged: isMerged,
      merged_into_class_code: mergedIntoClassCode,
      merged_into_training_id: mergedIntoTrainingId,
      merged_into_training_name: mergedIntoTrainingName,
      // For backwards compatibility:
      syllabus_id: training.book_id,
      syllabus_label: assignedBook?.label ?? null,
      syllabus_url: assignedBook?.file_url ?? null,
      syllabus_options: bookOptions,
    },
    form,
    forms: formDetails,
    sessions,
  });
}));
requestFormReviewRouter.patch("/trainings/:id/trainer", authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.EDIT), authorizedBusinessHandler({ resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.EDIT, roles: ["admin"] }, async (auth, req, res) => {
  const trainerId = req.body?.trainerId;
  const keepPreviousAsCoTrainer = req.body?.keepPreviousAsCoTrainer !== false;
  if (!isUuid(trainerId)) throw new AppError(400, "Choose a valid Trainer");
  const trainer = await TrainerProfile.findByPk(trainerId, { attributes: ["id", "name", "email", "status"] });
  if (!trainer || trainer.status !== "ACTIVE") throw new AppError(404, "Active Trainer not found");

  const changed = await sequelize.transaction(async (transaction) => {
    const training = await Training.findByPk(req.params.id, { attributes: ["id", "name", "class_code", "status"], transaction, lock: transaction.LOCK.UPDATE });
    if (!training) throw new AppError(404, "Training not found");
    if (!["SCHEDULED", "ONGOING"].includes(training.status)) throw new AppError(409, "Trainer can only be changed while the Training is scheduled or running");

    const sessionRows = await TrainingSession.findAll({
      where: { training_id: training.id },
      attributes: ["id", "starts_at", "ends_at"],
      transaction,
    });
    const sessionDates = [...new Set(sessionRows.map((s) => localDateTimeParts(new Date(s.starts_at)).date))];

    if (sessionDates.length) {
      const overlappingSessions = await sessionsOnDates(sessionDates);
      const otherSessionIds = overlappingSessions.filter((s) => s.training_id !== training.id).map((s) => s.id);
      const otherTrainingIds = [...new Set(overlappingSessions.filter((s) => s.training_id !== training.id).map((s) => s.training_id))];

      const [trainerBooking, trainerUnavailable, otherTrainingAssignment, otherSessionTrainer] = await Promise.all([
        TrainerBooking.findOne({
          where: { trainer_profile_id: trainer.id, booking_date: { [Op.in]: sessionDates }, status: "BOOKED" },
          attributes: ["id"],
          transaction,
        }),
        TrainerUnavailableDate.findOne({
          where: { trainer_profile_id: trainer.id, unavailable_date: { [Op.in]: sessionDates } },
          attributes: ["id"],
          transaction,
        }),
        otherTrainingIds.length
          ? TrainingTrainerAssignment.findOne({
              where: { training_id: { [Op.in]: otherTrainingIds }, trainer_profile_id: trainer.id, ended_at: null },
              attributes: ["id"],
              transaction,
            })
          : Promise.resolve(null),
        otherSessionIds.length
          ? SessionTrainerAssignment.findOne({
              where: { session_id: { [Op.in]: otherSessionIds }, trainer_profile_id: trainer.id, ended_at: null },
              attributes: ["id"],
              transaction,
            })
          : Promise.resolve(null),
      ]);

      if (trainerBooking || trainerUnavailable || otherTrainingAssignment || otherSessionTrainer) {
        throw new AppError(409, "Trainer is already booked on the scheduled training date(s)");
      }
    }

    const currentAssignments = await TrainingTrainerAssignment.findAll({
      where: { training_id: training.id, ended_at: null },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    const currentPrimary = currentAssignments
      .filter((assignment) => assignment.assignment_type === "PRIMARY")
      .sort((a, b) => b.assigned_at.getTime() - a.assigned_at.getTime())[0];
    const beforeTrainerId = currentPrimary?.trainer_profile_id ?? null;
    const beforeCoTrainerIds = [...new Set(currentAssignments
      .filter((assignment) => assignment.assignment_type === "ASSISTANT")
      .map((assignment) => assignment.trainer_profile_id))];
    if (beforeTrainerId === trainer.id) return { previousTrainerId: beforeTrainerId };
    const now = new Date();
    await TrainingTrainerAssignment.update(
      { ended_at: now, ended_by_subject: req.auth!.userId },
      { where: { training_id: training.id, assignment_type: "PRIMARY", ended_at: null }, transaction },
    );
    const selectedAssistant = currentAssignments.find((assignment) => assignment.trainer_profile_id === trainer.id && assignment.assignment_type === "ASSISTANT");
    if (selectedAssistant) await selectedAssistant.update({ ended_at: now, ended_by_subject: req.auth!.userId }, { transaction });
    await TrainingTrainerAssignment.create({
      id: randomUUID(),
      training_id: training.id,
      trainer_profile_id: trainer.id,
      assignment_type: "PRIMARY",
      assigned_at: now,
      ended_at: null,
      assigned_by_subject: req.auth!.userId,
      ended_by_subject: null,
    }, { transaction });
    if (keepPreviousAsCoTrainer && beforeTrainerId && beforeTrainerId !== trainer.id && !currentAssignments.some((assignment) => assignment.trainer_profile_id === beforeTrainerId && assignment.assignment_type === "ASSISTANT")) {
      await TrainingTrainerAssignment.create({
        id: randomUUID(), training_id: training.id, trainer_profile_id: beforeTrainerId,
        assignment_type: "ASSISTANT", assigned_at: now, ended_at: null,
        assigned_by_subject: req.auth!.userId, ended_by_subject: null,
      }, { transaction });
    }

    await updateAccumulatedTrainerRating(trainer.id, transaction);
    if (beforeTrainerId && beforeTrainerId !== trainer.id) await updateAccumulatedTrainerRating(beforeTrainerId, transaction);

    await appendRequestAuditTrail(req, {
      action: "UPDATE",
      objectType: "TRAINING",
      objectId: training.id,
      before: { trainer_id: beforeTrainerId, co_trainer_ids: beforeCoTrainerIds },
      after: {
        trainer_id: trainer.id,
        co_trainer_ids: [...new Set([
          ...currentAssignments
            .filter((assignment) => assignment.assignment_type === "ASSISTANT" && assignment.trainer_profile_id !== trainer.id)
            .map((assignment) => assignment.trainer_profile_id),
          ...(keepPreviousAsCoTrainer && beforeTrainerId && beforeTrainerId !== trainer.id ? [beforeTrainerId] : []),
        ])],
      },
      processName: "training-change-trainer",
    }, transaction);
    return { previousTrainerId: beforeTrainerId };
  });

  return res.json({ item: { trainer_id: trainer.id, trainer_name: trainer.name ?? trainer.email, previous_trainer_id: changed.previousTrainerId } });
}));

requestFormReviewRouter.put("/trainings/:id/co-trainers", authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.EDIT), authorizedBusinessHandler({ resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.EDIT, roles: ["admin"] }, async (auth, req, res) => {
  const coTrainerIds = req.body?.coTrainerIds;
  if (!Array.isArray(coTrainerIds) || coTrainerIds.some((id: unknown) => !isUuid(id)) || new Set(coTrainerIds).size !== coTrainerIds.length) {
    throw new AppError(400, "Choose a valid, unique co-trainer list.");
  }

  const result = await sequelize.transaction(async (transaction) => {
    const training = await Training.findByPk(req.params.id, { attributes: ["id", "class_code", "status"], transaction, lock: transaction.LOCK.UPDATE });
    if (!training) throw new AppError(404, "Training not found");
    if (!["SCHEDULED", "ONGOING"].includes(training.status)) throw new AppError(409, "Co-trainers can only be changed while the Training is scheduled or running");

    const activeAssignments = await TrainingTrainerAssignment.findAll({ where: { training_id: training.id, ended_at: null }, transaction, lock: transaction.LOCK.UPDATE });
    const primaryIds = activeAssignments.filter((assignment) => assignment.assignment_type === "PRIMARY").map((assignment) => assignment.trainer_profile_id);
    if (!primaryIds.length) throw new AppError(409, "Assign a primary Trainer before managing co-trainers.");
    if (coTrainerIds.some((id: string) => primaryIds.includes(id))) throw new AppError(400, "The primary Trainer cannot also be selected as a co-trainer.");

    const profiles = coTrainerIds.length ? await TrainerProfile.findAll({ where: { id: { [Op.in]: coTrainerIds }, status: "ACTIVE" }, attributes: ["id", "name", "email"], transaction, lock: transaction.LOCK.UPDATE }) : [];
    if (profiles.length !== coTrainerIds.length) throw new AppError(409, "A selected co-trainer is no longer active.");
    const sessions = await TrainingSession.findAll({ where: { training_id: training.id }, attributes: ["id", "starts_at", "ends_at"], order: [["starts_at", "ASC"]], transaction });
    if (!sessions.length) throw new AppError(409, "Training has no scheduled sessions.");
    const dates = [...new Set(sessions.map((session) => localDateTimeParts(new Date(session.starts_at)).date))];
    const existingCoIds = [...new Set(activeAssignments.filter((assignment) => assignment.assignment_type === "ASSISTANT").map((assignment) => assignment.trainer_profile_id))];

    for (const trainerId of coTrainerIds as string[]) {
      const unavailable = await trainerUnavailableConflicts(trainerId, dates, transaction);
      if (unavailable.length) throw new AppError(409, `A selected co-trainer is marked unavailable on ${displayDate(String(unavailable[0].unavailable_date).slice(0, 10))}.`);
      for (const session of sessions) {
        const start = localDateTimeParts(new Date(session.starts_at));
        const end = localDateTimeParts(new Date(session.ends_at));
        const conflicts = await trainerScheduleConflicts(trainerId, [start.date], start.time, end.time, transaction, training.id);
        if (conflicts.classes.length || conflicts.bookings.length) throw new AppError(409, `A selected co-trainer has a conflicting class or booking on ${displayDate(start.date)}.`);
      }
      const sessionAssignment = await SessionTrainerAssignment.findOne({ where: { trainer_profile_id: trainerId, session_id: { [Op.in]: sessions.map((session) => session.id) }, ended_at: null }, attributes: ["id"], transaction, lock: transaction.LOCK.UPDATE });
      if (sessionAssignment && !existingCoIds.includes(trainerId)) throw new AppError(409, "A selected trainer already has a separate session assignment in this Training.");
    }

    const requested = new Set(coTrainerIds as string[]);
    const now = new Date();
    const removed = activeAssignments.filter((assignment) => assignment.assignment_type === "ASSISTANT" && !requested.has(assignment.trainer_profile_id));
    for (const assignment of removed) await assignment.update({ ended_at: now, ended_by_subject: auth.userId }, { transaction });
    const toAdd = [...requested].filter((id) => !existingCoIds.includes(id));
    if (toAdd.length) await TrainingTrainerAssignment.bulkCreate(toAdd.map((trainer_profile_id) => ({
      id: randomUUID(), training_id: training.id, trainer_profile_id, assignment_type: "ASSISTANT" as const,
      assigned_at: now, ended_at: null, assigned_by_subject: auth.userId, ended_by_subject: null,
    })), { transaction });

    if (removed.length || toAdd.length) await appendRequestAuditTrail(req, {
      action: "UPDATE", objectType: "TRAINING", objectId: training.id,
      before: { primary_trainer_ids: primaryIds, co_trainer_ids: existingCoIds },
      after: { primary_trainer_ids: primaryIds, co_trainer_ids: [...requested] },
      processName: "training-update-co-trainers",
    }, transaction);
    return profiles.map((profile) => ({ id: profile.id, name: profile.name ?? profile.email }));
  });
  return res.json({ item: { co_trainers: result } });
}));
requestFormReviewRouter.patch("/trainings/:id/room", authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.EDIT), authorizedBusinessHandler({ resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.EDIT, roles: ["admin"] }, async (auth, req, res) => {
  const roomId = req.body?.roomId;
  if (roomId !== null && !isUuid(roomId)) throw new AppError(400, "Choose a valid Room");

  let room: Room | null = null;
  if (roomId) {
    room = await Room.findByPk(roomId, { attributes: ["id", "room_code", "name", "capacity", "status"] });
    if (!room || room.status !== "ACTIVE") throw new AppError(404, "Active Room not found");
  }

  await sequelize.transaction(async (transaction) => {
    const training = await Training.findByPk(req.params.id, {
      attributes: ["id", "name", "class_code", "status"],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!training) throw new AppError(404, "Training not found");
    if (!["SCHEDULED", "ONGOING"].includes(training.status)) throw new AppError(409, "Room can only be changed while the Training is scheduled or running");

    const sessionRows = await TrainingSession.findAll({
      where: { training_id: training.id },
      attributes: ["id", "starts_at", "ends_at"],
      transaction,
    });
    const sessionIds = sessionRows.map((s) => s.id);
    const sessionDates = [...new Set(sessionRows.map((s) => localDateTimeParts(new Date(s.starts_at)).date))];

    if (room && sessionDates.length) {
      const overlappingSessions = await sessionsOnDates(sessionDates);
      const otherSessionIds = overlappingSessions.filter((s) => s.training_id !== training.id).map((s) => s.id);

      const [roomReservation, roomSessionBooking] = await Promise.all([
        RoomReservation.findOne({
          where: { room_id: room.id, booking_date: { [Op.in]: sessionDates }, status: "BOOKED" },
          attributes: ["id"],
          transaction,
        }),
        otherSessionIds.length
          ? BookingRoom.findOne({
              where: { session_id: { [Op.in]: otherSessionIds }, room_id: room.id },
              attributes: ["id"],
              transaction,
            })
          : Promise.resolve(null),
      ]);

      if (roomReservation || roomSessionBooking) {
        throw new AppError(409, "Room is already booked on the scheduled training date(s)");
      }
    }

    const currentBookings = sessionIds.length ? await BookingRoom.findAll({
      where: { session_id: { [Op.in]: sessionIds } },
      attributes: ["id", "room_id", "session_id"],
      transaction,
      lock: transaction.LOCK.UPDATE,
    }) : [];

    const beforeRoomId = currentBookings[0]?.room_id ?? null;

    if (sessionIds.length) {
      await BookingRoom.destroy({ where: { session_id: { [Op.in]: sessionIds } }, transaction });
    }

    if (room && sessionRows.length) {
      const newBookings = sessionRows.map((session) => {
        const startsAt = localDateTimeParts(new Date(session.starts_at));
        const endsAt = localDateTimeParts(new Date(session.ends_at));
        return {
          id: randomUUID(),
          session_id: session.id,
          room_id: room!.id,
          booking_name: String(training.name).slice(0, 150),
          detail_booking: `Training ${training.class_code}`,
          start_time: `${startsAt.time}:00`,
          end_time: `${endsAt.time}:00`,
        };
      });
      await BookingRoom.bulkCreate(newBookings, { transaction });
    }

    await appendRequestAuditTrail(req, {
      action: "UPDATE",
      objectType: "TRAINING",
      objectId: training.id,
      before: { room_id: beforeRoomId },
      after: { room_id: room?.id ?? null },
      processName: "training-change-room",
    }, transaction);
  });

  return res.json({
    item: {
      room_id: room?.id ?? null,
      room_name: room?.name ?? null,
      room_capacity: room?.capacity ?? null,
    },
  });
}));
requestFormReviewRouter.patch("/trainings/:id/book", authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.EDIT), authorizedBusinessHandler({ resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.EDIT, roles: ["admin"] }, async (auth, req, res) => {
  const bookId = req.body?.bookId;
  if (!isUuid(bookId)) throw new AppError(400, "Choose a valid Book");
  await sequelize.transaction(async (transaction) => {
    const training = await Training.findByPk(req.params.id, { attributes: ["id", "course_id", "book_id", "status"], transaction, lock: transaction.LOCK.UPDATE });
    if (!training) throw new AppError(404, "Training not found");
    if (!["SCHEDULED", "ONGOING"].includes(training.status)) throw new AppError(409, "Book can only be assigned while the Training is scheduled or running");
    const book = await Book.findOne({ where: { id: bookId, course_id: training.course_id }, attributes: ["id"], transaction, lock: transaction.LOCK.UPDATE });
    if (!book) throw new AppError(409, "Choose a Book belonging to this Training Course");
    const beforeBookId = training.book_id;
    await training.update({ book_id: book.id }, { transaction });
    await appendRequestAuditTrail(req, { action: "UPDATE", objectType: "TRAINING", objectId: training.id, before: { book_id: beforeBookId }, after: { book_id: book.id }, processName: "training-assign-book" }, transaction);
  });
  return res.json({ item: { book_id: bookId } });
}));
async function getTrainingParticipantsWithAttendance(trainingId: string) {
  await recordExpiredAttendance().catch(() => { });
  const participants = await Participant.findAll({ where: { training_id: trainingId }, order: [["registered_at", "ASC"], ["full_name", "ASC"]] });
  const profiles = participants.length ? await StudentMasterProfile.findAll({
    where: { keycloak_subject: { [Op.in]: participants.map((participant) => participant.student_subject).filter((subject): subject is string => Boolean(subject)) } },
    include: [{ model: Account, as: "account", attributes: ["name"], required: false }],
    raw: true,
    nest: true
  }) : [];

  const sessions = await TrainingSession.findAll({
    where: { training_id: trainingId },
    attributes: ["id", "session_number", "starts_at", "ends_at"],
    order: [["session_number", "ASC"]]
  });
  const sessionIds = sessions.map(s => s.id);
  const attendances = (sessionIds.length && participants.length) ? await Attendance.findAll({
    where: {
      participant_id: { [Op.in]: participants.map(p => p.id) },
      session_id: { [Op.in]: sessionIds }
    },
    attributes: ["id", "participant_id", "session_id", "status", "checkin_time"]
  }) : [];

  const totalSessions = sessions.length;

  return participants.map((participant) => {
    const profile = profiles.find((row) => row.keycloak_subject === participant.student_subject) as any;
    const participantAttendances = attendances.filter(a => a.participant_id === participant.id);
    const attendedCount = participantAttendances.filter(a => a.status === "PRESENT" || a.status === "LATE").length;
    const absentCount = participantAttendances.filter(a => a.status === "ABSENT").length;
    const attendancePercentage = totalSessions > 0 ? Math.round((attendedCount / totalSessions) * 100) : 0;
    const isLowAttendance = totalSessions > 0 && attendancePercentage < 50;

    return {
      id: participant.id,
      delivery_mode: participant.delivery_mode,
      student_id: profile?.id ?? participant.student_id,
      student_subject: participant.student_subject,
      name: participant.full_name,
      email: profile?.email ?? null,
      company_role: profile?.company_role ?? null,
      account_name: profile?.account?.name ?? null,
      total_sessions: totalSessions,
      attended_sessions: attendedCount,
      absent_sessions: absentCount,
      attendance_percentage: attendancePercentage,
      is_low_attendance: isLowAttendance,
    };
  });
}

requestFormReviewRouter.get("/trainings/:id/participants", authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.VIEW), authorizedBusinessHandler({ resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.VIEW, roles: ["admin"] }, async (auth, req, res) => {
  const exists = await Training.findByPk(req.params.id, { attributes: ["id"] });
  if (!exists) throw new AppError(404, "Training not found");
  const items = await getTrainingParticipantsWithAttendance(req.params.id);
  return res.json({ items });
}));
requestFormReviewRouter.get("/trainings/:id/student-options", authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.VIEW), authorizedBusinessHandler({ resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.VIEW, roles: ["admin"] }, async (auth, req, res) => {
  const training = await Training.findByPk(req.params.id, { attributes: ["id", "account_id", "training_type", "class_format"] });
  if (!training) throw new AppError(404, "Training not found");
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  if (search.length > 150) throw new AppError(400, "Student search is too long");
  const accountName = typeof req.query.accountName === "string" ? req.query.accountName.trim() : "";
  const isPublic = ["PUBLIC", "ONLINE_PUBLIC"].includes(training.training_type);
  const where: Record<string, unknown> = { portal_enabled: true, ...(!isPublic ? { account_id: training.account_id } : {}) };
  if (isPublic && accountName && accountName !== "ALL") {
    where["$account.name$"] = accountName;
  }
  if (search) Object.assign(where, {
    [Op.or]: [
      { name: { [Op.iLike]: escapeLike(search) } }, { email: { [Op.iLike]: escapeLike(search) } },
      { company_role: { [Op.iLike]: escapeLike(search) } }, { "$account.name$": { [Op.iLike]: escapeLike(search) } },
    ]
  });
  const profiles = await StudentMasterProfile.findAll({ where, include: [{ model: Account, as: "account", attributes: ["name"], required: true }], attributes: ["id", "name", "email", "company_role"], order: [["name", "ASC"], ["id", "ASC"]], limit: 100 });
  const items = profiles.map((profile) => ({ id: profile.id, name: profile.name, email: profile.email, company_role: profile.company_role, account_name: (profile.get("account") as Account).name }));
  return res.json({ items });
}));
requestFormReviewRouter.put("/trainings/:id/participants", authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.EDIT), authorizedBusinessHandler({ resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.EDIT, roles: ["admin"] }, async (auth, req, res) => {
  const ids = req.body?.studentIds;
  if (!Array.isArray(ids) || ids.some((id: unknown) => typeof id !== "string" || !isUuid(id)) || new Set(ids).size !== ids.length) throw new AppError(400, "Select a valid, unique list of Students");
  const requestedModes = req.body?.studentModes && typeof req.body.studentModes === "object" && !Array.isArray(req.body.studentModes) ? req.body.studentModes as Record<string, unknown> : {};
  const transaction = await sequelize.transaction();
  try {
    const training = await Training.findByPk(req.params.id, { attributes: ["id", "account_id", "training_type", "class_format", "name", "request_form_id", "expected_students", "status"], transaction, lock: transaction.LOCK.UPDATE });
    if (!training) throw new AppError(404, "Training not found");
    if (!["SCHEDULED", "ONGOING"].includes(training.status)) throw new AppError(409, "Participants can only be managed while the Training is scheduled or running");
    if (training.expected_students != null && ids.length > training.expected_students) throw new AppError(409, "Participant count cannot exceed the expected student count");
    const isPublic = ["PUBLIC", "ONLINE_PUBLIC"].includes(training.training_type);
    const profiles = ids.length ? await StudentMasterProfile.findAll({ where: { portal_enabled: true, id: { [Op.in]: ids } }, attributes: ["id", "account_id", "keycloak_subject", "name"], transaction }) : [];
    if (profiles.length !== ids.length) throw new AppError(400, "One or more Students are inactive or unavailable");
    if (training.class_format === "HYBRID" && profiles.some(profile => !["ONLINE", "OFFLINE"].includes(String(requestedModes[profile.id] ?? "")))) throw new AppError(400, "Choose Online or Offline for every Student in this Hybrid Training");
    if (!isPublic && profiles.some((profile) => profile.account_id !== training.account_id)) {
      throw new AppError(409, "Students from another Account cannot be added to a Private Training");
    }
    const targetSessions = await TrainingSession.findAll({ where: { training_id: training.id }, attributes: ["id", "starts_at", "ends_at"], include: [{ model: BookingRoom, as: "roomBookings", attributes: ["room_id"], include: [{ model: Room, as: "room", attributes: ["id", "name", "capacity"], required: false }], required: false }], transaction });
    const roomBooking = targetSessions.flatMap((session) => session.get("roomBookings") as BookingRoom[]).find(Boolean);
    const room = roomBooking?.get("room") as Room | null | undefined;
    if (room && ids.length > Number(room.capacity)) throw new AppError(409, `Participant count (${ids.length}) exceeds ${room.name} room capacity (${room.capacity}).`);
    const subjects = new Set(profiles.map((profile) => profile.keycloak_subject));
    if (subjects.size && targetSessions.length && ["SCHEDULED", "ONGOING"].includes(training.status)) {
      for (const subject of [...subjects].sort()) {
        await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:subject, 0))", { replacements: { subject }, transaction });
      }
      const sessionConflicts = await Promise.all(targetSessions.map(async (targetSession) => {
        const matches = await TrainingSession.findAll({
          where: { training_id: { [Op.ne]: training.id }, starts_at: { [Op.lt]: targetSession.ends_at }, ends_at: { [Op.gt]: targetSession.starts_at } },
          attributes: ["id", "training_id", "starts_at", "ends_at"],
          include: [{
            model: Training, as: "training", attributes: ["id", "name", "request_form_id"], where: { status: { [Op.in]: ["SCHEDULED", "ONGOING"] } }, required: true,
            include: [{ model: Participant, as: "participants", attributes: ["student_subject", "full_name"], where: { student_subject: { [Op.in]: [...subjects] } }, required: true }]
          }],
          transaction,
        });
        return matches;
      }));
      const conflicts = sessionConflicts.flat();
      if (conflicts.length) {
        const conflictingTrainingIds = [...new Set(conflicts.map((session) => session.training_id))];
        const labels = await trainingLabels(conflictingTrainingIds, transaction);
        const conflict = conflicts[0];
        const local = localDateTimeParts(new Date(conflict.starts_at));
        const end = localDateTimeParts(new Date(conflict.ends_at));
        const label = labels.get(conflict.training_id);
        const otherTraining = conflict.get("training") as Training & { participants?: Participant[] };
        const conflictParticipant = (otherTraining.get("participants") as Participant[] | undefined)?.find((participant) => subjects.has(participant.student_subject ?? ""));
        throw new AppError(409, `${conflictParticipant?.full_name ?? "A selected Student"} is already assigned to ${label?.code ?? "another Training"} (${label?.name ?? otherTraining.name}) on ${local.date}, ${local.time}-${end.time}.`);
      }
    }
    const current = await Participant.findAll({ where: { training_id: req.params.id }, attributes: ["id", "student_subject", "student_id", "delivery_mode"], transaction, lock: transaction.LOCK.UPDATE });
    const removals = current.filter((participant) => participant.student_subject && !subjects.has(participant.student_subject));
    for (const participant of removals) {
      const [attendance, evaluations, certificates, invoiceDetails, testSubmissions] = await Promise.all([
        Attendance.count({ where: { participant_id: participant.id }, transaction }), Evaluation.count({ where: { participant_id: participant.id }, transaction }),
        Certificate.count({ where: { participant_id: participant.id }, transaction }), InvoiceDetail.count({ where: { participant_id: participant.id }, transaction }),
        TrainingAssessmentSubmission.count({ where: { participant_id: participant.id }, transaction }),
      ]);
      if (attendance + evaluations + certificates + invoiceDetails + testSubmissions > 0) throw new AppError(409, "A participant with training records cannot be removed");
      await Participant.destroy({ where: { id: participant.id }, transaction });
    }
    const currentSubjects = new Set(current.map((participant) => participant.student_subject).filter(Boolean));
    const profileBySubject = new Map(profiles.map(profile => [profile.keycloak_subject, profile]));
    for (const participant of current) {
      const profile = profileBySubject.get(participant.student_subject ?? "");
      if (!profile) continue;
      const mode = training.class_format === "HYBRID" ? String(requestedModes[profile.id]) as "ONLINE" | "OFFLINE" : null;
      if (participant.delivery_mode !== mode) await participant.update({ delivery_mode: mode }, { transaction });
    }
    const additions = profiles.filter((profile) => !currentSubjects.has(profile.keycloak_subject)).map((profile) => ({ id: randomUUID(), training_id: req.params.id, student_id: null, student_subject: profile.keycloak_subject, full_name: profile.name, delivery_mode: training.class_format === "HYBRID" ? String(requestedModes[profile.id]) : null, source_request_form_id: training.request_form_id ?? null, registered_at: new Date() }));
    if (additions.length) await Participant.bulkCreate(additions, { transaction });
    await transaction.commit();
  } catch (error) { await transaction.rollback(); throw error; }
  const items = await getTrainingParticipantsWithAttendance(req.params.id);
  return res.json({ items });
}));
requestFormReviewRouter.patch("/trainings/:id/cancel", authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.EDIT), authorizedBusinessHandler({ resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.EDIT, roles: ["admin"] }, async (_auth, req, res) => {
  const result = await sequelize.transaction(async (transaction) => {
    const selectedTraining = await Training.findByPk(req.params.id, { transaction });
    if (!selectedTraining) throw new AppError(404, "Training not found");
    if (selectedTraining.status !== "SCHEDULED") throw new AppError(409, "Only Scheduled Training can be cancelled");

    // A split RF and all RFs merged into a shared Public Training form one
    // cancellation group. Expand through RF ownership, participant provenance,
    // and the existing Registration Form merge reference.
    const trainingIds = new Set<string>([selectedTraining.id]);
    const formIds = new Set<string>([selectedTraining.request_form_id]);
    const trainingById = new Map<string, Training>([[selectedTraining.id, selectedTraining]]);
    let expanded = true;
    while (expanded) {
      expanded = false;
      const linkedTrainings = await Training.findAll({
        where: { request_form_id: { [Op.in]: [...formIds] }, status: { [Op.ne]: "CANCELLED" } },
        attributes: ["id", "request_form_id", "class_code", "status", "training_type"],
        order: [["id", "ASC"]],
        transaction,
      });
      for (const linked of linkedTrainings) {
        if (!trainingIds.has(linked.id)) {
          trainingIds.add(linked.id);
          trainingById.set(linked.id, linked);
          expanded = true;
        }
      }

      const participants = await Participant.findAll({
        where: { training_id: { [Op.in]: [...trainingIds] }, source_request_form_id: { [Op.ne]: null } },
        attributes: ["source_request_form_id"],
        transaction,
      });
      for (const participant of participants) {
        if (participant.source_request_form_id && !formIds.has(participant.source_request_form_id)) {
          formIds.add(participant.source_request_form_id);
          expanded = true;
        }
      }

      const mergeReferences = [...trainingById.values()].flatMap((training) => [
        { review_note: { [Op.like]: `%:::${training.id}%` } },
        { review_note: { [Op.like]: `Approved into existing class ${training.class_code}%` } },
      ]);
      if (mergeReferences.length) {
        const mergedForms = await RequestForm.findAll({
          where: { id: { [Op.notIn]: [...formIds] }, [Op.or]: mergeReferences },
          attributes: ["id"],
          order: [["id", "ASC"]],
          transaction,
        });
        for (const form of mergedForms) {
          if (!formIds.has(form.id)) {
            formIds.add(form.id);
            expanded = true;
          }
        }
      }
    }

    const forms = await RequestForm.findAll({
      where: { id: { [Op.in]: [...formIds] } },
      order: [["id", "ASC"]],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (forms.length !== formIds.size) throw new AppError(409, "A connected Request Form could not be found; no Training was cancelled");
    if (forms.some((form) => form.status !== "APPROVED")) {
      throw new AppError(409, "All connected forms must still be Approved before this Training can be cancelled");
    }

    const affectedTrainings = await Training.findAll({
      where: { id: { [Op.in]: [...trainingIds] } },
      order: [["id", "ASC"]],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (affectedTrainings.length !== trainingIds.size) throw new AppError(409, "The Training cancellation group changed. Refresh and try again.");
    if (affectedTrainings.some((training) => training.status !== "SCHEDULED")) {
      throw new AppError(409, "All batches in this split Training must still be Scheduled before they can be cancelled together");
    }
    const latestParticipants = await Participant.findAll({
      where: { training_id: { [Op.in]: [...trainingIds] }, source_request_form_id: { [Op.ne]: null } },
      attributes: ["source_request_form_id"],
      transaction,
    });
    if (latestParticipants.some((participant) => participant.source_request_form_id && !formIds.has(participant.source_request_form_id))) {
      throw new AppError(409, "The Training participants changed while cancellation was starting. Refresh and try again.");
    }

    const now = new Date();
    const sessionRows = await TrainingSession.findAll({
      where: { training_id: { [Op.in]: [...trainingIds] } },
      attributes: ["id", "training_id"],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    const sessionIds = sessionRows.map((session) => session.id);

    if (sessionIds.length) {
      await BookingRoom.destroy({ where: { session_id: { [Op.in]: sessionIds } }, transaction });
      await SessionTrainerAssignment.update(
        { ended_at: now, ended_by_subject: req.auth!.userId },
        { where: { session_id: { [Op.in]: sessionIds }, ended_at: null }, transaction },
      );
    }
    await TrainingTrainerAssignment.update(
      { ended_at: now, ended_by_subject: req.auth!.userId },
      { where: { training_id: { [Op.in]: [...trainingIds] }, ended_at: null }, transaction },
    );

    for (const training of affectedTrainings) {
      await training.update({ status: "CANCELLED" }, { transaction });
      await appendRequestAuditTrail(req, {
        action: "UPDATE",
        objectType: "TRAINING",
        objectId: training.id,
        before: { status: "SCHEDULED" },
        after: { status: "CANCELLED" },
        processName: "training-cancel-return-connected-request-forms",
      }, transaction);
    }

    for (const form of forms) {
      const courses = await RequestFormCourse.findAll({
        where: { request_form_id: form.id },
        attributes: ["id", "allocated_student"],
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      const allocatedBefore = courses.reduce((sum, course) => sum + Number(course.allocated_student ?? 0), 0);
      for (const course of courses) {
        const previousAllocation = Number(course.allocated_student ?? 0);
        if (previousAllocation > 0) await course.update({ allocated_student: 0 }, { transaction });
      }
      const beforeStatus = form.status;
      await form.update({ status: "CANCELLED", sla_due_at: null, sla_notified_at: null }, { transaction });
      await appendRequestAuditTrail(req, {
        action: "UPDATE",
        objectType: "REQUEST_FORM",
        objectId: form.id,
        before: { status: beforeStatus, allocated_students: allocatedBefore },
        after: { status: "CANCELLED", allocated_students: 0 },
        processName: "training-cancel-return-connected-request-forms",
      }, transaction);
    }

    return { trainingIds: [...trainingIds], requestFormIds: [...formIds] };
  });

  return res.json({ item: { status: "CANCELLED", cancelledTrainingCount: result.trainingIds.length, cancelledRequestFormCount: result.requestFormIds.length, trainingIds: result.trainingIds, requestFormIds: result.requestFormIds } });
}));
requestFormReviewRouter.get("/trainings", authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.VIEW), authorizedBusinessHandler({ resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.VIEW, roles: ["admin"] }, async (auth, req, res) => {
  const page = pageNumber(req.query.page, 1, 1_000_000); const pageSize = pageNumber(req.query.pageSize, 8, 100);
  if (!page || !pageSize) throw new AppError(400, "Invalid pagination");
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const status = typeof req.query.status === "string" ? req.query.status : "ALL";
  const sessionDate = typeof req.query.sessionDate === "string" ? req.query.sessionDate : "";
  if (search.length > 150 || !["ALL", "SCHEDULED", "ONGOING", "COMPLETED", "CANCELLED", "MERGED"].includes(status) || (sessionDate && !validDate(sessionDate))) throw new AppError(400, "Invalid Training filters");
  const where: Record<string, unknown> = {};
  if (status === "MERGED") {
    where.status = "CANCELLED";
    where.trainer_report_note = { [Op.iLike]: "%Merged into training%" };
  } else if (status === "CANCELLED") {
    where.status = "CANCELLED";
    where.trainer_report_note = {
      [Op.or]: [
        { [Op.is]: null },
        { [Op.notILike]: "%Merged into training%" },
      ],
    };
  } else if (status !== "ALL") {
    where.status = status;
  }
  if (search) Object.assign(where, { [Op.or]: [{ name: { [Op.iLike]: escapeLike(search) } }, { class_code: { [Op.iLike]: escapeLike(search) } }, { "$requestForm.request_form_number$": { [Op.iLike]: escapeLike(search) } }] });
  const dateRange = sessionDate ? { starts_at: { [Op.gte]: new Date(`${sessionDate}T00:00:00.000Z`), [Op.lt]: new Date(`${sessionDate}T23:59:59.999Z`) } } : undefined;
  const { rows: trainings, count } = await Training.findAndCountAll({
    where, include: [
      { model: RequestForm, as: "requestForm", attributes: ["request_form_number"], required: true },
      { model: Account, as: "account", attributes: ["name"], required: true }, { model: Course, as: "course", attributes: ["name"], required: true },
      ...(sessionDate ? [{ model: TrainingSession, as: "sessions", attributes: ["id"], where: dateRange, required: true }] : []),
    ], distinct: true, order: [["created_at", "DESC"]], limit: pageSize, offset: (page - 1) * pageSize
  });
  const ids = trainings.map((training) => training.id);
  const [sessions, assignments, allParticipants] = ids.length ? await Promise.all([
    TrainingSession.findAll({ where: { training_id: { [Op.in]: ids } }, attributes: ["id", "training_id", "starts_at"], include: [{ model: BookingRoom, as: "roomBookings", attributes: ["room_id"], include: [{ model: Room, as: "room", attributes: ["name"], required: false }], required: false }] }),
    TrainingTrainerAssignment.findAll({ where: { training_id: { [Op.in]: ids }, assignment_type: "PRIMARY", ended_at: null }, include: [{ model: TrainerProfile, as: "trainerProfile", attributes: ["name"], required: true }], order: [["assigned_at", "DESC"]] }),
    Participant.findAll({ where: { training_id: { [Op.in]: ids } }, attributes: ["id", "training_id"] }),
  ]) : [[], [], []];
  const allParticipantIds = allParticipants.map((p) => p.id);
  const allSessionIds = sessions.map((s) => s.id);
  const allAttendances = (allParticipantIds.length && allSessionIds.length) ? await Attendance.findAll({
    where: {
      participant_id: { [Op.in]: allParticipantIds },
      session_id: { [Op.in]: allSessionIds },
      status: { [Op.in]: ["PRESENT", "LATE"] },
    },
    attributes: ["participant_id", "session_id"],
  }) : [];
  const picRows = trainings.length ? (await studentPicClient.list(req.auth!, { profileIds: [...new Set(trainings.map((training) => training.pic_profile_id).filter((id): id is string => Boolean(id)))], status: "ALL" }).catch(() => ({ items: [] }))).items : [];
  const items = trainings.map((training) => {
    const requestForm = training.get("requestForm") as RequestForm; const account = training.get("account") as Account; const course = training.get("course") as Course; const pic = picRows.find((candidate) => candidate.id === training.pic_profile_id);
    const ownSessions = sessions.filter((session) => session.training_id === training.id);
    const ownParticipants = allParticipants.filter((participant) => participant.training_id === training.id);
    const lowAttendanceCount = ownSessions.length === 0 ? 0 : ownParticipants.filter((participant) => {
      const attended = allAttendances.filter((att) => att.participant_id === participant.id).length;
      const pct = Math.round((attended / ownSessions.length) * 100);
      return pct < 50;
    }).length;
    const assignment = assignments.find((row) => row.training_id === training.id);
    const roomBooking = ownSessions.flatMap((session) => session.get("roomBookings") as BookingRoom[]).find(Boolean);
    const room = roomBooking?.get("room") as Room | undefined;
    const isMerged = training.status === "CANCELLED" && Boolean(training.trainer_report_note?.includes("Merged into training"));
    const mergedMatch = isMerged ? training.trainer_report_note?.match(/Merged into training\s+([^\s:]+)/) : null;
    const mergedIntoClassCode = mergedMatch ? mergedMatch[1] : null;
    return { id: training.id, class_code: training.class_code, name: training.name, training_type: training.training_type, class_format: training.class_format, status: training.status, is_merged: isMerged, merged_into_class_code: mergedIntoClassCode, trainer_report_note: training.trainer_report_note, expected_students: training.expected_students, base_fee: training.base_fee, request_form_number: requestForm.request_form_number, account_name: account.name, course_name: course.name, pic_name: pic?.name ?? null, training_dates: trainingDates(ownSessions.map((session) => session.starts_at)), session_count: ownSessions.length, trainer_name: (assignment?.get("trainerProfile") as TrainerProfile | undefined)?.name ?? null, room_name: room?.name ?? null, low_attendance_count: lowAttendanceCount };
  });
  return res.json({ items, page, pageSize, total: count });
}));
requestFormReviewRouter.get("/", authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.VIEW), authorizedBusinessHandler({ resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.VIEW, roles: ["admin"] }, async (auth, req, res) => {
  const page = pageNumber(req.query.page, 1, 1_000_000); const pageSize = pageNumber(req.query.pageSize, 8, 100);
  if (!page || !pageSize) throw new AppError(400, "Invalid pagination");
  const status = typeof req.query.status === "string" ? req.query.status : "WAITING";
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const accountId = typeof req.query.accountId === "string" ? req.query.accountId : "ALL";
  if (!["ALL", "WAITING", "REVISION", "APPROVED", "CANCELLED"].includes(status)) throw new AppError(400, "Invalid status filter");
  if (search.length > 150) throw new AppError(400, "Search is too long");
  const where: Record<string, unknown> = {};
  if (status !== "ALL") where.status = status;
  if (accountId !== "ALL") { if (!isUuid(accountId)) throw new AppError(400, "Invalid Account filter"); where.account_id = accountId; }
  if (search) {
    const matchingForms = await sequelize.query<{ id: string }>(`
      SELECT DISTINCT request_form.id
      FROM request_form
      LEFT JOIN account ON account.id = request_form.account_id
      LEFT JOIN quotation ON quotation.id = request_form.quotation_id
      LEFT JOIN request_form_course ON request_form_course.request_form_id = request_form.id
      LEFT JOIN course ON course.id = request_form_course.course_id
      WHERE account.name ILIKE :pattern ESCAPE E'\\\\'
        OR quotation.quotation_code ILIKE :pattern ESCAPE E'\\\\'
        OR course.name ILIKE :pattern ESCAPE E'\\\\'
        OR request_form_course.proposed_course_name ILIKE :pattern ESCAPE E'\\\\'
    `, { replacements: { pattern: escapeLike(search) }, type: QueryTypes.SELECT });
    where.id = { [Op.in]: matchingForms.map((form) => form.id) };
  }
  const { rows, count } = await RequestForm.findAndCountAll({
    where, include: [
      { model: Account, as: "account", attributes: ["id", "name"], required: true },
      { model: Quotation, as: "quotation", attributes: ["quotation_code"], required: false },
      { model: RequestFormCourse, as: "courses", required: false, include: [{ model: Course, as: "course", attributes: ["name"], required: false }, { model: RequestFormSession, as: "sessions", attributes: ["requested_date"], required: false }] },
    ], distinct: true, order: [["created_at", "DESC"], ["id", "DESC"]], limit: pageSize, offset: (page - 1) * pageSize
  });
  const ids = rows.map((row) => row.id);
  const [trainings, accountRefs] = await Promise.all([
    ids.length ? Training.findAll({ where: { request_form_id: { [Op.in]: ids } }, attributes: ["id", "request_form_id"], order: [["created_at", "DESC"]], raw: true }) : Promise.resolve([]),
    RequestForm.findAll({ where: { account_id: { [Op.ne]: null } }, attributes: ["account_id"], raw: true }),
  ]);
  const accountIds = [...new Set(accountRefs.map((row) => row.account_id).filter((id): id is string => Boolean(id)))];
  const accounts = accountIds.length ? await Account.findAll({ where: { id: { [Op.in]: accountIds } }, attributes: ["id", "name"], order: [["name", "ASC"]], raw: true }) : [];
  const picRows = rows.length ? (await studentPicClient.list(req.auth!, { profileIds: [...new Set(rows.map((row) => row.pic_profile_id).filter((id): id is string => Boolean(id)))], status: "ALL" }).catch(() => ({ items: [] }))).items : [];
  const items = rows.map((row) => {
    const account = row.get("account") as Account; const pic = picRows.find((candidate) => candidate.id === row.pic_profile_id); const quotation = row.get("quotation") as Quotation | null;
    const courses = row.get("courses") as RequestFormCourse[]; const firstCourse = courses[0]; const course = firstCourse?.get("course") as Course | undefined;
    const dates = courses.flatMap((entry) => entry.get("sessions") as RequestFormSession[]).map((session) => String(session.requested_date).slice(0, 10));
    let picName = pic?.name ?? null;
    if (!picName) {
      const match = String(courses[0]?.special_instruction ?? "").match(/^(?:Field )?PIC Name:\s*(.+)$/im);
      if (match) picName = match[1].trim();
    }
    const allocatedStudents = Number(firstCourse?.allocated_student ?? 0);
    const requestedStudents = Number(firstCourse?.amount_student ?? 0);
    const slaDueAt = row.sla_due_at ? new Date(row.sla_due_at).toISOString() : null;
    return { id: row.id, request_form_number: row.request_form_number, form_type: row.form_type, status: row.status, po_reference: row.po_reference, review_note: row.review_note, created_at: row.created_at, updated_at: row.updated_at, sla_due_at: slaDueAt, is_overdue: row.status === "WAITING" && Boolean(slaDueAt) && new Date(slaDueAt!).getTime() <= Date.now(), account_id: account.id, account_name: account.name, pic_name: picName, quotation_code: quotation?.quotation_code ?? null, training_id: trainings.find((training) => training.request_form_id === row.id)?.id ?? null, training_count: trainings.filter((training) => training.request_form_id === row.id).length, course_count: courses.length, requested_course: course?.name ?? firstCourse?.proposed_course_name ?? null, delivery_type: firstCourse?.class_format ?? firstCourse?.delivery_type ?? null, students: requestedStudents || null, allocated_students: allocatedStudents, remaining_students: Math.max(0, requestedStudents - allocatedStudents), requested_dates: dates.join(",") || null };
  });
  return res.json({ items, accounts, page, pageSize, total: count });
}));
requestFormReviewRouter.get("/:id", authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.VIEW), authorizedBusinessHandler({ resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.VIEW, roles: ["admin"] }, async (auth, req, res) => res.json(await readForm(req.params.id, req.auth!))));
requestFormReviewRouter.get("/:id/approval-options", authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.VIEW), authorizedBusinessHandler({ resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.VIEW, roles: ["admin"] }, async (auth, req, res) => {
  const form = await readForm(req.params.id, req.auth!);
  if (form.item.status !== "WAITING") throw new AppError(409, "Only a Waiting Request Form can be approved");
  if (form.courses.length !== 1) throw new AppError(409, "Approval requires exactly one Course in the Request Form");
  const course = form.courses[0];
  const requestedStudents = Number(course.amount_student);
  const allocatedStudents = Number(course.allocated_student ?? 0);
  const remainingStudents = Math.max(0, requestedStudents - allocatedStudents);
  if (remainingStudents <= 0) throw new AppError(409, "All requested participants have already been allocated");
  const dates = (course.sessions as Array<{ date: string }>).map((session) => String(session.date).slice(0, 10));
  const needsRoom = course.location_type === "INTERNAL";
  const trainingTimeRange = requestedTrainingTimeRange(course.special_instruction);
  const startTime = trainingTimeRange?.startTime ?? "09:00";
  const endTime = trainingTimeRange?.endTime ?? "17:00";

  const trainerProfiles = await TrainerProfile.findAll({ where: { status: "ACTIVE" }, attributes: ["id", "name", "email", "status", "rating"], order: [["name", "ASC"]], raw: true });
  const [bookings, unavailableDates, classConflicts] = trainerProfiles.length ? await Promise.all([
    TrainerBooking.findAll({ where: { trainer_profile_id: { [Op.in]: trainerProfiles.map((trainer) => trainer.id) }, booking_date: { [Op.in]: dates }, status: "BOOKED" }, attributes: ["id", "trainer_profile_id", "booking_date", "reason", "detail_booking"], order: [["booking_date", "ASC"]], raw: true }),
    TrainerUnavailableDate.findAll({ where: { trainer_profile_id: { [Op.in]: trainerProfiles.map((trainer) => trainer.id) }, unavailable_date: { [Op.in]: dates } }, attributes: ["id", "trainer_profile_id", "unavailable_date", "reason"], order: [["unavailable_date", "ASC"]], raw: true }),
    Promise.all(trainerProfiles.map(async (trainer) => {
      const conflicts = await trainerScheduleConflicts(trainer.id, dates, startTime, endTime);
      return { trainerId: trainer.id, classes: conflicts.classes };
    })),
  ]) : [[], [], []];

  const trainers = trainerProfiles.map((trainer) => {
    const directBookings = bookings.filter((booking) => booking.trainer_profile_id === trainer.id).map((booking) => ({ id: booking.id, date: String(booking.booking_date).slice(0, 10), reason: booking.reason, detail_booking: booking.detail_booking }));
    const classBookings = (classConflicts.find((c) => c.trainerId === trainer.id)?.classes ?? []).map((cls) => ({
      id: `class-${cls.code}-${cls.date}`,
      date: cls.date,
      reason: "TRAINING_CLASS",
      detail_booking: `${cls.code} (${cls.name}) ${cls.startTime}-${cls.endTime}`,
    }));

    return {
      ...trainer,
      name: trainer.name ?? trainer.email,
      booking_conflicts: [...directBookings, ...classBookings],
      unavailable_conflicts: unavailableDates.filter((item) => item.trainer_profile_id === trainer.id).map((item) => ({ id: item.id, date: String(item.unavailable_date).slice(0, 10), reason: item.reason })),
    };
  });
  const rawRooms = needsRoom ? await Room.findAll({ where: { status: "ACTIVE" }, attributes: ["id", "room_code", "name", "capacity", "facilities"], order: [["capacity", "ASC"], ["name", "ASC"]], raw: true }) : [];
  const rooms = await Promise.all(rawRooms.map(async (room) => {
    let hasConflict = false;
    if (startTime && endTime) {
      for (const date of dates) {
        const conflicts = await roomScheduleConflicts(room.id, [date], startTime, endTime);
        if (conflicts.classes.length || conflicts.bookings.length) {
          hasConflict = true;
          break;
        }
      }
    }
    return {
      ...room,
      is_available: !hasConflict,
    };
  }));
  const bookRows = course.course_id ? await Book.findAll({
    where: { course_id: course.course_id },
    attributes: ["id", "file_url", "azure_blob_key", "created_at"],
    order: [["created_at", "DESC"], ["id", "DESC"]],
    raw: true,
  }) : [];
  const books = bookRows.map((book) => {
    const createdAt = book.created_at instanceof Date ? book.created_at : new Date(String(book.created_at));
    const version = Number.isNaN(createdAt.getTime()) ? "Book" : `V ${createdAt.getUTCDate()}.${createdAt.getUTCMonth() + 1}.${createdAt.getUTCFullYear()}`;
    const downloadUrl = syllabusDownloadUrl(book.azure_blob_key) || book.file_url;
    return { id: book.id, version, file_url: downloadUrl };
  });
  const existingTrainings = await Training.findAll({ where: { request_form_id: form.item.id }, attributes: ["id", "class_code", "expected_students"], order: [["created_at", "ASC"]], raw: true });

  let existingClassCandidates: Array<{
    id: string;
    class_code: string;
    name: string;
    status: string;
    training_type: string;
    expected_students: number;
    trainer_name: string | null;
    trainer_id: string | null;
    co_trainer_ids: string[];
    room_id: string | null;
    room_name: string | null;
    room_capacity: number | null;
    training_dates: string | null;
    can_fit: boolean;
    max_capacity: number | null;
    remaining_capacity: number | null;
  }> = [];

  if (form.item.form_type === "REGISTRATION" && course.course_id) {
    const classFormat = String(course.class_format ?? (course.delivery_type === "ONLINE_PUBLIC" || course.location_type === "ONLINE" || form.item.training_type === "ONLINE" ? "ONLINE" : "OFFLINE"));
    const isOnlineCourse = classFormat === "ONLINE";
    const isOfflinePublic = course.delivery_type === "PUBLIC" || form.item.training_type === "PUBLIC";
    const targetTrainingType = isOnlineCourse ? "ONLINE_PUBLIC" : isOfflinePublic ? "PUBLIC" : null;

    const candidateRows = targetTrainingType ? await Training.findAll({
      where: {
        course_id: course.course_id,
        training_type: targetTrainingType,
        class_format: classFormat,
        status: { [Op.in]: ["SCHEDULED", "ONGOING"] },
      },
      include: [
        {
          model: TrainingSession,
          as: "sessions",
          required: false,
          include: [{ model: BookingRoom, as: "roomBookings", required: false, include: [{ model: Room, as: "room", required: false }] }],
        },
        {
          model: TrainingTrainerAssignment,
          as: "trainerAssignments",
          where: { ended_at: null },
          required: false,
          include: [{ model: TrainerProfile, as: "trainerProfile", required: true }],
        },
      ],
      order: [["created_at", "DESC"]],
    }) : [];

    existingClassCandidates = candidateRows.map((cand) => {
      const trainerAssignments = (cand.get("trainerAssignments") as TrainingTrainerAssignment[]) ?? [];
      const trainerAssignment = trainerAssignments.find((assignment) => assignment.assignment_type === "PRIMARY");
      const candTrainer = trainerAssignment?.get("trainerProfile") as TrainerProfile | undefined;
      const coTrainerIds = trainerAssignments.filter((assignment) => assignment.assignment_type === "ASSISTANT").map((assignment) => assignment.trainer_profile_id);
      const sessionRows = (cand.get("sessions") as TrainingSession[]) ?? [];
      const candBooking = sessionRows.flatMap((s) => s.get("roomBookings") as BookingRoom[]).map((r) => r.get("room") as Room | null).find(Boolean);
      const sessions = sessionRows.sort((a, b) => a.session_number - b.session_number);
      const candDates = trainingDates(sessions.map((s) => s.starts_at));
      const currentStudents = Number(cand.expected_students ?? 0);
      const roomCapacity = candBooking?.capacity ? Number(candBooking.capacity) : null;
      const isOnline = cand.class_format === "ONLINE";

      let canFit = true;
      let remainingCap: number | null = null;
      if (!isOnline && roomCapacity != null) {
        remainingCap = Math.max(0, roomCapacity - currentStudents);
        canFit = (currentStudents + remainingStudents) <= roomCapacity;
      }

      return {
        id: cand.id,
        class_code: cand.class_code,
        name: cand.name,
        status: cand.status,
        training_type: cand.training_type,
        expected_students: currentStudents,
        trainer_name: candTrainer?.name ?? null,
        trainer_id: candTrainer?.id ?? null,
        co_trainer_ids: coTrainerIds,
        room_id: candBooking?.id ?? null,
        room_name: candBooking?.name ?? (isOnline ? "Online" : null),
        room_capacity: roomCapacity,
        training_dates: candDates,
        can_fit: canFit,
        max_capacity: roomCapacity,
        remaining_capacity: remainingCap,
      };
    });
  }

  return res.json({ trainers, rooms, roomRequired: needsRoom, sessions: dates, books, syllabuses: books, requestedStudents, allocatedStudents, remainingStudents, existingTrainings, existingClassCandidates });
}));

function parseRegistrationStudentsHelper(value: unknown): Array<{ number: number; name: string; email: string }> {
  const names = new Map<number, string>();
  const emails = new Map<number, string>();
  for (const line of String(value ?? "").split("\n").map((item) => item.trim())) {
    const nameMatch = line.match(/^Student Name (\d+):\s*(.*)$/i);
    if (nameMatch) {
      names.set(Number(nameMatch[1]), nameMatch[2] === "-" ? "" : nameMatch[2]);
      continue;
    }
    const emailMatch = line.match(/^Student (\d+)(?:\s*\(Primary\))?:\s*(.*)$/i);
    if (emailMatch) emails.set(Number(emailMatch[1]), emailMatch[2] === "-" ? "" : emailMatch[2]);
  }
  return [...new Set([...names.keys(), ...emails.keys()])]
    .sort((a, b) => a - b)
    .map((number) => ({ number, name: names.get(number) ?? "", email: emails.get(number) ?? "" }));
}

requestFormReviewRouter.patch("/:id/approve", authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.EDIT), authorizedBusinessHandler({ resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.EDIT, roles: ["admin"] }, async (auth, req, res) => {
  const mode = req.body?.mode === "EXISTING" ? "EXISTING" : "NEW";
  const targetTrainingId = req.body?.targetTrainingId;

  if (mode === "EXISTING") {
    if (!isUuid(targetTrainingId)) throw new AppError(400, "Choose a valid Existing Training to join");
    const requestedCoTrainerIds = req.body?.coTrainerIds ?? [];
    if (!Array.isArray(requestedCoTrainerIds) || requestedCoTrainerIds.some((id: unknown) => !isUuid(id)) || new Set(requestedCoTrainerIds).size !== requestedCoTrainerIds.length) {
      throw new AppError(400, "Choose a valid, unique co-trainer list.");
    }
    const form = await readForm(req.params.id, req.auth!);
    if (form.item.status !== "WAITING") throw new AppError(404, "Waiting Registration Form not found");
    if (form.item.form_type !== "REGISTRATION") throw new AppError(400, "Only Registration Forms can be merged into an existing training");
    if (form.courses.length !== 1) throw new AppError(409, "Approval requires exactly one Course in the Registration Form");
    const course = form.courses[0];
    const now = new Date();

    const result = await sequelize.transaction(async (transaction) => {
      const lockedForm = await RequestForm.findByPk(form.item.id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!lockedForm || lockedForm.status !== "WAITING") throw new AppError(409, "The Registration Form is no longer waiting for approval");
      const lockedCourse = await RequestFormCourse.findOne({ where: { request_form_id: lockedForm.id }, transaction, lock: transaction.LOCK.UPDATE });
      if (!lockedCourse) throw new AppError(409, "The Registration Form no longer has a Course");

      const targetTraining = await Training.findByPk(targetTrainingId, {
        attributes: ["id", "class_code", "name", "course_id", "training_type", "class_format", "expected_students", "status"],
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!targetTraining) throw new AppError(404, "Target Training not found");
      if (!["SCHEDULED", "ONGOING"].includes(targetTraining.status)) {
        throw new AppError(409, "Target Training must be SCHEDULED or ONGOING");
      }
      if (targetTraining.course_id !== lockedCourse.course_id) {
        throw new AppError(409, "Target Training course does not match Registration Form course");
      }

      const classFormat = String(lockedCourse.class_format ?? ((lockedCourse.delivery_type as string) === "ONLINE_PUBLIC" || lockedCourse.location_type === "ONLINE" || lockedForm.training_type === "ONLINE" ? "ONLINE" : "OFFLINE"));
      const isOnlineCourse = classFormat === "ONLINE";
      const expectedTrainingType = isOnlineCourse ? "ONLINE_PUBLIC" : "PUBLIC";
      if (targetTraining.training_type !== expectedTrainingType) {
        throw new AppError(409, `Cannot join: Target training type (${targetTraining.training_type}) does not match Registration Form delivery type (${expectedTrainingType}). Offline and Online public classes cannot be merged.`);
      }
      if (targetTraining.class_format !== classFormat) {
        throw new AppError(409, `Cannot join: Target training class format (${targetTraining.class_format}) does not match Registration Form class format (${classFormat}).`);
      }

      const targetSessions = await TrainingSession.findAll({
        where: { training_id: targetTraining.id },
        attributes: ["id", "starts_at", "ends_at"],
        order: [["starts_at", "ASC"]],
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!targetSessions.length) throw new AppError(409, "Target Training has no scheduled sessions.");
      const activeAssignments = await TrainingTrainerAssignment.findAll({ where: { training_id: targetTraining.id, ended_at: null }, transaction, lock: transaction.LOCK.UPDATE });
      const primaryIds = activeAssignments.filter((assignment) => assignment.assignment_type === "PRIMARY").map((assignment) => assignment.trainer_profile_id);
      const currentCoIds = activeAssignments.filter((assignment) => assignment.assignment_type === "ASSISTANT").map((assignment) => assignment.trainer_profile_id);
      if ((requestedCoTrainerIds as string[]).some((id) => primaryIds.includes(id))) throw new AppError(400, "The primary Trainer cannot also be selected as a co-trainer.");
      const newCoTrainerIds = (requestedCoTrainerIds as string[]).filter((id) => !currentCoIds.includes(id));
      const activeCoProfiles = newCoTrainerIds.length
        ? await TrainerProfile.findAll({ where: { id: { [Op.in]: newCoTrainerIds }, status: "ACTIVE" }, attributes: ["id"], transaction, lock: transaction.LOCK.UPDATE })
        : [];
      if (activeCoProfiles.length !== newCoTrainerIds.length) throw new AppError(409, "A selected co-trainer is no longer active.");
      const targetDates = [...new Set(targetSessions.map((session) => localDateTimeParts(new Date(session.starts_at)).date))];
      for (const trainerId of newCoTrainerIds) {
        const unavailable = await trainerUnavailableConflicts(trainerId, targetDates, transaction);
        if (unavailable.length) throw new AppError(409, "A selected co-trainer is unavailable on the Target Training schedule.");
        for (const session of targetSessions) {
          const start = localDateTimeParts(new Date(session.starts_at));
          const end = localDateTimeParts(new Date(session.ends_at));
          const conflicts = await trainerScheduleConflicts(trainerId, [start.date], start.time, end.time, transaction, targetTraining.id);
          if (conflicts.classes.length || conflicts.bookings.length) throw new AppError(409, "A selected co-trainer has a class or booking conflict on the Target Training schedule.");
        }
        const sessionAssignment = await SessionTrainerAssignment.findOne({
          where: { trainer_profile_id: trainerId, session_id: { [Op.in]: targetSessions.map((session) => session.id) }, ended_at: null },
          attributes: ["id"], transaction, lock: transaction.LOCK.UPDATE,
        });
        if (sessionAssignment) throw new AppError(409, "A selected trainer already has a separate session assignment in the Target Training.");
      }

      const requestedStudents = Number(lockedCourse.amount_student);
      const allocatedBefore = Number(lockedCourse.allocated_student ?? 0);
      const remainingBefore = requestedStudents - allocatedBefore;
      if (remainingBefore <= 0) throw new AppError(409, "All requested participants have already been allocated");

      const currentStudents = Number(targetTraining.expected_students ?? 0);
      const newTotalStudents = currentStudents + remainingBefore;

      if (targetTraining.class_format !== "ONLINE") {
        const sessions = await TrainingSession.findAll({
          where: { training_id: targetTraining.id },
          attributes: ["id"],
          include: [{ model: BookingRoom, as: "roomBookings", attributes: ["room_id"], include: [{ model: Room, as: "room", attributes: ["id", "name", "capacity"] }] }],
          transaction,
        });
        const room = sessions.flatMap((s) => s.get("roomBookings") as BookingRoom[]).map((b) => b.get("room") as Room | null).find(Boolean);
        if (room && room.capacity != null && newTotalStudents > Number(room.capacity)) {
          throw new AppError(409, `Cannot join: Room capacity exceeded. ${room.name} has capacity of ${room.capacity}, but total students would reach ${newTotalStudents}.`);
        }
      }

      if (newCoTrainerIds.length) await TrainingTrainerAssignment.bulkCreate(newCoTrainerIds.map((trainer_profile_id) => ({
        id: randomUUID(), training_id: targetTraining.id, trainer_profile_id, assignment_type: "ASSISTANT" as const,
        assigned_at: now, ended_at: null, assigned_by_subject: req.auth!.userId, ended_by_subject: null,
      })), { transaction });
      await targetTraining.update({ expected_students: newTotalStudents }, { transaction });

      const rawInstruction = lockedCourse.special_instruction ?? "";
      const parsedStudents = parseRegistrationStudentsHelper(rawInstruction);
      for (const st of parsedStudents) {
        const studentIdentifier = st.email || st.name;
        if (!studentIdentifier) continue;

        const profile = st.email
          ? await StudentMasterProfile.findOne({ where: { email: st.email }, transaction })
          : null;

        const existingParticipant = await Participant.findOne({
          where: {
            training_id: targetTraining.id,
            ...(profile?.keycloak_subject
              ? { student_subject: profile.keycloak_subject }
              : { full_name: st.name || st.email }),
          },
          transaction,
        });
        if (!existingParticipant) {
          await Participant.create({
            id: randomUUID(),
            training_id: targetTraining.id,
            student_id: profile?.id ?? null,
            student_subject: profile?.keycloak_subject ?? null,
            full_name: st.name || profile?.name || st.email,
            source_request_form_id: lockedForm.id,
            registered_at: now,
          }, { transaction });
        }
      }

      await lockedCourse.update({ allocated_student: requestedStudents }, { transaction });
      await lockedForm.update({
        status: "APPROVED",
        review_note: `Approved into existing class ${targetTraining.class_code}:::${targetTraining.id}`,
        reviewed_by_subject: req.auth!.userId,
        approved_at: now,
        sla_due_at: null,
        sla_notified_at: null,
      }, { transaction });

      if (lockedCourse.invoice_unit_price == null) {
        const order = lockedForm.quotation_id ? await QuotationOrder.findOne({ where: { quotation_id: lockedForm.quotation_id, course_id: lockedCourse.course_id }, transaction }) : null;
        if (order) await lockedCourse.update({ invoice_unit_price: order.price, invoice_quantity: requestedStudents }, { transaction });
      }

      await appendRequestAuditTrail(req, {
        action: "UPDATE",
        objectType: "REQUEST_FORM",
        objectId: lockedForm.id,
        before: {
          status: "WAITING",
          allocated_students: allocatedBefore,
          remaining_students: remainingBefore,
          merged_into_training_id: null,
          merged_into_class_code: null,
        },
        after: {
          status: "APPROVED",
          allocated_students: requestedStudents,
          remaining_students: 0,
          merged_into_training_id: targetTraining.id,
          merged_into_class_code: targetTraining.class_code,
        },
        processName: "registration-form-approve-merge-existing-training",
      }, transaction);

      await appendRequestAuditTrail(req, {
        action: "UPDATE",
        objectType: "TRAINING",
        objectId: targetTraining.id,
        before: {
          expected_students: currentStudents,
          joined_registration_form_id: null,
          joined_registration_form_number: null,
          co_trainer_ids: currentCoIds,
        },
        after: {
          expected_students: newTotalStudents,
          joined_registration_form_id: lockedForm.id,
          joined_registration_form_number: lockedForm.request_form_number,
          co_trainer_ids_added: newCoTrainerIds,
        },
        processName: "training-merge-registration-form",
      }, transaction);

      await InAppNotification.update({ title: "Request Form Disetujui", action_taken_at: now }, { where: { event_key: { [Op.like]: `%:${lockedForm.id}:%` }, action_taken_at: null }, transaction });

      return {
        targetTrainingId: targetTraining.id,
        classCode: targetTraining.class_code,
        expectedStudents: newTotalStudents,
        allocatedThisAction: remainingBefore,
        coTrainerIds: [...currentCoIds, ...newCoTrainerIds],
      };
    });

    void notifyRequestFormUpdate(form.item.id, "APPROVED", req.auth!);
    return res.json({
      item: {
        id: form.item.id,
        requestFormNumber: form.item.request_form_number,
        status: "APPROVED",
        trainingIds: [result.targetTrainingId],
        classCode: result.classCode,
        allocatedThisAction: result.allocatedThisAction,
        allocatedStudents: form.courses[0].amount_student,
        remainingStudents: 0,
      },
    });
  }
  const bookId = req.body?.bookId || null;
  const rawAllocations = req.body?.allocations;
  const baseFee = req.body?.baseFee === undefined || req.body?.baseFee === null || req.body?.baseFee === ""
    ? null
    : Number(req.body.baseFee);
  if ((bookId !== null && !isUuid(bookId)) || !Array.isArray(rawAllocations) || rawAllocations.length < 1 || rawAllocations.length > 50 || (baseFee !== null && (!Number.isFinite(baseFee) || baseFee < 0))) throw new AppError(400, "Choose at least one Trainer/Room allocation and valid optional materials");
  const allocations = rawAllocations.map((row: unknown) => {
    if (!row || typeof row !== "object") throw new AppError(400, "Invalid Training allocation");
    const value = row as Record<string, unknown>;
    const roomId = value.roomId === null || value.roomId === "" || value.roomId === undefined ? null : value.roomId;
    const coTrainerIds = value.coTrainerIds === undefined ? [] : value.coTrainerIds;
    if (!isUuid(value.trainerId) || (roomId !== null && !isUuid(roomId)) || !Array.isArray(coTrainerIds) || coTrainerIds.some((id) => !isUuid(id))) throw new AppError(400, "Choose valid Trainers and Room for each Training");
    if (new Set(coTrainerIds as string[]).size !== (coTrainerIds as string[]).length || (coTrainerIds as string[]).includes(value.trainerId as string)) throw new AppError(400, "Each co-trainer must be unique and different from the primary Trainer");
    return { trainerId: value.trainerId, roomId, coTrainerIds: coTrainerIds as string[] };
  });
  const form = await readForm(req.params.id, req.auth!);
  if (form.item.status !== "WAITING") throw new AppError(404, "Waiting Request Form not found");
  if (form.courses.length !== 1) throw new AppError(409, "Approval requires exactly one Course in the Request Form");
  const course = form.courses[0];
  const trainingTimeRange = requestedTrainingTimeRange(course.special_instruction);
  if (!trainingTimeRange) throw new AppError(409, "This Request Form has no valid Training Hours. Update the Request Form before approving it.");
  const { startTime, endTime } = trainingTimeRange;
  const selectedBook = bookId
    ? await Book.findOne({ where: { id: bookId, course_id: course.course_id }, attributes: ["id"] })
    : null;
  if (bookId && !selectedBook) throw new AppError(409, "Choose a Book belonging to the Request Form Course");
  const dates = (course.sessions as Array<{ date: string }>).map((session) => String(session.date).slice(0, 10));
  if (!dates.length) throw new AppError(409, "The Request Form has no requested session dates");
  if (dates.some(isPastJakartaDate)) throw new AppError(409, "Past training dates cannot be booked. Ask Sales to update the Request Form dates.");
  const needsRoom = course.location_type === "INTERNAL";
  if (allocations.some((allocation) => needsRoom !== Boolean(allocation.roomId))) throw new AppError(400, needsRoom ? "Choose a Room for every internal Training" : "A Room must not be assigned to an external or online Training");
  if (!needsRoom && allocations.length !== 1) throw new AppError(400, "A non-room Training can only have one allocation");
  if (new Set(allocations.map((allocation) => allocation.trainerId)).size !== allocations.length) throw new AppError(400, "Each simultaneous Training must have a different Trainer");
  const allSelectedTrainerIds = allocations.flatMap((allocation) => [allocation.trainerId, ...allocation.coTrainerIds]);
  if (new Set(allSelectedTrainerIds).size !== allSelectedTrainerIds.length) throw new AppError(400, "A Trainer can only be assigned to one Training in the same approval");
  const selectedRoomIds = allocations.map((allocation) => allocation.roomId).filter((id): id is string => Boolean(id));
  if (new Set(selectedRoomIds).size !== selectedRoomIds.length) throw new AppError(400, "Each simultaneous Training must use a different Room");
  const now = new Date();
  const classCodeYear = Number(new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Asia/Jakarta" }).format(now));
  const result = await sequelize.transaction(async (transaction) => {
    const lockedForm = await RequestForm.findByPk(form.item.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!lockedForm || lockedForm.status !== "WAITING") throw new AppError(409, "The Request Form is no longer waiting for allocation");
    const lockedCourse = await RequestFormCourse.findOne({ where: { request_form_id: lockedForm.id }, transaction, lock: transaction.LOCK.UPDATE });
    if (!lockedCourse) throw new AppError(409, "The Request Form no longer has a Course to allocate");
    const lockedBook = bookId
      ? await Book.findOne({ where: { id: bookId, course_id: lockedCourse.course_id }, attributes: ["id"], transaction, lock: transaction.LOCK.UPDATE })
      : null;
    if (bookId && !lockedBook) throw new AppError(409, "The selected Book is no longer available for this Course.");
    const effectiveBookId = lockedBook?.id ?? null;
    const coursePracticeFiles = lockedCourse.course_id && lockedBook
      ? await CoursePracticeFile.findAll({
        where: { course_id: lockedCourse.course_id, book_id: lockedBook.id },
        attributes: ["id", "file_name", "file_url"],
        order: [["created_at", "ASC"], ["id", "ASC"]],
        transaction,
        lock: transaction.LOCK.UPDATE,
      })
      : [];
    const existingTrainingRows = await Training.findAll({ where: { request_form_id: lockedForm.id }, attributes: ["id"], order: [["created_at", "ASC"]], raw: true, transaction });
    const existingInvoice = await Invoice.findOne({ where: { request_form_id: lockedForm.id }, attributes: ["id"], transaction, lock: transaction.LOCK.UPDATE });
    const trainingIdsBefore = existingTrainingRows.map((training) => String(training.id));
    const requestedStudents = Number(lockedCourse.amount_student);
    const allocatedBefore = Number(lockedCourse.allocated_student ?? 0);
    const remainingBefore = requestedStudents - allocatedBefore;
    if (remainingBefore <= 0) throw new AppError(409, "All requested participants have already been allocated");

    const preparedAllocations: Array<{ trainerId: string; roomId: string | null; coTrainerIds: string[]; expectedStudents: number }> = [];
    let remainingToAllocate = remainingBefore;
    for (const allocation of allocations) {
      if (remainingToAllocate <= 0) break;
      const lockedTrainer = await TrainerProfile.findByPk(allocation.trainerId, { transaction, lock: transaction.LOCK.UPDATE });
      if (!lockedTrainer || lockedTrainer.status !== "ACTIVE") throw new AppError(409, "A selected Trainer is no longer active.");
      for (const coTrainerId of allocation.coTrainerIds) {
        const coTrainer = await TrainerProfile.findByPk(coTrainerId, { transaction, lock: transaction.LOCK.UPDATE });
        if (!coTrainer || coTrainer.status !== "ACTIVE") throw new AppError(409, "A selected co-trainer is no longer active.");
        for (const date of dates) {
          const unavailable = await trainerUnavailableConflicts(coTrainerId, [date], transaction);
          const conflicts = await trainerScheduleConflicts(coTrainerId, [date], startTime, endTime, transaction);
        if (unavailable.length || conflicts.classes.length || conflicts.bookings.length) throw new AppError(409, `Co-trainer ${coTrainer.name} is unavailable on ${displayDate(date)}`);
        }
      }
      let expectedStudents = remainingToAllocate;
      if (allocation.roomId) {
        const lockedRoom = await Room.findByPk(allocation.roomId, { transaction, lock: transaction.LOCK.UPDATE });
        if (!lockedRoom || lockedRoom.status !== "ACTIVE" || Number(lockedRoom.capacity) <= 0) throw new AppError(409, "A selected Room is no longer active or has no capacity.");
        expectedStudents = Math.min(remainingToAllocate, Number(lockedRoom.capacity));
      }
      for (const date of dates) {
        const unavailable = await trainerUnavailableConflicts(allocation.trainerId, [date], transaction);
        if (unavailable.length) throw new AppError(409, `The selected Trainer is marked unavailable on ${displayDate(date)}: ${unavailable[0].reason}`);
        const trainerConflicts = await trainerScheduleConflicts(allocation.trainerId, [date], startTime, endTime, transaction);
        // Standalone Trainer bookings are temporary holds. Approval of this RF
        // replaces matching holds; already assigned Training sessions still block.
        if (trainerConflicts.classes.length) throw new AppError(409, conflictMessage("Trainer", trainerConflicts));
        if (allocation.roomId) {
          const roomConflicts = await roomScheduleConflicts(allocation.roomId, [date], startTime, endTime, transaction);
          if (roomConflicts.classes.length || roomConflicts.bookings.length) throw new AppError(409, conflictMessage("Room", roomConflicts));
        }
      }
      preparedAllocations.push({ ...allocation, expectedStudents });
      remainingToAllocate -= expectedStudents;
    }
    if (!preparedAllocations.length) throw new AppError(409, "Choose at least one Room and Trainer to allocate participants");

    const trainingIds: string[] = [];
    const createdTrainings: Array<{ id: string; classCode: string; expectedStudents: number; trainerId: string; roomId: string | null }> = [];
    for (const allocation of preparedAllocations) {
      const trainingId = randomUUID();
      const sequenceRows = await sequelize.query<{ last_number: number | string }>(
        `INSERT INTO training_class_code_sequence (number_year, last_number)
         VALUES (:classCodeYear, 1)
         ON CONFLICT (number_year) DO UPDATE
         SET last_number = training_class_code_sequence.last_number + 1
         WHERE training_class_code_sequence.last_number < 999
         RETURNING last_number`,
        { replacements: { classCodeYear }, transaction, type: QueryTypes.SELECT },
      );
      if (!sequenceRows.length) throw new AppError(409, `The Class Code limit for ${classCodeYear} has been reached (E999).`);
      const classCode = `E${String(sequenceRows[0].last_number).padStart(3, "0")}`;
      trainingIds.push(trainingId);
      createdTrainings.push({ id: trainingId, classCode, expectedStudents: allocation.expectedStudents, trainerId: allocation.trainerId, roomId: allocation.roomId });
      await Training.create({ id: trainingId, account_id: lockedForm.account_id, name: String(lockedForm.training_title ?? "").slice(0, 255), course_id: lockedCourse.course_id, book_id: effectiveBookId, request_form_id: lockedForm.id, class_code: classCode, class_code_year: classCodeYear, pic_profile_id: lockedForm.pic_profile_id, expected_students: allocation.expectedStudents, training_type: lockedCourse.delivery_type, class_format: lockedCourse.class_format, status: "SCHEDULED", base_fee: baseFee }, { transaction });
      const sessionRows: Array<Record<string, unknown>> = [];
      const roomRows: Array<Record<string, unknown>> = [];
      for (let index = 0; index < dates.length; index += 1) {
        const sessionId = randomUUID();
        sessionRows.push({ id: sessionId, training_id: trainingId, session_number: index + 1, starts_at: new Date(`${dates[index]}T${startTime}:00+07:00`), ends_at: new Date(`${dates[index]}T${endTime}:00+07:00`), class_location: lockedCourse.class_format === "ONLINE" ? "ONLINE" : lockedCourse.class_format === "HYBRID" ? "HYBRID" : "OFFLINE" });
        if (allocation.roomId) roomRows.push({ id: randomUUID(), session_id: sessionId, room_id: allocation.roomId, booking_name: String(lockedForm.training_title ?? "").slice(0, 150), detail_booking: `Request Form ${lockedForm.request_form_number}`, start_time: `${startTime}:00`, end_time: `${endTime}:00` });
      }
      await TrainingSession.bulkCreate(sessionRows, { transaction });
      if (roomRows.length) await BookingRoom.bulkCreate(roomRows, { transaction });
      await TrainingTrainerAssignment.create({ id: randomUUID(), training_id: trainingId, trainer_profile_id: allocation.trainerId, assignment_type: "PRIMARY", assigned_at: now, ended_at: null, assigned_by_subject: req.auth!.userId, ended_by_subject: null }, { transaction });
      if (allocation.coTrainerIds.length) await TrainingTrainerAssignment.bulkCreate(allocation.coTrainerIds.map((trainer_profile_id) => ({ id: randomUUID(), training_id: trainingId, trainer_profile_id, assignment_type: "ASSISTANT" as const, assigned_at: now, ended_at: null, assigned_by_subject: req.auth!.userId, ended_by_subject: null })), { transaction });
      const replacedBookings = await TrainerBooking.findAll({
        where: { trainer_profile_id: allocation.trainerId, booking_date: { [Op.in]: dates }, status: "BOOKED" },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      for (const booking of replacedBookings) {
        const before = { status: booking.status, replaced_by_training_id: booking.replaced_by_training_id };
        await booking.update({ status: "REPLACED_BY_TRAINING", replaced_by_training_id: trainingId }, { transaction });
        await appendRequestAuditTrail(req, {
          action: "UPDATE",
          objectType: "TRAINER_BOOKING",
          objectId: booking.id,
          before,
          after: { status: "REPLACED_BY_TRAINING", replaced_by_training_id: trainingId },
          processName: "request-form-approval-replaces-trainer-booking",
        }, transaction);
      }
      if (coursePracticeFiles.length) {
        await ClassMaterial.bulkCreate(coursePracticeFiles.map((file) => ({
          id: randomUUID(),
          training_id: trainingId,
          material_url: file.file_url,
          file_name: file.file_name,
          azure_blob_key: null,
          azure_container: null,
          azure_format: null,
          uploaded_by_subject: null,
          shared_at: null,
        })), { transaction });
      }
      await appendRequestAuditTrail(req, { action: "CREATE", objectType: "TRAINING", objectId: trainingId, after: { request_form_id: lockedForm.id, request_form_number: lockedForm.request_form_number, class_code: classCode, class_code_year: classCodeYear, account_id: lockedForm.account_id, pic_profile_id: lockedForm.pic_profile_id, course_id: lockedCourse.course_id, class_format: lockedCourse.class_format, book_id: effectiveBookId, practice_file_ids: coursePracticeFiles.map((file) => file.id), expected_students: allocation.expectedStudents, status: "SCHEDULED", training_type: lockedCourse.delivery_type, trainer_id: allocation.trainerId, room_id: allocation.roomId, base_fee: baseFee, session_dates: dates }, processName: "request-form-approve-create-training" }, transaction);
    }

    const allocatedAfter = allocatedBefore + createdTrainings.reduce((sum, allocation) => sum + allocation.expectedStudents, 0);
    const remainingAfter = requestedStudents - allocatedAfter;
    if (remainingAfter < 0) throw new AppError(409, "The selected Room capacities exceed the remaining participant allocation");
    await lockedCourse.update({ allocated_student: allocatedAfter }, { transaction });
    const completed = remainingAfter === 0;
    await lockedForm.update({ status: completed ? "APPROVED" : "WAITING", review_note: null, reviewed_by_subject: req.auth!.userId, approved_at: completed ? now : null, ...(completed ? { sla_due_at: null, sla_notified_at: null } : {}) }, { transaction });

    // Capture the approved price now; the worker creates ONE invoice only when
    // every allocated Training in this RF has completed.
    if (lockedCourse.invoice_unit_price == null) {
      const quote = lockedForm.quotation_id ? await Quotation.findByPk(lockedForm.quotation_id, { transaction }) : null;
      const order = lockedForm.quotation_id ? await QuotationOrder.findOne({ where: { quotation_id: lockedForm.quotation_id, course_id: lockedCourse.course_id }, transaction }) : null;
      if (lockedForm.quotation_id && !order) throw new AppError(409, "The Request Form Course is missing from its Quotation");
      if (order) await lockedCourse.update({ invoice_unit_price: order.price, invoice_quantity: requestedStudents }, { transaction });
    }
    await appendRequestAuditTrail(req, {
      action: "UPDATE",
      objectType: "REQUEST_FORM",
      objectId: lockedForm.id,
      before: {
        status: "WAITING",
        allocated_students: allocatedBefore,
        remaining_students: remainingBefore,
        training_ids: trainingIdsBefore,
        invoice_id: existingInvoice?.id ?? null,
      },
      after: {
        status: lockedForm.status,
        allocated_students: allocatedAfter,
        remaining_students: remainingAfter,
        training_ids: [...trainingIdsBefore, ...trainingIds],
        invoice_id: existingInvoice?.id ?? null,
      },
      processName: "request-form-allocate-training",
    }, transaction);
    await InAppNotification.update({ title: "Request Form Disetujui", action_taken_at: now }, { where: { event_key: { [Op.like]: `%:${lockedForm.id}:%` }, action_taken_at: null }, transaction });
    return { trainingIds, createdTrainings, allocatedThisAction: allocatedAfter - allocatedBefore, allocatedStudents: allocatedAfter, remainingStudents: remainingAfter, status: lockedForm.status, invoiceId: existingInvoice?.id ?? null };
  });
  void notifyRequestFormUpdate(form.item.id, "APPROVED", req.auth!);
  return res.json({ item: { id: form.item.id, requestFormNumber: form.item.request_form_number, status: result.status, trainingIds: result.trainingIds, trainings: result.createdTrainings, allocatedThisAction: result.allocatedThisAction, allocatedStudents: result.allocatedStudents, remainingStudents: result.remainingStudents, invoiceId: result.invoiceId } });
}));
requestFormReviewRouter.patch("/:id/return", authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.EDIT), authorizedBusinessHandler({ resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.EDIT, roles: ["admin"] }, async (auth, req, res) => {
  if (typeof req.body?.note !== "string" || !req.body.note.trim() || req.body.note.length > 4000) throw new AppError(400, "A revision note is required");
  const form = await RequestForm.findOne({ where: { id: req.params.id, status: "WAITING" } });
  if (!form) throw new AppError(404, "Waiting Request Form not found");
  const revisionSnapshot = createRequestFormRevisionSnapshot(
    await readForm(form.id, req.auth!) as unknown as Parameters<typeof createRequestFormRevisionSnapshot>[0],
  );
  const actionTakenAt = new Date();
  await sequelize.transaction(async (transaction) => {
    await RequestForm.update({ status: "REVISION", revision_snapshot: revisionSnapshot, review_note: req.body.note.trim(), reviewed_by_subject: req.auth!.userId, sla_due_at: null, sla_notified_at: null }, { where: { id: form.id, status: "WAITING" }, transaction });
    await appendRequestAuditTrail(req, { action: "UPDATE", objectType: "REQUEST_FORM", objectId: form.id, before: { status: "WAITING", review_note: form.review_note }, after: { status: "REVISION", review_note: req.body.note.trim() }, processName: "request-form-return-for-revision" }, transaction);
    await InAppNotification.update(
      { title: "Request Form Dikembalikan untuk Revisi", action_taken_at: actionTakenAt },
      {
        where: {
          event_key: { [Op.like]: `%:${form.id}:%` },
          action_taken_at: null,
        },
        transaction,
      }
    );
  });
  void notifyRequestFormUpdate(form.id, "RETURNED", req.auth!, req.body.note.trim());
  return res.json({ item: { id: form.id, status: "REVISION", review_note: req.body.note.trim() } });
}));
