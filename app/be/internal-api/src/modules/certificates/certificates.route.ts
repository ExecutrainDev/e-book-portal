import { Router } from "express";
import Joi from "joi";
import { Op } from "sequelize";
import { ACCESS_ACTIONS, ROLES } from "@mis/shared-types";
import { sequelize } from "../../database/sequelize";
import { Account, Certificate, CertificateCourseAlias, CertificateTemplate, Course, Participant, StudentMasterProfile, Training } from "../../database/models";
import { AppError } from "../../errors/app-error";
import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";
import { validateBody } from "../../utils/joi-validation";
import { appendRequestAuditTrail, appendRequestAuditTrailBatch } from "../audit-trail/audit-trail.service";
import { CERTIFICATE_CRITERIA, certificatePdf, certificatePdfForRecord, certificateTrainingDetail, DEFAULT_CERTIFICATE_SERIAL_FORMAT, formatCertificateSerial, issueCertificates, jakartaDate, type CertificateSnapshot } from "./certificates.service";
import { certificateHardcopyPrintHtml, certificateHardcopyPptx } from "./certificate-hardcopy-pptx";

export const certificatesRouter = Router();
const permission = (action: typeof ACCESS_ACTIONS[keyof typeof ACCESS_ACTIONS]) => ({ roles: [ROLES.ADMIN], resourceGroup: "CERTIFICATE" as const, action });
const guid = () => Joi.string().guid().required();
certificatesRouter.param("id", (_req, _res, next, id) => { next(Joi.string().guid().validate(id).error ? new AppError(400, "Invalid identifier") : undefined); });

certificatesRouter.get("/", authorizedBusinessHandler(permission(ACCESS_ACTIONS.VIEW), async (_auth, _req, res) => {
  const [templates, aliases, courses, trainings, certificates, accounts, participants] = await Promise.all([
    CertificateTemplate.findAll({ order: [["created_at", "ASC"], ["template_name", "ASC"]] }), CertificateCourseAlias.findAll({ order: [["created_at", "DESC"]] }),
    Course.findAll({ attributes: ["id", "name"], order: [["name", "ASC"]] }),
    Training.findAll({ attributes: ["id", "name", "course_id", "class_code", "class_code_year", "status"], order: [["created_at", "DESC"]] }),
    Certificate.findAll({ order: [["created_at", "DESC"]] }), Account.findAll({ attributes: ["id", "name"], order: [["name", "ASC"]] }),
    Participant.findAll({ attributes: ["training_id"], raw: true }),
  ]);
  const templateByDesign = new Map<string, CertificateTemplate>();
  for (const item of templates) {
    const designKey = item.design_key === "MICROSOFT" ? "MICROSOFT" : "EXECUTRAIN";
    if (!templateByDesign.has(designKey)) templateByDesign.set(designKey, item);
  }
  return res.json({ templates: (["EXECUTRAIN", "MICROSOFT"] as const).flatMap(designKey => {
    const t = templateByDesign.get(designKey);
    if (!t) return [];
    let serialFormat = t.series_format?.trim() || DEFAULT_CERTIFICATE_SERIAL_FORMAT;
    try { formatCertificateSerial(serialFormat, new Date(), "1"); } catch { serialFormat = DEFAULT_CERTIFICATE_SERIAL_FORMAT; }
    return [{ id: t.id, name: designKey === "MICROSOFT" ? "Microsoft Certificate of Achievement" : "ExecuTrain", designKey, serialFormat, signee: t.signature ?? "", signeeRole: t.signee_role ?? "Director", signatureImage: t.signature_image ?? null }];
  }), criteria: CERTIFICATE_CRITERIA,
    aliases: aliases.filter(a => a.training_id).map(a => { const training = trainings.find(t => t.id === a.training_id); return { id: a.id, trainingId: a.training_id, courseName: courses.find(c => c.id === training?.course_id)?.name ?? training?.name ?? "", trainingLabel: training ? `${training.class_code} / ${training.class_code_year}` : "", aliasName: a.alias_name, usedSince: a.created_at }; }),
    courses, accounts,
    trainings: trainings.filter(t => !["DRAFT", "CANCELLED"].includes(t.status)).map(t => {
      const participantCount = participants.filter(p => p.training_id === t.id).length;
      const issuedCount = certificates.filter(c => c.training_id === t.id).length;
      return { id: t.id, classCode: t.class_code, year: t.class_code_year, courseId: t.course_id, courseName: courses.find(c => c.id === t.course_id)?.name ?? t.name, status: t.status, allCertificatesIssued: participantCount > 0 && issuedCount >= participantCount };
    }),
    issued: trainings.filter(t => certificates.some(c => c.training_id === t.id)).map(t => {
      const issued = certificates.filter(c => c.training_id === t.id);
      return { id: t.id, classCode: t.class_code, year: t.class_code_year, courseId: t.course_id, courseName: courses.find(c => c.id === t.course_id)?.name ?? t.name,
        generatedDate: issued[0].publish_date, accountIds: [...new Set(issued.map(c => c.snapshot?.accountId).filter(Boolean))],
        accounts: [...new Set(issued.map(c => c.snapshot?.accountName).filter(Boolean))].join(", "), count: issued.length };
    }),
  });
}));

