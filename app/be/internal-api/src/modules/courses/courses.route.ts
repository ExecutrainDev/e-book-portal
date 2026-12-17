import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";
import { randomUUID } from "node:crypto";
import { createBlobReadUrl, deleteBlob, isAzureBlobKey, uploadBlob } from "../../services/azure-blob-storage";
import { PDFDocument } from "pdf-lib";
import { Op, type Transaction } from "sequelize";
import { Router } from "express";
import { ACCESS_ACTIONS, ROLES } from "@mis/shared-types";
import { sequelize } from "../../database/sequelize";
import { Course, CourseCategory, CourseOutline, CoursePracticeFile, QuotationOrder, Book, Training } from "../../database/models";
import { authorizeActiveRole } from "../../middlewares/authorize.middleware";
import { authorizeCapability } from "../../middlewares/authorize-capability.middleware";
import { AppError } from "../../errors/app-error";
import { appendRequestAuditTrail } from "../audit-trail/audit-trail.service";
import Joi from "joi";
import { validateBody } from "../../utils/joi-validation";

export const coursesRouter = Router();
const LEVELS = ["BEGINNER", "INTERMEDIATE", "ADVANCED"] as const;
type BookInput = { kind: "URL"; url: string } | { kind: "UPLOAD"; fileName: string; contentBase64: string };
type PracticeFileInput = { kind: "URL"; url: string } | { kind: "UPLOAD"; fileName: string; contentBase64: string };
type CourseInput = { courseCode: string; name: string; courseApp: string; categoryId: string; durationDays: number; level: typeof LEVELS[number]; status?: "ACTIVE" | "INACTIVE"; book?: BookInput };
const escapeLike = (value: string) => `%${value.replace(/[\\%_]/g, "\\$&")}%`;
const parsePage = (value: unknown, fallback: number, max: number) => value === undefined ? fallback : typeof value === "string" && /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= max ? Number(value) : null;

function parseInput(body: unknown, editing = false): CourseInput {
  const raw = validateBody<Record<string, unknown>>(Joi.object({
    courseCode: Joi.string().trim().min(1).max(50).required(),
    name: Joi.string().trim().min(1).max(150).required(),
    courseApp: Joi.string().trim().max(255).allow("").optional(),
    categoryId: Joi.string().guid({ version: ["uuidv4", "uuidv5"] }).required(),
    durationDays: Joi.number().integer().min(1).max(365).required(),
    level: Joi.string().valid(...LEVELS).required(),
    status: editing ? Joi.string().valid("ACTIVE", "INACTIVE").optional() : Joi.forbidden(),
    book: Joi.alternatives().try(
      Joi.object({ kind: Joi.valid("URL").required(), url: Joi.string().uri({ scheme: ["http", "https"] }).max(2048).required() }).unknown(false),
      Joi.object({ kind: Joi.valid("UPLOAD").required(), fileName: Joi.string().max(255).required(), contentBase64: Joi.string().pattern(/^[A-Za-z0-9+/]+={0,2}$/).required() }).unknown(false),
    ).allow(null).optional(),
  }).unknown(false), body);
  if (typeof raw.courseCode !== "string" || !raw.courseCode.trim() || raw.courseCode.trim().length > 50 || typeof raw.name !== "string" || !raw.name.trim() || raw.name.trim().length > 150 || typeof raw.categoryId !== "string" || !/^[0-9a-f-]{36}$/i.test(raw.categoryId) || !Number.isSafeInteger(raw.durationDays) || Number(raw.durationDays) < 1 || Number(raw.durationDays) > 365 || !LEVELS.includes(raw.level as typeof LEVELS[number])) throw new AppError(400, "Enter a course code, name, category, duration, and course level");
  let book: BookInput | undefined;
  if (raw.book !== undefined && raw.book !== null) {
    if (!raw.book || typeof raw.book !== "object") throw new AppError(400, "Invalid book upload");
    const value = raw.book as Record<string, unknown>;
    if (value.kind === "URL" && typeof value.url === "string" && value.url.trim().length <= 2048) {
      let parsed: URL;
      try { parsed = new URL(value.url.trim()); } catch { throw new AppError(400, "Enter a valid book URL"); }
      if (!(["https:", "http:"].includes(parsed.protocol))) throw new AppError(400, "Book URL must use HTTP or HTTPS");
      book = { kind: "URL", url: parsed.toString() };
    } else if (value.kind === "UPLOAD" && typeof value.fileName === "string" && value.fileName.toLowerCase().endsWith(".pdf") && typeof value.contentBase64 === "string" && /^[A-Za-z0-9+/]+={0,2}$/.test(value.contentBase64)) {
      const buffer = Buffer.from(value.contentBase64, "base64");
      if (!buffer.subarray(0, 5).equals(Buffer.from("%PDF-"))) throw new AppError(400, "Book must be a valid PDF file");
      book = { kind: "UPLOAD", fileName: value.fileName.slice(0, 255), contentBase64: value.contentBase64 };
    } else throw new AppError(400, "Choose a valid PDF file");
  }
  const status = editing ? raw.status as "ACTIVE" | "INACTIVE" : undefined;
  return { courseCode: raw.courseCode.trim(), name: raw.name.trim(), courseApp: typeof raw.courseApp === "string" ? raw.courseApp.trim() : "", categoryId: raw.categoryId, durationDays: Number(raw.durationDays), level: raw.level as typeof LEVELS[number], ...(status ? { status } : {}), book };
}

