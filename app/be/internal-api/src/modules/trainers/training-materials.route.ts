import { randomUUID } from "node:crypto";
import { Router } from "express";
import Joi from "joi";
import { Op, type Transaction } from "sequelize";
import { ROLES } from "@mis/shared-types";
import { createBlobReadUrl, deleteBlob, isAzureBlobKey, uploadBlob } from "../../services/azure-blob-storage";
import { sequelize } from "../../database/sequelize";
import { ClassMaterial, CoursePracticeFile, Participant, StudentMasterProfile, Training, TrainingSession } from "../../database/models";
import { TrainerProfile } from "../../database/models/trainer-profile.model";
import { AppError } from "../../errors/app-error";
import { authorizeActiveRole } from "../../middlewares/authorize.middleware";
import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";
import { validateBody } from "../../utils/joi-validation";
import { appendRequestAuditTrail } from "../audit-trail/audit-trail.service";
import { assertCanEditAssignedTraining, findTrainingsInTrainerScope } from "../trainings/trainer-scope";

export const trainingMaterialsRouter = Router();
export const trainingMaterialsServiceRouter = Router();

trainingMaterialsServiceRouter.get("/me/training-ids", authorizedBusinessHandler({ roles: ["student"] }, async (auth, _req, res) => {
  const profile = await StudentMasterProfile.findOne({ where: { keycloak_subject: auth.userId, portal_enabled: true }, attributes: ["id"] });
  if (!profile) throw new AppError(404, "Student profile not found");
  const participants = await Participant.findAll({ where: { student_subject: auth.userId }, attributes: ["training_id"], raw: true });
  return res.json({ trainingIds: [...new Set(participants.map(item => item.training_id))] });
}));

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set([".pdf", ".ppt", ".pptx", ".doc", ".docx"]);

function jakartaDate(value: Date | string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(value));
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function previousDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day - 1)).toISOString().slice(0, 10);
}

type StoredUpload = { url: string; blobKey: string; format: string | null };

async function uploadPracticeFile(buffer: Buffer, fileName: string, publicId: string): Promise<StoredUpload> {
  const extension = fileName.slice(fileName.lastIndexOf(".") + 1).toLowerCase();
  const contentTypes: Record<string, string> = { pdf: "application/pdf", ppt: "application/vnd.ms-powerpoint", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" };
  const result = await uploadBlob({ container: "documents", blobName: `training-practice-files/${publicId}.${extension}`, buffer, contentType: contentTypes[extension], downloadName: fileName });
  return { url: result.url, blobKey: result.blobKey, format: extension };
}

function signedDownloadUrl(blobKey: string | null) {
  if (!isAzureBlobKey(blobKey)) return null;
  return createBlobReadUrl(blobKey);
}

function validateFile(fileNameInput: string, contentBase64: string) {
  const fileName = fileNameInput.replaceAll("\\", "/").split("/").pop()?.trim() ?? "";
  const extension = fileName.slice(fileName.lastIndexOf(".")).toLowerCase();
  if (!fileName || fileName.length > 255 || !ALLOWED_EXTENSIONS.has(extension)) {
    throw new AppError(400, "Practice Files must be PDF, PPT, PPTX, DOC, or DOCX files");
  }
  const buffer = Buffer.from(contentBase64, "base64");
  if (!buffer.length || buffer.byteLength > MAX_FILE_BYTES) {
    throw new AppError(400, "Each Practice File must be no larger than 10 MB");
  }
  const isPdf = extension === ".pdf" && buffer.subarray(0, 5).equals(Buffer.from("%PDF-"));
  const isLegacyOffice = [".ppt", ".doc"].includes(extension) && buffer.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]));
  const isOpenXmlOffice = [".pptx", ".docx"].includes(extension) && buffer.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  if (!isPdf && !isLegacyOffice && !isOpenXmlOffice) {
    throw new AppError(400, "The file content does not match its PDF, PowerPoint, or Word extension");
  }
  return { fileName, buffer };
}

async function trainerTraining(trainingId: string, subject: string, email?: string, requireEdit = false) {
  let profile = await TrainerProfile.findOne({ where: { keycloak_subject: subject } });
  if (!profile && email) profile = await TrainerProfile.findOne({ where: { email } });
  if (!profile) {
    throw new AppError(404, "Assigned Training not found");
  }
  if (profile.status !== "ACTIVE") throw new AppError(403, "An active Trainer profile is required");
  if (!(await findTrainingsInTrainerScope(profile.id)).some((training) => training.id === trainingId)) {
    throw new AppError(404, "Assigned Training not found");
  }
  if (requireEdit) await assertCanEditAssignedTraining(profile.id, trainingId);
  const training = await Training.findByPk(trainingId);
  if (!training) throw new AppError(404, "Assigned Training not found");
  return training;
}