certificatesRouter.post("/templates", authorizedBusinessHandler(permission(ACCESS_ACTIONS.CREATE), async (_auth, req, res) => {
  const body = validateBody<{ id: string; designKey: "EXECUTRAIN" | "MICROSOFT"; name: string; serialFormat?: string; signee: string; signeeRole?: string; signatureImage?: string | null }>(Joi.object({
    id: guid(),
    designKey: Joi.string().valid("EXECUTRAIN", "MICROSOFT").required(),
    name: Joi.string().trim().max(150).required(),
    serialFormat: Joi.string().trim().max(100).allow("").optional(),
    signee: Joi.string().trim().max(200).required(),
    signeeRole: Joi.string().trim().max(100).allow("").optional(),
    signatureImage: Joi.string().pattern(/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/).max(5_000_000).allow(null, "").optional(),
  }).unknown(false), req.body);
  const serialFormat = body.serialFormat?.trim() || DEFAULT_CERTIFICATE_SERIAL_FORMAT;
  formatCertificateSerial(serialFormat, new Date(), "1");
  const item = await sequelize.transaction(async transaction => {
    const before = await CertificateTemplate.findByPk(body.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!before) throw new AppError(404, "Template not found");
    const storedDesignKey = before.design_key === "MICROSOFT" ? "MICROSOFT" : "EXECUTRAIN";
    if (storedDesignKey !== body.designKey) throw new AppError(409, "Template design does not match the selected template");
    const values = {
      design_key: body.designKey,
      template_name: body.name,
      series_format: serialFormat,
      signature: body.signee,
      signee_role: body.signeeRole?.trim() || "Director",
      signature_image: body.signatureImage ? body.signatureImage : null,
      publish_criteria: CERTIFICATE_CRITERIA,
    };
    const old = before ? Object.fromEntries(Object.keys(values).map(k => [k, before.get(k)])) : null;
    const item = await before.update(values, { transaction });
    if (JSON.stringify(old) !== JSON.stringify(values)) await appendRequestAuditTrail(req, { action: "UPDATE", objectType: "CERTIFICATE_TEMPLATE", objectId: item.id, before: old, after: values }, transaction);
    return item;
  });
  res.json({ id: item.id });
}));

certificatesRouter.post("/aliases", authorizedBusinessHandler(permission(ACCESS_ACTIONS.CREATE), async (_auth, req, res) => {
  const body = validateBody<{ id?: string; trainingId: string; aliasName: string }>(Joi.object({ id: Joi.string().guid(), trainingId: guid(), aliasName: Joi.string().trim().max(150).required() }).unknown(false), req.body);
  const item = await sequelize.transaction(async transaction => {
    const training = await Training.findByPk(body.trainingId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!training || training.status !== "COMPLETED") throw new AppError(404, "Finished Training not found");
    const duplicate = await CertificateCourseAlias.findOne({ where: { training_id: body.trainingId }, transaction });
    if (duplicate && duplicate.id !== body.id) throw new AppError(409, "This Training already has an alias");
    const before = body.id ? await CertificateCourseAlias.findByPk(body.id, { transaction, lock: transaction.LOCK.UPDATE }) : null;
    if (body.id && !before) throw new AppError(404, "Alias not found");
    const values = { course_id: null, training_id: body.trainingId, alias_name: body.aliasName };
    const old = before ? { training_id: before.training_id, alias_name: before.alias_name } : null;
    const item = before ? await before.update(values, { transaction }) : await CertificateCourseAlias.create(values, { transaction });
    if (!old || JSON.stringify(old) !== JSON.stringify(values)) await appendRequestAuditTrail(req, { action: old ? "UPDATE" : "CREATE", objectType: "CERTIFICATE_ALIAS", objectId: item.id, ...(old ? { before: old } : {}), after: values }, transaction);
    return item;
  });
  res.json({ id: item.id });
}));