async function uploadBook(buffer: Buffer, publicId: string, fileName: string) {
  const uploaded = await uploadBlob({ container: "documents", blobName: `course-books/${publicId}.pdf`, buffer, contentType: "application/pdf", downloadName: fileName });
  return { url: uploaded.url, blobKey: uploaded.blobKey };
}

function bookDownloadUrl(publicId: unknown, fileUrl?: unknown) {
  if (!isAzureBlobKey(publicId)) return null;
  return createBlobReadUrl(publicId);
}

async function persistBook(courseId: string, input: BookInput, transaction: Transaction) {
  if (input.kind === "URL") {
    return Book.create({ id: randomUUID(), course_id: courseId, file_url: input.url, azure_blob_key: null }, { transaction });
  }
  const uploaded = await uploadBook(Buffer.from(input.contentBase64, "base64"), `course-${courseId}-${randomUUID()}`, input.fileName);
  return Book.create({ id: randomUUID(), course_id: courseId, file_url: uploaded.url, azure_blob_key: uploaded.blobKey }, { transaction });
}

async function uploadBookOutline(buffer: Buffer, publicId: string, fileName: string) {
  try {
    const pdf = await PDFDocument.load(buffer);
    if (pdf.getPageCount() < 1) throw new Error("The PDF has no pages");
  } catch {
    throw new AppError(400, "Course Outline must be a readable, unencrypted PDF file");
  }
  const uploaded = await uploadBlob({ container: "documents", blobName: `course-outlines/${publicId}.pdf`, buffer, contentType: "application/pdf", downloadName: fileName });
  return { url: uploaded.url, blobKey: uploaded.blobKey };
}

function outlineDownloadUrl(publicId: unknown) {
  if (!isAzureBlobKey(publicId)) return null;
  return createBlobReadUrl(publicId);
}

function bookDto(row: Record<string, unknown>) {
  return { id: row.id, url: row.file_url ?? row.url, download_url: bookDownloadUrl(row.azure_blob_key, row.file_url ?? row.url), created_at: row.created_at, version: versionLabel(row.created_at) };
}

function courseOutlineDto(row: CourseOutline | Record<string, unknown>) {
  const value = row instanceof CourseOutline ? row.get({ plain: true }) as Record<string, unknown> : row as Record<string, unknown>;
  return { id: value.id, course_id: value.course_id, book_id: value.book_id ?? null, file_name: value.file_name, file_url: value.file_url, download_url: outlineDownloadUrl(value.azure_blob_key), created_at: value.created_at, version: versionLabel(value.created_at) };
}

async function courseOutlines(courseId: string, bookId?: string) {
  const rows = await CourseOutline.findAll({ where: { course_id: courseId, ...(bookId ? { book_id: bookId } : {}) }, order: [["created_at", "DESC"], ["id", "DESC"]] });
  return rows.map(courseOutlineDto);
}