async function shareWindow(trainingId: string) {
  const sessions = await TrainingSession.findAll({ where: { training_id: trainingId }, attributes: ["starts_at"], order: [["starts_at", "ASC"]] });
  const firstSession = sessions[0];
  if (!firstSession) throw new AppError(409, "This Training has no scheduled session yet");
  const hMinusOne = previousDate(jakartaDate(firstSession.starts_at));
  return { available: jakartaDate(new Date()) >= hMinusOne, hMinusOne };
}

export async function materialRows(trainingId: string) {
  const rows = await ClassMaterial.findAll({ where: { training_id: trainingId }, order: [["created_at", "ASC"], ["id", "ASC"]] });
  const urls = rows.map((row) => row.material_url);
  const courseFiles = urls.length
    ? await CoursePracticeFile.findAll({ where: { file_url: { [Op.in]: urls } } })
    : [];
  const courseFileByUrl = new Map(courseFiles.map((file) => [file.file_url, file]));
  return rows.map((row) => {
    const courseFile = courseFileByUrl.get(row.material_url);
    const publicId = row.azure_blob_key ?? courseFile?.azure_blob_key ?? null;
    const resourceType = row.azure_container ?? courseFile?.azure_container ?? null;
    const format = row.azure_format ?? courseFile?.azure_format ?? null;
    let fallbackName = row.material_url;
    try { fallbackName = decodeURIComponent(new URL(row.material_url).pathname.split("/").pop() || "Practice File"); }
    catch { /* Keep the stored URL as the final display fallback. */ }
    const name = row.file_name ?? courseFile?.file_name ?? fallbackName;
    let urlPath = "";
    try { urlPath = new URL(row.material_url).pathname.toLowerCase(); } catch { /* Keep the filename and stored format checks. */ }
    const isPdf = /\.pdf$/i.test(name) || String(format ?? "").toLowerCase() === "pdf" || urlPath.endsWith(".pdf");
    return {
      id: row.id,
      name,
      isPdf,
      readerAvailable: isPdf && isAzureBlobKey(publicId),
      downloadUrl: signedDownloadUrl(publicId) ?? (row.uploaded_by_subject ? null : row.material_url),
      sharedAt: row.shared_at,
      uploadedByTrainer: Boolean(row.uploaded_by_subject),
      createdAt: row.created_at,
    };
  });
}

trainingMaterialsRouter.get("/trainings/:trainingId", authorizeActiveRole(ROLES.TRAINER), authorizedBusinessHandler({ roles: ["trainer"] }, async (auth, req, res) => {
  await trainerTraining(req.params.trainingId, auth.userId, auth.email);
  const [items, window] = await Promise.all([materialRows(req.params.trainingId), shareWindow(req.params.trainingId)]);
  return res.json({ items, shareAvailable: window.available, shareAvailableDate: window.hMinusOne });
}));

trainingMaterialsRouter.post("/trainings/:trainingId/upload", authorizeActiveRole(ROLES.TRAINER), authorizedBusinessHandler({ roles: ["trainer"] }, async (auth, req, res) => {
  const body = validateBody<{ fileName: string; contentBase64: string }>(Joi.object({
    fileName: Joi.string().trim().min(1).max(255).required(),
    contentBase64: Joi.string().max(14_000_000).pattern(/^[A-Za-z0-9+/]+={0,2}$/).required(),
  }).unknown(false), req.body);
  const training = await trainerTraining(req.params.trainingId, auth.userId, auth.email, true);
  if (["COMPLETED", "CANCELLED"].includes(training.status)) throw new AppError(409, "Practice Files cannot be uploaded to a finished or cancelled Training");
  const { fileName, buffer } = validateFile(body.fileName, body.contentBase64);
  const publicId = `training-${training.id}-${randomUUID()}`;
  const uploaded = await uploadPracticeFile(buffer, fileName, publicId);
  const materialId = randomUUID();
  try {
    await sequelize.transaction(async (transaction: Transaction) => {
      await ClassMaterial.create({
        id: materialId,
        training_id: training.id,
        material_url: uploaded.url,
        file_name: fileName,
        azure_blob_key: uploaded.blobKey,
        azure_container: "documents",
        azure_format: uploaded.format,
        uploaded_by_subject: auth.userId,
        shared_at: null,
      }, { transaction });
      await appendRequestAuditTrail(req, {
        action: "CREATE",
        objectType: "CLASS_MATERIAL",
        objectId: materialId,
        after: { training_id: training.id, file_name: fileName, uploaded_by_subject: auth.userId },
        processName: "trainer-practice-file-upload",
      }, transaction);
    });
  } catch (error) {
    await deleteBlob(uploaded.blobKey).catch(() => undefined);
    throw error;
  }
  return res.status(201).json({ item: (await materialRows(training.id)).find((row) => row.id === materialId) });
}));

