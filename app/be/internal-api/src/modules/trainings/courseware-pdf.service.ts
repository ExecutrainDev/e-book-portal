import { execFile as execFileCallback } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { Op } from "sequelize";
import { downloadBlob, isAzureBlobKey } from "../../services/azure-blob-storage";
import { ClassMaterial, CoursePracticeFile, Participant, StudentMasterProfile, Book, Training, TrainerProfile } from "../../database/models";
import { AppError } from "../../errors/app-error";
import { findTrainingsInTrainerScope } from "./trainer-scope";

const execFile = promisify(execFileCallback);
const MAX_PDF_BYTES = 500 * 1024 * 1024;
const MAX_PDF_PAGES = 2000;
const MAX_RENDER_PIXELS = 2200;
const MAX_PAGE_IMAGE_BYTES = 12 * 1024 * 1024;
const CACHE_TTL_MS = 2 * 60 * 1000;
const CACHE_MAX_BYTES = 150 * 1024 * 1024;
const PAGE_CACHE_TTL_MS = 10 * 60 * 1000;
const PAGE_CACHE_MAX_BYTES = 150 * 1024 * 1024;
const pdfCache = new Map<string, { buffer: Buffer; pageCount: number; pageWidth: number; pageHeight: number; expiresAt: number }>();
const pageImageCache = new Map<string, { image: Buffer; expiresAt: number }>();
const pageImageInFlight = new Map<string, Promise<Buffer>>();

export type AuthorizedCoursewarePdf = {
  cacheKey: string;
  fileName: string;
  blobKey: string;
  format: string;
};

export async function authorizeCoursewarePdf(trainingId: string, materialId: string, subject: string): Promise<AuthorizedCoursewarePdf> {
  const profile = await StudentMasterProfile.findOne({ where: { keycloak_subject: subject, portal_enabled: true }, attributes: ["id"] });
  if (!profile) throw new AppError(404, "Student profile not found");

  const [enrollment, training, material] = await Promise.all([
    Participant.findOne({ where: { training_id: trainingId, student_subject: subject }, attributes: ["id"] }),
    Training.findOne({ where: { id: trainingId, status: { [Op.notIn]: ["DRAFT", "CANCELLED"] } }, attributes: ["id"] }),
    ClassMaterial.findOne({ where: { id: materialId, training_id: trainingId, shared_at: { [Op.ne]: null } } }),
  ]);
  if (!enrollment || !training || !material) throw new AppError(404, "Shared course material not found");

  const courseFile = await CoursePracticeFile.findOne({ where: { file_url: material.material_url } });
  const fileName = material.file_name ?? courseFile?.file_name ?? "";
  const format = (material.azure_format ?? courseFile?.azure_format ?? "").toLowerCase();
  let urlPath = "";
  try { urlPath = new URL(material.material_url).pathname.toLowerCase(); } catch { /* URL may be a legacy storage key. */ }
  const isPdf = fileName.toLowerCase().endsWith(".pdf") || format === "pdf" || urlPath.endsWith(".pdf");
  if (!isPdf) throw new AppError(415, "This material is not a PDF");

  const publicId = material.azure_blob_key ?? courseFile?.azure_blob_key ?? null;
  if (!publicId || !isAzureBlobKey(publicId)) throw new AppError(409, "This PDF is not stored in Azure Courseware storage. Ask an Admin to upload it to the Course.");

  return { cacheKey: `material:${trainingId}:${materialId}`, fileName, blobKey: publicId, format: format || "pdf" };
}