function parsePracticeFileInput(body: unknown): PracticeFileInput {
  const raw = validateBody<Record<string, unknown>>(Joi.alternatives().try(
    Joi.object({ kind: Joi.valid("URL").required(), url: Joi.string().uri({ scheme: ["http", "https"] }).max(2048).required(), bookId: Joi.string().guid({ version: ["uuidv4", "uuidv5"] }).optional() }).unknown(false),
    Joi.object({ kind: Joi.valid("UPLOAD").required(), fileName: Joi.string().trim().min(1).max(255).required(), contentBase64: Joi.string().pattern(/^[A-Za-z0-9+/]+={0,2}$/).required(), bookId: Joi.string().guid({ version: ["uuidv4", "uuidv5"] }).optional() }).unknown(false),
  ), body);
  if (raw.kind === "URL" && typeof raw.url === "string") {
    let parsed: URL;
    try { parsed = new URL(raw.url.trim()); } catch { throw new AppError(400, "Enter a valid Practice File URL"); }
    if (!(parsed.protocol === "http:" || parsed.protocol === "https:")) throw new AppError(400, "Practice File URL must use HTTP or HTTPS");
    return { kind: "URL", url: parsed.toString() };
  }
  if (raw.kind === "UPLOAD" && typeof raw.fileName === "string" && typeof raw.contentBase64 === "string") {
    const fileName = raw.fileName.replaceAll("\\", "/").split("/").pop()?.trim();
    const buffer = Buffer.from(raw.contentBase64, "base64");
    if (!fileName || !buffer.length) throw new AppError(400, "Practice File must not be empty");
    return { kind: "UPLOAD", fileName: fileName.slice(0, 255), contentBase64: raw.contentBase64 };
  }
  throw new AppError(400, "Choose a Practice File upload or enter a URL");
}

async function uploadPracticeFile(buffer: Buffer, fileName: string, publicId: string) {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "bin";
  const mimeTypes: Record<string, string> = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", mp4: "video/mp4", doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ppt: "application/vnd.ms-powerpoint", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation" };
  const mimeType = mimeTypes[ext] ?? "application/octet-stream";
  const uploaded = await uploadBlob({ container: mimeType.startsWith("image/") ? "image" : mimeType.startsWith("video/") ? "video" : "documents", blobName: `course-practice-files/${publicId}.${ext}`, buffer, contentType: mimeType, downloadName: fileName });
  return { url: uploaded.url, blobKey: uploaded.blobKey, container: uploaded.container, format: ext };
}

function practiceDownloadUrl(row: Record<string, unknown>) {
  if (!isAzureBlobKey(row.azure_blob_key)) return row.source_type === "URL" ? row.file_url : null;
  return createBlobReadUrl(row.azure_blob_key);
}

function practiceFileDto(row: Record<string, unknown>) {
  return { id: row.id, course_id: row.course_id, book_id: row.book_id ?? null, name: row.file_name, url: row.file_url, download_url: practiceDownloadUrl(row), source_type: row.source_type, created_at: row.created_at };
}

async function practiceFilesForCourse(courseId: string, bookId?: string) {
  const rows = await CoursePracticeFile.findAll({ where: { course_id: courseId, ...(bookId ? { book_id: bookId } : {}) }, order: [["created_at", "ASC"], ["id", "ASC"]], raw: true }) as unknown as Record<string, unknown>[];
  return rows.map(practiceFileDto);
}

async function persistPracticeFile(courseId: string, bookId: string | null, input: PracticeFileInput, transaction: Transaction) {
  if (input.kind === "URL") {
    const parsed = new URL(input.url);
    const lastPathPart = parsed.pathname.split("/").filter(Boolean).pop();
    let fileName = lastPathPart ?? parsed.hostname;
    try { fileName = decodeURIComponent(fileName); } catch { /* Keep the encoded filename if its URL escape is malformed. */ }
    fileName = fileName.slice(0, 255);
    return CoursePracticeFile.create({ id: randomUUID(), course_id: courseId, book_id: bookId, file_name: fileName, file_url: input.url, source_type: "URL", azure_blob_key: null, azure_container: null, azure_format: null }, { transaction });
  }
  const uploaded = await uploadPracticeFile(Buffer.from(input.contentBase64, "base64"), input.fileName, `practice-${randomUUID()}`);
  return CoursePracticeFile.create({ id: randomUUID(), course_id: courseId, book_id: bookId, file_name: input.fileName, file_url: uploaded.url, source_type: "UPLOAD", azure_blob_key: uploaded.blobKey, azure_container: uploaded.container, azure_format: uploaded.format }, { transaction });
}

async function resolveCourseBook(courseId: string, requestedBookId?: string, transaction?: Transaction) {
  if (!requestedBookId) return null;
  const book = await Book.findOne({ where: { id: requestedBookId, course_id: courseId }, attributes: ["id"], transaction });
  if (!book) throw new AppError(409, requestedBookId ? "Choose a Book belonging to this Course" : "Add a Book to this Course before attaching its Outline or Practice Files");
  return book.id;
}