certificatesRouter.delete("/aliases/:id", authorizedBusinessHandler(permission(ACCESS_ACTIONS.DELETE), async (_auth, req, res) => {
  await sequelize.transaction(async transaction => {
    const item = await CertificateCourseAlias.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!item) throw new AppError(404, "Alias not found");
    await appendRequestAuditTrail(req, { action: "DELETE", objectType: "CERTIFICATE_ALIAS", objectId: item.id, before: { training_id: item.training_id, alias_name: item.alias_name } }, transaction);
    await item.destroy({ transaction });
  });
  res.json({ deleted: true });
}));

certificatesRouter.get("/trainings/:id", authorizedBusinessHandler(permission(ACCESS_ACTIONS.VIEW), async (_auth, req, res) => {
  const detail = await sequelize.transaction(transaction => certificateTrainingDetail(req.params.id, transaction));
  res.json(detail);
}));

certificatesRouter.post("/preview", authorizedBusinessHandler(permission(ACCESS_ACTIONS.VIEW), async (_auth, req, res) => {
  const body = validateBody<{
    designKey: "EXECUTRAIN" | "MICROSOFT";
    serialNumber: string;
    participantName: string;
    companyName?: string;
    courseName: string;
    trainingDateLabel?: string;
    trainingLocation?: string;
    signee: string;
    signeeRole?: string;
    signatureImage?: string | null;
  }>(Joi.object({
    designKey: Joi.string().valid("EXECUTRAIN", "MICROSOFT").required(),
    serialNumber: Joi.string().trim().max(255).required(),
    participantName: Joi.string().trim().max(255).required(),
    companyName: Joi.string().trim().max(255).allow("").optional(),
    courseName: Joi.string().trim().max(255).required(),
    trainingDateLabel: Joi.string().trim().max(300).allow("").optional(),
    trainingLocation: Joi.string().trim().max(150).allow("").optional(),
    signee: Joi.string().trim().max(200).required(),
    signeeRole: Joi.string().trim().max(100).allow("").optional(),
    signatureImage: Joi.string().pattern(/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/).max(5_000_000).allow(null, "").optional(),
  }).unknown(false), req.body);

  const today = jakartaDate(new Date());
  const templateName = body.designKey === "MICROSOFT" ? "Microsoft Certificate of Achievement" : "ExecuTrain";
  const snapshot: CertificateSnapshot = {
    version: 1,
    participantName: body.participantName,
    accountName: body.companyName?.trim() || null,
    accountId: null,
    courseName: body.courseName,
    printedCourseName: body.courseName,
    classCode: "PREVIEW",
    year: Number(today.slice(0, 4)),
    requestFormNumber: "PREVIEW",
    designKey: body.designKey,
    sessionDates: [],
    trainingDateLabel: body.trainingDateLabel?.trim() || today,
    trainingLocation: body.trainingLocation === undefined ? "Jakarta" : body.trainingLocation.trim(),
    templateName,
    signee: body.signee,
    signeeRole: body.signeeRole?.trim() || null,
    signatureImage: body.signatureImage || null,
    serialNumber: body.serialNumber,
    issuedOn: today,
  };
  const pdf = await certificatePdf(snapshot);
  res.setHeader("Cache-Control", "private, no-store");
  return res.json({ fileName: "certificate-preview.pdf", contentBase64: pdf.toString("base64") });
}));