export async function authorizeCoursewareBookPdf(trainingId: string, subject: string): Promise<AuthorizedCoursewarePdf> {
  const profile = await StudentMasterProfile.findOne({ where: { keycloak_subject: subject, portal_enabled: true }, attributes: ["id"] });
  if (!profile) throw new AppError(404, "Student profile not found");

  const [enrollment, training] = await Promise.all([
    Participant.findOne({ where: { training_id: trainingId, student_subject: subject }, attributes: ["id"] }),
    Training.findOne({ where: { id: trainingId, status: { [Op.notIn]: ["DRAFT", "CANCELLED"] } }, attributes: ["id", "course_id", "book_id"] }),
  ]);
  if (!enrollment || !training) throw new AppError(404, "Courseware book not found");

  const book = training.book_id
    ? await Book.findOne({ where: { id: training.book_id, course_id: training.course_id } })
    : null;
  if (!book) throw new AppError(404, "No book is assigned to this Training");
  if (!book.azure_blob_key || !isAzureBlobKey(book.azure_blob_key)) throw new AppError(409, "This book is not stored in Azure Course storage");

  const lowerId = book.azure_blob_key.toLowerCase();
  const lowerUrl = (book.file_url ?? "").toLowerCase();
  const isEpub = lowerId.endsWith(".epub") || lowerUrl.endsWith(".epub");
  const ext = isEpub ? "epub" : "pdf";

  return {
    cacheKey: `book:${trainingId}:${book.id}`,
    fileName: isEpub ? "Book.epub" : "Book.pdf",
    blobKey: book.azure_blob_key,
    format: ext,
  };
}

export async function authorizeTrainerCoursewareBookPdf(trainingId: string, subject: string, email?: string | null): Promise<AuthorizedCoursewarePdf> {
  let profile = await TrainerProfile.findOne({ where: { keycloak_subject: subject }, attributes: ["id"] });
  if (!profile && email) profile = await TrainerProfile.findOne({ where: { email }, attributes: ["id"] });
  if (!profile) throw new AppError(404, "Trainer profile not found");

  const assigned = await findTrainingsInTrainerScope(profile.id);
  if (!assigned.some((item) => item.id === trainingId)) throw new AppError(404, "Assigned Training not found");

  const training = await Training.findByPk(trainingId, { attributes: ["id", "course_id", "book_id"] });
  if (!training) throw new AppError(404, "Assigned Training not found");
  const book = training.book_id
    ? await Book.findOne({ where: { id: training.book_id, course_id: training.course_id } })
    : null;
  if (!book) throw new AppError(404, "No Book is assigned to this Training");
  if (!book.azure_blob_key || !isAzureBlobKey(book.azure_blob_key)) {
    throw new AppError(409, "This Book is not stored in Azure Course storage");
  }

  const isEpub = book.azure_blob_key.toLowerCase().endsWith(".epub") || (book.file_url ?? "").toLowerCase().endsWith(".epub");
  return {
    cacheKey: `book:${trainingId}:${book.id}`,
    fileName: isEpub ? "Book.epub" : "Book.pdf",
    blobKey: book.azure_blob_key,
    format: isEpub ? "epub" : "pdf",
  };
}

export async function authorizeAdminCoursewareBookPdf(bookId: string): Promise<AuthorizedCoursewarePdf> {
  const book = await Book.findByPk(bookId, { attributes: ["id", "azure_blob_key", "file_url"] });
  if (!book) throw new AppError(404, "Course Book not found");
  if (!book.azure_blob_key || !isAzureBlobKey(book.azure_blob_key)) {
    throw new AppError(409, "This Book is not stored in Azure Course storage");
  }

  const isEpub = book.azure_blob_key.toLowerCase().endsWith(".epub") || (book.file_url ?? "").toLowerCase().endsWith(".epub");
  return {
    cacheKey: `admin-book:${book.id}`,
    fileName: isEpub ? "Book.epub" : "Book.pdf",
    blobKey: book.azure_blob_key,
    format: isEpub ? "epub" : "pdf",
  };
}