function versionLabel(createdAt: unknown) {
  const date = createdAt instanceof Date ? createdAt : new Date(String(createdAt));
  if (Number.isNaN(date.getTime())) return "—";
  return `V ${date.getUTCDate()}.${date.getUTCMonth() + 1}.${date.getUTCFullYear()}`;
}

async function bookRows(courseIds: string[]) {
  if (!courseIds.length) return [];
  return Book.findAll({
    attributes: ["id", "course_id", "file_url", "azure_blob_key", "created_at"],
    where: { course_id: { [Op.in]: courseIds } },
    order: [["created_at", "DESC"], ["id", "DESC"]],
    raw: true,
  }) as unknown as Promise<Record<string, unknown>[]>;
}

function withLatestBook<T extends Record<string, unknown>>(rows: T[], versions: Record<string, unknown>[]) {
  const byCourse = new Map<string, Record<string, unknown>[]>();
  for (const version of versions) {
    const courseId = String(version.course_id);
    byCourse.set(courseId, [...(byCourse.get(courseId) ?? []), bookDto(version)]);
  }
  return rows.map(row => {
    const books = byCourse.get(String(row.id)) ?? [];
    return { ...row, latest_book: books[0] ?? null, book_version_count: books.length };
  });
}

coursesRouter.get("/", authorizeActiveRole(ROLES.ADMIN), authorizeCapability("COURSE", ACCESS_ACTIONS.VIEW), authorizedBusinessHandler({ resourceGroup: "COURSE", action: ACCESS_ACTIONS.VIEW, roles: ["admin"] }, async (auth, req, res) => {
  const page = parsePage(req.query.page, 1, 100_000);
  const pageSize = parsePage(req.query.pageSize, 8, 100);
  if (!page || !pageSize) return res.status(400).json({ message: "Invalid pagination" });
  const { search, categoryId, level, status } = req.query;
  if (search !== undefined && (typeof search !== "string" || search.length > 150)) return res.status(400).json({ message: "Invalid search" });
  if (categoryId !== undefined && categoryId !== "ALL" && (typeof categoryId !== "string" || !/^[0-9a-f-]{36}$/i.test(categoryId))) return res.status(400).json({ message: "Invalid category filter" });
  if (level !== undefined && level !== "ALL" && !LEVELS.includes(level as typeof LEVELS[number])) return res.status(400).json({ message: "Invalid level filter" });
  if (status !== undefined && status !== "ALL" && status !== "ACTIVE" && status !== "INACTIVE" && status !== "UNASSIGNED") return res.status(400).json({ message: "Invalid status filter" });
  const pattern = search ? escapeLike(search as string) : undefined;
  const where = {
    ...(pattern ? { [Op.or]: [
      { course_code: { [Op.iLike]: pattern } },
      { name: { [Op.iLike]: pattern } },
      { course_app: { [Op.iLike]: pattern } },
    ] } : {}),
    ...(categoryId && categoryId !== "ALL" ? { category_id: categoryId as string } : {}),
    ...(level && level !== "ALL" ? { level: level as string } : {}),
    ...(status && status !== "ALL" ? { status: status as string } : {}),
  };
  const include = [{ model: CourseCategory, as: "category", attributes: ["product_type"], required: false }];
  const [total, records] = await Promise.all([
    Course.count({ where, include }),
    Course.findAll({
      where,
      include,
      order: [["status", "DESC"], ["course_code", "ASC"], ["name", "ASC"]],
      limit: pageSize,
      offset: (page - 1) * pageSize,
    }),
  ]);
  const rows: Array<Record<string, unknown> & { id: string }> = records.map((record) => {
    const row = record.get({ plain: true }) as Record<string, any> & { id: string; category: { product_type: string } | null };
    return { ...row, category_name: row.category?.product_type ?? null, product_type: row.category?.product_type ?? null };
  });
  const items = withLatestBook(rows, await bookRows(rows.map(row => String(row.id))));
  return res.json({ items, page, pageSize, total });
}));

coursesRouter.get("/:id/books", authorizeActiveRole(ROLES.ADMIN), authorizeCapability("COURSE", ACCESS_ACTIONS.VIEW), authorizedBusinessHandler({ resourceGroup: "COURSE", action: ACCESS_ACTIONS.VIEW, roles: ["admin"] }, async (auth, req, res) => {
  const course = await Course.findByPk(req.params.id);
  if (!course) return res.status(404).json({ message: "Course not found" });
  const rows = await Book.findAll({ where: { course_id: course.id }, order: [["created_at", "DESC"], ["id", "DESC"]], raw: true }) as unknown as Record<string, unknown>[];
  return res.json({ items: rows.map(bookDto) });
}));

