import { execFile as execFileCallback } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { v2 as cloudinary } from "cloudinary";
import { Op } from "sequelize";
import { env } from "../../config/env";
import { ClassMaterial, CoursePracticeFile, Participant, StudentMasterProfile, Book, Training } from "../../database/models";
import { AppError } from "../../errors/app-error";

const execFile = promisify(execFileCallback);
const MAX_PDF_BYTES = 500 * 1024 * 1024;
const MAX_PDF_PAGES = 2000;
const MAX_RENDER_PIXELS = 2200;
const MAX_PAGE_IMAGE_BYTES = 12 * 1024 * 1024;
const CACHE_TTL_MS = 2 * 60 * 1000;
const CACHE_MAX_BYTES = 150 * 1024 * 1024;
const PAGE_CACHE_TTL_MS = 10 * 60 * 1000;
const PAGE_CACHE_MAX_BYTES = 150 * 1024 * 1024;
const pdfCache = new Map<string, { buffer: Buffer; pageCount: number; expiresAt: number }>();
const pageImageCache = new Map<string, { image: Buffer; expiresAt: number }>();
const pageImageInFlight = new Map<string, Promise<Buffer>>();

async function readLimitedBody(response: Response, maxBytes: number) {
  if (!response.body) throw new AppError(502, "Private Courseware PDF response was empty");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new AppError(413, "Courseware PDF exceeds the 10 MB limit");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)), size);
}

export type AuthorizedCoursewarePdf = {
  cacheKey: string;
  fileName: string;
  cloudinaryPublicId: string;
  resourceType: "image" | "raw";
  format: string;
};

function configureCloudinary() {
  if (!env.cloudinaryConfigured) throw new AppError(503, "Courseware storage is not configured");
  cloudinary.config({ cloud_name: env.cloudinaryCloudName, api_key: env.cloudinaryApiKey, api_secret: env.cloudinaryApiSecret, secure: true });
}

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
  const format = (material.cloudinary_format ?? courseFile?.cloudinary_format ?? "").toLowerCase();
  let urlPath = "";
  try { urlPath = new URL(material.material_url).pathname.toLowerCase(); } catch { /* URL may be a legacy storage key. */ }
  const isPdf = fileName.toLowerCase().endsWith(".pdf") || format === "pdf" || urlPath.endsWith(".pdf");
  if (!isPdf) throw new AppError(415, "This material is not a PDF");

  const publicId = material.cloudinary_public_id ?? courseFile?.cloudinary_public_id ?? null;
  const resourceType = material.cloudinary_resource_type ?? courseFile?.cloudinary_resource_type ?? "image";
  if (!publicId) throw new AppError(409, "This PDF is not stored in private Courseware storage. Ask an Admin to upload it to the Course.");
  if (resourceType !== "image" && resourceType !== "raw") throw new AppError(415, "This PDF storage type is not supported by the secure reader");

  return { cacheKey: `material:${trainingId}:${materialId}`, fileName, cloudinaryPublicId: publicId, resourceType, format: format || "pdf" };
}

export async function authorizeCoursewareBookPdf(trainingId: string, subject: string): Promise<AuthorizedCoursewarePdf> {
  const profile = await StudentMasterProfile.findOne({ where: { keycloak_subject: subject, portal_enabled: true }, attributes: ["id"] });
  if (!profile) throw new AppError(404, "Student profile not found");

  const [enrollment, training] = await Promise.all([
    Participant.findOne({ where: { training_id: trainingId, student_subject: subject }, attributes: ["id"] }),
    Training.findOne({ where: { id: trainingId, status: { [Op.notIn]: ["DRAFT", "CANCELLED"] } }, attributes: ["id", "course_id", "book_id"] }),
  ]);
  if (!enrollment || !training) throw new AppError(404, "Courseware book not found");

  let book = training.book_id
    ? await Book.findOne({ where: { id: training.book_id, course_id: training.course_id } })
    : null;
  if (!book) book = await Book.findOne({ where: { course_id: training.course_id }, order: [["created_at", "DESC"], ["id", "DESC"]] });
  if (!book) throw new AppError(404, "No book is assigned to this Training");
  if (!book.cloudinary_public_id) throw new AppError(409, "This book is not stored in private Course storage");

  const lowerId = book.cloudinary_public_id.toLowerCase();
  const lowerUrl = (book.file_url ?? "").toLowerCase();
  const isEpub = lowerId.endsWith(".epub") || lowerUrl.endsWith(".epub");
  const isRaw = isEpub || lowerId.endsWith(".pdf") || lowerUrl.includes("/raw/");
  const ext = isEpub ? "epub" : "pdf";
  const format = isRaw && lowerId.endsWith(`.${ext}`) ? "" : ext;

  return {
    cacheKey: `book:${trainingId}:${book.id}`,
    fileName: isEpub ? "Book.epub" : "Book.pdf",
    cloudinaryPublicId: book.cloudinary_public_id,
    resourceType: isRaw ? "raw" : "image",
    format,
  };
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

  configureCloudinary();
  const url = cloudinary.utils.private_download_url(document.cloudinaryPublicId, document.format, {
    resource_type: document.resourceType,
    type: "authenticated",
    expires_at: Math.floor(now / 1000) + 60,
  });
  const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new AppError(502, "Could not retrieve the private Courseware book");
  const declaredLength = Number(response.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_PDF_BYTES) throw new AppError(413, "Courseware book exceeds the maximum allowed size");
  const rawBuffer = await readLimitedBody(response, MAX_PDF_BYTES);
  const isPdfHeader = rawBuffer.subarray(0, 5).equals(Buffer.from("%PDF-"));
  const isZipHeader = rawBuffer.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  const isEpub = document.fileName.toLowerCase().endsWith(".epub") || document.cloudinaryPublicId.toLowerCase().endsWith(".epub") || (!isPdfHeader && isZipHeader);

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

    while (pdfCache.size >= 3 || [...pdfCache.values()].reduce((sum, item) => sum + item.buffer.byteLength, 0) + buffer.byteLength > CACHE_MAX_BYTES) {
      const oldestKey = pdfCache.keys().next().value as string | undefined;
      if (!oldestKey) break;
      pdfCache.delete(oldestKey);
    }
    if (buffer.byteLength <= CACHE_MAX_BYTES) {
      const value = { buffer, pageCount: pages, expiresAt: now + CACHE_TTL_MS };
      pdfCache.set(key, value);
      const expiry = setTimeout(() => {
        if (pdfCache.get(key) === value) pdfCache.delete(key);
      }, CACHE_TTL_MS);
      expiry.unref();
      return value;
    }
    return { buffer, pageCount: pages, expiresAt: now + CACHE_TTL_MS };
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
  return { fileName: document.fileName, pageCount: pdf.pageCount };
}