export async function authorizeAdminTrainingCoursewareBookPdf(trainingId: string): Promise<AuthorizedCoursewarePdf> {
  const training = await Training.findByPk(trainingId, { attributes: ["id", "course_id", "book_id"] });
  if (!training) throw new AppError(404, "Training not found");
  if (!training.book_id) throw new AppError(404, "No Book is assigned to this Training");
  const book = await Book.findOne({ where: { id: training.book_id, course_id: training.course_id } });
  if (!book) throw new AppError(404, "No Book is assigned to this Training");
  if (!book.azure_blob_key || !isAzureBlobKey(book.azure_blob_key)) {
    throw new AppError(409, "This Book is not stored in Azure Course storage");
  }

  const isEpub = book.azure_blob_key.toLowerCase().endsWith(".epub") || (book.file_url ?? "").toLowerCase().endsWith(".epub");
  return {
    cacheKey: `admin-training-book:${training.id}:${book.id}`,
    fileName: isEpub ? "Book.epub" : "Book.pdf",
    blobKey: book.azure_blob_key,
    format: isEpub ? "epub" : "pdf",
  };
}

function parsePageSize(pdfInfoStdout: string): { pageWidth: number; pageHeight: number } {
  const match = pdfInfoStdout.match(/^Page size:\s+([0-9.]+)\s*x\s+([0-9.]+)/m);
  let width = Number(match?.[1]);
  let height = Number(match?.[2]);
  const rotation = Number(pdfInfoStdout.match(/^Page rot:\s+(\d+)/m)?.[1]);
  if (rotation === 90 || rotation === 270) [width, height] = [height, width];
  if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) {
    return { pageWidth: 595, pageHeight: 842 };
  }
  return { pageWidth: width, pageHeight: height };
}