certificatesRouter.post("/generate", authorizedBusinessHandler(permission(ACCESS_ACTIONS.CREATE), async (_auth, req, res) => {
  const body = validateBody<{ trainingId: string; trainingLocation?: string }>(Joi.object({
    trainingId: guid(),
    trainingLocation: Joi.string().trim().max(150).allow("").optional(),
  }).unknown(false), req.body);
  const result = await sequelize.transaction(async transaction => {
    const result = await issueCertificates(body.trainingId, body.trainingLocation, transaction);
    await appendRequestAuditTrailBatch(req, result.created.map(cert => ({ action: "CREATE", objectType: "CERTIFICATE", objectId: cert.id, after: { training_id: cert.training_id, participant_id: cert.participant_id, serial_number: cert.serial_number } })), transaction);
    return { createdCount: result.created.length, alreadyIssued: result.alreadyIssued, skipped: result.skipped };
  });
  res.json(result);
}));

certificatesRouter.get("/me/:id/document", authorizedBusinessHandler({ roles: [ROLES.STUDENT] }, async (auth, req, res) => {
  const certificate = await Certificate.findByPk(req.params.id);
  if (!certificate || !certificate.publish_date) throw new AppError(404, "Certificate not found");
  const profile = await StudentMasterProfile.findOne({ where: { keycloak_subject: auth.userId }, attributes: ["student_id"] });
  const ownership = profile?.student_id
    ? { [Op.or]: [{ student_subject: auth.userId }, { student_id: profile.student_id }] }
    : { student_subject: auth.userId };
  const participant = await Participant.findOne({ where: { id: certificate.participant_id, ...ownership }, attributes: ["id"] });
  if (!participant) throw new AppError(404, "Certificate not found");
  if (certificate.snapshot?.version !== 1) throw new AppError(409, "This historical certificate has no saved document snapshot");
  const pdf = await certificatePdfForRecord(certificate);
  res.setHeader("Cache-Control", "private, no-store");
  return res.json({ fileName: `${certificate.serial_number.replace(/[^a-z0-9_-]/gi, "_")}.pdf`, contentBase64: pdf.toString("base64") });
}));

certificatesRouter.get("/:id/document", authorizedBusinessHandler(permission(ACCESS_ACTIONS.VIEW), async (_auth, req, res) => {
  const certificate = await Certificate.findByPk(req.params.id);
  if (!certificate) throw new AppError(404, "Certificate not found");
  if (certificate.snapshot?.version !== 1) throw new AppError(409, "This historical certificate has no saved document snapshot");
  const pdf = await certificatePdfForRecord(certificate);
  res.setHeader("Cache-Control", "private, no-store");
  res.json({ fileName: `${certificate.serial_number.replace(/[^a-z0-9_-]/gi, "_")}.pdf`, contentBase64: pdf.toString("base64") });
}));

certificatesRouter.get("/:id/hardcopy-document", authorizedBusinessHandler(permission(ACCESS_ACTIONS.VIEW), async (_auth, req, res) => {
  const certificate = await Certificate.findByPk(req.params.id);
  if (!certificate) throw new AppError(404, "Certificate not found");
  if (certificate.snapshot?.version !== 1) throw new AppError(409, "This historical certificate has no saved document snapshot");
  const pptx = await certificateHardcopyPptx(certificate.snapshot as CertificateSnapshot);
  res.setHeader("Cache-Control", "private, no-store");
  res.json({ fileName: `${certificate.serial_number.replace(/[^a-z0-9_-]/gi, "_")}_hardcopy.pptx`, contentBase64: pptx.toString("base64") });
}));

certificatesRouter.get("/:id/hardcopy-print", authorizedBusinessHandler(permission(ACCESS_ACTIONS.VIEW), async (_auth, req, res) => {
  const certificate = await Certificate.findByPk(req.params.id);
  if (!certificate) throw new AppError(404, "Certificate not found");
  if (certificate.snapshot?.version !== 1) throw new AppError(409, "This historical certificate has no saved document snapshot");
  const html = await certificateHardcopyPrintHtml(certificate.snapshot as CertificateSnapshot);
  res.setHeader("Cache-Control", "private, no-store");
  res.json({ html });
}));