trainingMaterialsRouter.delete("/trainings/:trainingId/:materialId", authorizeActiveRole(ROLES.TRAINER), authorizedBusinessHandler({ roles: ["trainer"] }, async (auth, req, res) => {
  await trainerTraining(req.params.trainingId, auth.userId, auth.email, true);
  const row = await ClassMaterial.findOne({ where: { id: req.params.materialId, training_id: req.params.trainingId, uploaded_by_subject: auth.userId } });
  if (!row) throw new AppError(404, "Trainer-uploaded Practice File not found");
  await sequelize.transaction(async (transaction) => {
    await row.destroy({ transaction });
    await appendRequestAuditTrail(req, {
      action: "DELETE",
      objectType: "CLASS_MATERIAL",
      objectId: row.id,
      before: { training_id: row.training_id, file_name: row.file_name },
      processName: "trainer-practice-file-delete",
    }, transaction);
  });
  if (row.azure_blob_key?.includes("/")) await deleteBlob(row.azure_blob_key).catch(() => undefined);
  return res.status(204).end();
}));

trainingMaterialsRouter.post("/trainings/:trainingId/share", authorizeActiveRole(ROLES.TRAINER), authorizedBusinessHandler({ roles: ["trainer"] }, async (auth, req, res) => {
  const training = await trainerTraining(req.params.trainingId, auth.userId, auth.email, true);
  if (["COMPLETED", "CANCELLED"].includes(training.status)) throw new AppError(409, "Practice Files cannot be shared for a finished or cancelled Training");
  const window = await shareWindow(req.params.trainingId);
  if (!window.available) throw new AppError(409, `Practice Files can be shared starting ${window.hMinusOne} (H-1, Asia/Jakarta)`);
  const unshared = await ClassMaterial.findAll({ where: { training_id: req.params.trainingId, shared_at: null } });
  if (!unshared.length) throw new AppError(409, "There are no unshared Practice Files for this Training");
  const sharedAt = new Date();
  await sequelize.transaction(async (transaction) => {
    await ClassMaterial.update({ shared_at: sharedAt }, { where: { id: { [Op.in]: unshared.map((row) => row.id) } }, transaction });
    await appendRequestAuditTrail(req, {
      action: "UPDATE",
      objectType: "TRAINING_CLASS_MATERIALS",
      objectId: req.params.trainingId,
      before: { shared_at: null, material_ids: unshared.map((row) => row.id) },
      after: { shared_at: sharedAt.toISOString(), material_ids: unshared.map((row) => row.id) },
      processName: "trainer-practice-file-share",
    }, transaction);
  });
  return res.json({ sharedCount: unshared.length, sharedAt: sharedAt.toISOString() });
}));

trainingMaterialsServiceRouter.get("/me/trainings/:trainingId", authorizedBusinessHandler({ roles: ["student"] }, async (auth, req, res) => {
  const profile = await StudentMasterProfile.findOne({ where: { keycloak_subject: auth.userId, portal_enabled: true }, attributes: ["id"] });
  if (!profile) throw new AppError(404, "Student profile not found");
  const enrollment = await Participant.findOne({ where: { training_id: req.params.trainingId, student_subject: auth.userId }, attributes: ["id"] });
  if (!enrollment) throw new AppError(404, "Training enrollment not found");
  const items = (await materialRows(req.params.trainingId))
    .filter((item) => item.sharedAt !== null)
    .map(({ id, name, downloadUrl, sharedAt, isPdf, readerAvailable }) => ({ id, name, isPdf, readerAvailable, downloadUrl: isPdf ? null : downloadUrl, sharedAt }));
  return res.json({ items });
}));