async function loadPdfBuffer(document: AuthorizedCoursewarePdf) {
  const key = document.cacheKey;
  const now = Date.now();
  for (const [cachedKey, cached] of pdfCache) if (cached.expiresAt <= now) pdfCache.delete(cachedKey);
  const cached = pdfCache.get(key);
  if (cached) {
    pdfCache.delete(key);
    pdfCache.set(key, cached);
    return cached;
  }

  const rawBuffer = await downloadBlob(document.blobKey);
  if (rawBuffer.byteLength > MAX_PDF_BYTES) throw new AppError(413, "Courseware book exceeds the maximum allowed size");
  const isPdfHeader = rawBuffer.subarray(0, 5).equals(Buffer.from("%PDF-"));
  const isZipHeader = rawBuffer.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  const isEpub = document.fileName.toLowerCase().endsWith(".epub") || document.blobKey.toLowerCase().endsWith(".epub") || (!isPdfHeader && isZipHeader);

  if (!rawBuffer.length || rawBuffer.byteLength > MAX_PDF_BYTES || (!isPdfHeader && !isEpub)) {
    throw new AppError(415, "Stored Courseware document is not a valid PDF or EPUB");
  }

  const workspace = await mkdtemp(join(tmpdir(), "mis-courseware-pdf-"));
  try {
    const sourcePath = join(workspace, "source.pdf");
    let buffer = rawBuffer;
    if (isEpub) {
      const epubPath = join(workspace, "source.epub");
      await writeFile(epubPath, rawBuffer, { mode: 0o600 });
      try {
        await execFile("mutool", ["convert", "-W", "595", "-H", "842", "-S", "11", "-F", "pdf", "-o", sourcePath, epubPath], { timeout: 60_000, maxBuffer: 1024 * 1024 });
        buffer = await readFile(sourcePath);
      } catch {
        throw new AppError(415, "Could not convert this EPUB book for reading");
      }
    } else {
      await writeFile(sourcePath, buffer, { mode: 0o600 });
    }
    let stdout: string;
    try {
      ({ stdout } = await execFile("pdfinfo", [sourcePath], { timeout: 10_000, maxBuffer: 256 * 1024 }));
    } catch {
      throw new AppError(415, "Could not read this PDF document");
    }
    const pages = Number(stdout.match(/^Pages:\s+(\d+)\s*$/m)?.[1]);
    if (!Number.isSafeInteger(pages) || pages < 1 || pages > MAX_PDF_PAGES) throw new AppError(415, `PDF must contain between 1 and ${MAX_PDF_PAGES} pages`);
    const { pageWidth, pageHeight } = parsePageSize(stdout);

    while (pdfCache.size >= 3 || [...pdfCache.values()].reduce((sum, item) => sum + item.buffer.byteLength, 0) + buffer.byteLength > CACHE_MAX_BYTES) {
      const oldestKey = pdfCache.keys().next().value as string | undefined;
      if (!oldestKey) break;
      pdfCache.delete(oldestKey);
    }
    if (buffer.byteLength <= CACHE_MAX_BYTES) {
      const value = { buffer, pageCount: pages, pageWidth, pageHeight, expiresAt: now + CACHE_TTL_MS };
      pdfCache.set(key, value);
      const expiry = setTimeout(() => {
        if (pdfCache.get(key) === value) pdfCache.delete(key);
      }, CACHE_TTL_MS);
      expiry.unref();
      return value;
    }
    return { buffer, pageCount: pages, pageWidth, pageHeight, expiresAt: now + CACHE_TTL_MS };
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
}

export async function coursewarePdfPage(document: AuthorizedCoursewarePdf, pageNumber: number) {
  const pdf = await loadPdfBuffer(document);
  if (!Number.isSafeInteger(pageNumber) || pageNumber < 1 || pageNumber > pdf.pageCount) throw new AppError(404, "PDF page not found");
  const cacheKey = `${document.cacheKey}:page:${pageNumber}`;
  const now = Date.now();
  for (const [key, cached] of pageImageCache) {
    if (cached.expiresAt <= now) pageImageCache.delete(key);
  }
  const cached = pageImageCache.get(cacheKey);
  if (cached) {
    pageImageCache.delete(cacheKey);
    pageImageCache.set(cacheKey, cached);
    return { pageCount: pdf.pageCount, image: cached.image };
  }

  let rendering = pageImageInFlight.get(cacheKey);
  if (!rendering) {
    rendering = (async () => {
      const workspace = await mkdtemp(join(tmpdir(), "mis-courseware-page-"));
      try {
        const sourcePath = join(workspace, "source.pdf");
        const outputPrefix = join(workspace, "page");
        await writeFile(sourcePath, pdf.buffer, { mode: 0o600 });
        await execFile("pdftoppm", ["-f", String(pageNumber), "-l", String(pageNumber), "-scale-to", String(MAX_RENDER_PIXELS), "-png", "-singlefile", sourcePath, outputPrefix], { timeout: 15_000, maxBuffer: 256 * 1024 });
        const image = await readFile(`${outputPrefix}.png`);
        if (!image.length || image.byteLength > MAX_PAGE_IMAGE_BYTES) throw new AppError(413, "Rendered Courseware page exceeds the image size limit");

        while (pageImageCache.size > 0 && [...pageImageCache.values()].reduce((sum, item) => sum + item.image.byteLength, 0) + image.byteLength > PAGE_CACHE_MAX_BYTES) {
          const oldestKey = pageImageCache.keys().next().value as string | undefined;
          if (!oldestKey) break;
          pageImageCache.delete(oldestKey);
        }
        if (image.byteLength <= PAGE_CACHE_MAX_BYTES) {
          pageImageCache.set(cacheKey, { image, expiresAt: Date.now() + PAGE_CACHE_TTL_MS });
        }
        return image;
      } catch (error) {
        if (error instanceof AppError) throw error;
        throw new AppError(422, "Could not render this PDF page");
      } finally {
        await rm(workspace, { recursive: true, force: true });
      }
    })();
    pageImageInFlight.set(cacheKey, rendering);
  }

  try {
    const image = await rendering;
    return { pageCount: pdf.pageCount, image };
  } finally {
    if (pageImageInFlight.get(cacheKey) === rendering) pageImageInFlight.delete(cacheKey);
  }
}

export async function coursewarePdfInfo(document: AuthorizedCoursewarePdf) {
  const pdf = await loadPdfBuffer(document);
  return { fileName: document.fileName, pageCount: pdf.pageCount, pageWidth: pdf.pageWidth, pageHeight: pdf.pageHeight };
}