coursesRouter.get("/:id/outlines", authorizeActiveRole(ROLES.ADMIN), authorizeCapability("COURSE", ACCESS_ACTIONS.VIEW), authorizedBusinessHandler({ resourceGroup: "COURSE", action: ACCESS_ACTIONS.VIEW, roles: ["admin"] }, async (auth, req, res) => {
  const course = await Course.findByPk(req.params.id);
  if (!course) return res.status(404).json({ message: "Course not found" });
  const bookId = req.query.bookId;
  if (bookId !== undefined && (typeof bookId !== "string" || Joi.string().guid({ version: ["uuidv4", "uuidv5"] }).validate(bookId).error)) throw new AppError(400, "Choose a valid Book");
  if (typeof bookId === "string" && !await Book.findOne({ where: { id: bookId, course_id: course.id }, attributes: ["id"] })) throw new AppError(404, "Book not found for this Course");
  return res.json({ items: await courseOutlines(course.id, typeof bookId === "string" ? bookId : undefined) });
}));

coursesRouter.post("/:id/outlines", authorizeActiveRole(ROLES.ADMIN), authorizeCapability("COURSE", ACCESS_ACTIONS.EDIT), authorizedBusinessHandler({ resourceGroup: "COURSE", action: ACCESS_ACTIONS.EDIT, roles: ["admin"] }, async (auth, req, res) => {
  const course = await Course.findByPk(req.params.id);
  if (!course) return res.status(404).json({ message: "Course not found" });
  const raw = validateBody<{ fileName: string; contentBase64: string; bookId?: string }>(Joi.object({ fileName: Joi.string().trim().min(1).max(255).required(), contentBase64: Joi.string().pattern(/^[A-Za-z0-9+/]+={0,2}$/).required(), bookId: Joi.string().guid({ version: ["uuidv4", "uuidv5"] }).optional() }).unknown(false), req.body);
  const bookId = await resolveCourseBook(course.id, raw.bookId);
  const fileName = raw.fileName.replaceAll("\\", "/").split("/").pop()!;
  const buffer = Buffer.from(raw.contentBase64, "base64");
  if (!fileName.toLowerCase().endsWith(".pdf") || !buffer.subarray(0, 5).equals(Buffer.from("%PDF-"))) throw new AppError(400, "Course Outline must be a valid PDF file");
  try {
    const pdf = await PDFDocument.load(buffer);
    if (pdf.getPageCount() < 1) throw new Error("The PDF has no pages");
  } catch {
    throw new AppError(400, "Course Outline must be a readable, unencrypted PDF file");
  }
  const transaction = await sequelize.transaction();
  let uploaded: { url: string; blobKey: string } | null = null;
  try {
    uploaded = await uploadBookOutline(buffer, `outline-${course.id}-${randomUUID()}`, fileName);
    const outline = await CourseOutline.create({ id: randomUUID(), course_id: course.id, book_id: bookId, file_name: fileName, file_url: uploaded.url, azure_blob_key: uploaded.blobKey }, { transaction });
    await appendRequestAuditTrail(req, { action: "CREATE", objectType: "COURSE_OUTLINE", objectId: outline.id, after: { course_id: course.id, book_id: bookId, file_name: fileName }, processName: "course-outline-create" }, transaction);
    await transaction.commit();
    return res.status(201).json({ item: courseOutlineDto(outline) });
  } catch (error) {
    await transaction.rollback();
    if (uploaded && isAzureBlobKey(uploaded.blobKey)) await deleteBlob(uploaded.blobKey).catch(() => undefined);
    throw error;
  }
}));

coursesRouter.patch("/:id/outlines/:outlineId/book", authorizeActiveRole(ROLES.ADMIN), authorizeCapability("COURSE", ACCESS_ACTIONS.EDIT), authorizedBusinessHandler({ resourceGroup: "COURSE", action: ACCESS_ACTIONS.EDIT, roles: ["admin"] }, async (auth, req, res) => {
  const course = await Course.findByPk(req.params.id);
  if (!course) throw new AppError(404, "Course not found");
  const body = validateBody<{ bookId: string }>(Joi.object({ bookId: Joi.string().guid({ version: ["uuidv4", "uuidv5"] }).required() }).unknown(false), req.body);
  if (!await Book.findOne({ where: { id: body.bookId, course_id: course.id }, attributes: ["id"] })) throw new AppError(404, "Book not found for this Course");
  const outline = await CourseOutline.findOne({ where: { id: req.params.outlineId, course_id: course.id }, lock: true });
  if (!outline) throw new AppError(404, "Course Outline not found");
  await outline.update({ book_id: body.bookId });
  return res.json({ item: courseOutlineDto(outline) });
}));

coursesRouter.get("/:id/practice-files", authorizeActiveRole(ROLES.ADMIN), authorizeCapability("COURSE", ACCESS_ACTIONS.VIEW), authorizedBusinessHandler({ resourceGroup: "COURSE", action: ACCESS_ACTIONS.VIEW, roles: ["admin"] }, async (auth, req, res) => {
  const course = await Course.findByPk(req.params.id);
  if (!course) return res.status(404).json({ message: "Course not found" });
  const bookId = req.query.bookId;
  if (bookId !== undefined && (typeof bookId !== "string" || Joi.string().guid({ version: ["uuidv4", "uuidv5"] }).validate(bookId).error)) throw new AppError(400, "Choose a valid Book");
  if (typeof bookId === "string" && !await Book.findOne({ where: { id: bookId, course_id: course.id }, attributes: ["id"] })) throw new AppError(404, "Book not found for this Course");
  return res.json({ items: await practiceFilesForCourse(course.id, typeof bookId === "string" ? bookId : undefined) });
}));

coursesRouter.post("/:id/practice-files", authorizeActiveRole(ROLES.ADMIN), authorizeCapability("COURSE", ACCESS_ACTIONS.EDIT), authorizedBusinessHandler({ resourceGroup: "COURSE", action: ACCESS_ACTIONS.EDIT, roles: ["admin"] }, async (auth, req, res) => {
  const course = await Course.findByPk(req.params.id);
  if (!course) return res.status(404).json({ message: "Course not found" });
  const requestedBookId = req.body?.bookId;
  if (requestedBookId !== undefined && (typeof requestedBookId !== "string" || Joi.string().guid({ version: ["uuidv4", "uuidv5"] }).validate(requestedBookId).error)) throw new AppError(400, "Choose a valid Book");
  const bookId = await resolveCourseBook(course.id, requestedBookId);
  const input = parsePracticeFileInput(req.body);
  const transaction = await sequelize.transaction();
  try {
    const item = await persistPracticeFile(course.id, bookId, input, transaction);
    await appendRequestAuditTrail(req, { action: "CREATE", objectType: "COURSE_PRACTICE_FILE", objectId: item.id, after: { course_id: course.id, book_id: bookId, file_name: item.file_name, source_type: item.source_type }, processName: "course-practice-file-create" }, transaction);
    await transaction.commit();
    return res.status(201).json({ item: practiceFileDto(item.get({ plain: true }) as Record<string, unknown>) });
  } catch (error) { await transaction.rollback(); throw error; }
}));

coursesRouter.patch("/:id/practice-files/:fileId/book", authorizeActiveRole(ROLES.ADMIN), authorizeCapability("COURSE", ACCESS_ACTIONS.EDIT), authorizedBusinessHandler({ resourceGroup: "COURSE", action: ACCESS_ACTIONS.EDIT, roles: ["admin"] }, async (auth, req, res) => {
  const course = await Course.findByPk(req.params.id);
  if (!course) throw new AppError(404, "Course not found");
  const body = validateBody<{ bookId: string }>(Joi.object({ bookId: Joi.string().guid({ version: ["uuidv4", "uuidv5"] }).required() }).unknown(false), req.body);
  if (!await Book.findOne({ where: { id: body.bookId, course_id: course.id }, attributes: ["id"] })) throw new AppError(404, "Book not found for this Course");
  const file = await CoursePracticeFile.findOne({ where: { id: req.params.fileId, course_id: course.id } });
  if (!file) throw new AppError(404, "Practice File not found");
  await file.update({ book_id: body.bookId });
  return res.json({ item: practiceFileDto(file.get({ plain: true }) as Record<string, unknown>) });
}));

coursesRouter.delete("/:id/practice-files/:fileId", authorizeActiveRole(ROLES.ADMIN), authorizeCapability("COURSE", ACCESS_ACTIONS.EDIT), authorizedBusinessHandler({ resourceGroup: "COURSE", action: ACCESS_ACTIONS.EDIT, roles: ["admin"] }, async (auth, req, res) => {
  const transaction = await sequelize.transaction();
  let asset: CoursePracticeFile | null = null;
  try {
    asset = await CoursePracticeFile.findOne({ where: { id: req.params.fileId, course_id: req.params.id }, transaction, lock: transaction.LOCK.UPDATE });
    if (!asset) { await transaction.rollback(); return res.status(404).json({ message: "Practice File not found" }); }
    await appendRequestAuditTrail(req, { action: "DELETE", objectType: "COURSE_PRACTICE_FILE", objectId: asset.id, before: { course_id: asset.course_id, book_id: asset.book_id, file_name: asset.file_name, source_type: asset.source_type }, processName: "course-practice-file-delete" }, transaction);
    await asset.destroy({ transaction });
    await transaction.commit();
  } catch (error) { await transaction.rollback(); throw error; }
  if (asset?.azure_blob_key?.includes("/")) await deleteBlob(asset.azure_blob_key).catch(() => undefined);
  return res.status(204).end();
}));

coursesRouter.get("/:id", authorizeActiveRole(ROLES.ADMIN), authorizeCapability("COURSE", ACCESS_ACTIONS.VIEW), authorizedBusinessHandler({ resourceGroup: "COURSE", action: ACCESS_ACTIONS.VIEW, roles: ["admin"] }, async (auth, req, res) => {
  const course = await Course.findByPk(req.params.id, { include: [{ model: CourseCategory, as: "category", attributes: ["product_type"], required: false }] });
  if (!course) return res.status(404).json({ message: "Course not found" });
  const courseRow = course.get({ plain: true }) as Record<string, any> & { category: { product_type: string } | null };
  const { category, ...courseFields } = courseRow;
  const row: Record<string, any> = { ...courseFields, category_name: category?.product_type ?? null, product_type: category?.product_type ?? null };
  const versions = await Book.findAll({ where: { course_id: req.params.id }, order: [["created_at", "DESC"], ["id", "DESC"]], raw: true }) as unknown as Record<string, unknown>[];
  const books = versions.map(bookDto);
  return res.json({ item: { ...row, duration_days: row.duration_minutes == null ? null : Math.max(1, Math.ceil(Number(row.duration_minutes) / 480)), books, latest_book: books[0] ?? null, book_version_count: books.length, outlines: await courseOutlines(req.params.id), practice_files: await practiceFilesForCourse(req.params.id) } });
}));

coursesRouter.post("/", authorizeActiveRole(ROLES.ADMIN), authorizeCapability("COURSE", ACCESS_ACTIONS.CREATE), authorizedBusinessHandler({ resourceGroup: "COURSE", action: ACCESS_ACTIONS.CREATE, roles: ["admin"] }, async (auth, req, res) => {
  const input = parseInput(req.body);
  if (!await CourseCategory.findByPk(input.categoryId)) throw new AppError(400, "Select an existing Course Category");
  const duplicates = await Course.findOne({ where: { course_code: input.courseCode } });
  if (duplicates) throw new AppError(409, "Course code is already in use");
  const transaction = await sequelize.transaction();
  try {
    const course = await Course.create({ id: randomUUID(), course_code: input.courseCode, category_id: input.categoryId, name: input.name, course_app: input.courseApp || null, duration_minutes: input.durationDays * 480, level: input.level, module_url: null, status: "ACTIVE" }, { transaction });
    const book = input.book ? await persistBook(course.id, input.book, transaction) : null;
    await appendRequestAuditTrail(req, { action: "CREATE", objectType: "COURSE", objectId: course.id, after: { course_code: course.course_code, name: course.name, course_app: course.course_app, category_id: course.category_id, duration_days: input.durationDays, level: course.level, status: course.status, book_id: book?.id ?? null }, processName: "course-create" }, transaction);
    await transaction.commit();
    return res.status(201).json({ item: { ...course.toJSON(), duration_days: input.durationDays, latest_book: book ? bookDto(book.get({ plain: true }) as unknown as Record<string, unknown>) : null } });
  } catch (error) { await transaction.rollback(); if ((error as { name?: string }).name === "SequelizeUniqueConstraintError") throw new AppError(409, "Course code is already in use"); throw error; }
}));

coursesRouter.put("/:id", authorizeActiveRole(ROLES.ADMIN), authorizeCapability("COURSE", ACCESS_ACTIONS.EDIT), authorizedBusinessHandler({ resourceGroup: "COURSE", action: ACCESS_ACTIONS.EDIT, roles: ["admin"] }, async (auth, req, res) => {
  const input = parseInput(req.body, true);
  if (!await CourseCategory.findByPk(input.categoryId)) throw new AppError(400, "Select an existing Course Category");
  const transaction = await sequelize.transaction();
  try {
    const course = await Course.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!course) { await transaction.rollback(); return res.status(404).json({ message: "Course not found" }); }
    if (course.status === "UNASSIGNED" && input.status && input.status !== "ACTIVE") throw new AppError(400, "Completing an Unassigned Course activates it automatically");
    if (course.status !== "UNASSIGNED" && !input.status) throw new AppError(400, "Course status must be Active or Inactive");
    const nextStatus = course.status === "UNASSIGNED" ? "ACTIVE" : input.status!;
    const codeInUse = await Course.findOne({ where: { course_code: input.courseCode }, transaction });
    if (codeInUse && codeInUse.id !== course.id) { await transaction.rollback(); return res.status(409).json({ message: "Course code is already in use" }); }
    const before: Record<string, unknown> = { course_code: course.course_code, name: course.name, course_app: course.course_app, category_id: course.category_id, duration_minutes: course.duration_minutes, level: course.level, status: course.status };
    await course.update({ course_code: input.courseCode, name: input.name, course_app: input.courseApp || null, category_id: input.categoryId, duration_minutes: input.durationDays * 480, level: input.level, status: nextStatus }, { transaction });
    const book = input.book ? await persistBook(course.id, input.book, transaction) : null;
    const after: Record<string, unknown> = { course_code: course.course_code, name: course.name, course_app: course.course_app, category_id: course.category_id, duration_minutes: course.duration_minutes, level: course.level, status: course.status };
    if (book) {
      before.book_added_id = null;
      after.book_added_id = book.id;
    }
    const changedFields = Object.keys(after).filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]));
    if (changedFields.length) {
      const changedBefore = Object.fromEntries(changedFields.map((key) => [key, before[key]]));
      const changedAfter = Object.fromEntries(changedFields.map((key) => [key, after[key]]));
      await appendRequestAuditTrail(req, { action: "UPDATE", objectType: "COURSE", objectId: course.id, before: changedBefore, after: changedAfter, processName: "course-update" }, transaction);
    }
    await transaction.commit();
    return res.json({ item: { ...course.toJSON(), duration_days: input.durationDays } });
  } catch (error) { await transaction.rollback(); if ((error as { name?: string }).name === "SequelizeUniqueConstraintError") throw new AppError(409, "Course code is already in use"); throw error; }
}));

coursesRouter.delete("/:id", authorizeActiveRole(ROLES.ADMIN), authorizeCapability("COURSE", ACCESS_ACTIONS.DELETE), authorizedBusinessHandler({ resourceGroup: "COURSE", action: ACCESS_ACTIONS.DELETE, roles: ["admin"] }, async (auth, req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const course = await Course.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!course) { await transaction.rollback(); return res.status(404).json({ message: "Course not found" }); }
    const [quotationCount, trainingCount] = await Promise.all([
      QuotationOrder.count({ where: { course_id: course.id }, transaction }),
      Training.count({ where: { course_id: course.id }, transaction }),
    ]);
    if (quotationCount + trainingCount > 0) { await transaction.rollback(); return res.status(409).json({ message: "This Course is used by a Quotation or Training and cannot be deleted. You can deactivate it instead." }); }
    const assets = await Book.findAll({ attributes: ["azure_blob_key"], where: { course_id: course.id }, transaction });
    const outlineAssets = await CourseOutline.findAll({ attributes: ["azure_blob_key"], where: { course_id: course.id }, transaction });
    const practiceAssets = await CoursePracticeFile.findAll({ attributes: ["azure_blob_key", "azure_container"], where: { course_id: course.id, azure_blob_key: { [Op.ne]: null } }, transaction });
    const before = { course_code: course.course_code, name: course.name, category_id: course.category_id };
    await appendRequestAuditTrail(req, { action: "DELETE", objectType: "COURSE", objectId: course.id, before, processName: "course-delete" }, transaction);
    await Book.destroy({ where: { course_id: course.id }, transaction });
    await CourseOutline.destroy({ where: { course_id: course.id }, transaction });
    await CoursePracticeFile.destroy({ where: { course_id: course.id }, transaction });
    await course.destroy({ transaction });
    await transaction.commit();
    await Promise.all([...assets, ...outlineAssets, ...practiceAssets].filter(asset => asset.azure_blob_key?.includes("/")).map(asset => deleteBlob(asset.azure_blob_key!).catch(() => undefined)));
    return res.status(204).end();
  } catch (error) { await transaction.rollback(); if ((error as { name?: string }).name === "SequelizeForeignKeyConstraintError") return res.status(409).json({ message: "This Course is in use and cannot be deleted. You can deactivate it instead." }); throw error; }
}));
