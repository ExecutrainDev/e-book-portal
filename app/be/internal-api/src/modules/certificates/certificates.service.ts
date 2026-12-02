import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { Op, QueryTypes, type Transaction } from "sequelize";
import { sequelize } from "../../database/sequelize";
import { Account, Attendance, Certificate, CertificateCourseAlias, CertificateTemplate, Course, CourseCategory, Participant, RequestFormCourse, StudentMasterProfile, Training, TrainingAssessment, TrainingAssessmentSubmission } from "../../database/models";
import { requiresPrePostTest } from "../trainings/assessment-requirement";
import { AppError } from "../../errors/app-error";
import { participantEligibility } from "../trainings/training-completion.policy";
import { refreshRequestFormCompletion } from "../trainings/training-completion.service";

export const CERTIFICATE_CRITERIA = "All RF Training batches completed; at least 50% session attendance";
export const DEFAULT_CERTIFICATE_SERIAL_FORMAT = "{CLASS}-{MMYY}-{PRODUCT}-{seq6}";
export const jakartaDate = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
export function formatCertificateSerial(
  format: string,
  date: Date,
  sequence: string,
  context?: { classPrefix?: "50" | "30"; productType?: string },
) {
  const effectiveFormat = format.trim() || DEFAULT_CERTIFICATE_SERIAL_FORMAT;
  if (!/\{seq[1-9]\}/.test(effectiveFormat) || /\{(?!YYYY\}|MM\}|MMYY\}|CLASS\}|PRODUCT\}|seq[1-9]\})/.test(effectiveFormat)) {
    throw new AppError(400, "Serial format must include {seq1}-{seq9}; {CLASS}, {MMYY}, {PRODUCT}, {YYYY}, and {MM} are supported");
  }
  const [year, month] = jakartaDate(date).split("-");
  const mmyy = `${month}${year.slice(-2)}`;
  const classPrefix = context?.classPrefix ?? "50";
  const productType = context?.productType?.trim() || "A";
  return effectiveFormat
    .replaceAll("{CLASS}", classPrefix)
    .replaceAll("{MMYY}", mmyy)
    .replaceAll("{PRODUCT}", productType)
    .replaceAll("{YYYY}", year)
    .replaceAll("{MM}", month)
    .replace(/\{seq([1-9])\}/g, (_, width) => sequence.padStart(Number(width), "0"));
}

export async function certificateTrainingDetail(trainingId: string, transaction: Transaction, now = new Date()) {
  const selected = await Training.findByPk(trainingId, { transaction });
  if (!selected) throw new AppError(404, "Training not found");
  const group = await refreshRequestFormCompletion(selected.request_form_id, transaction, now);
  if (!group) throw new AppError(409, "Training must be linked to its Request Form");
  const training = group.trainings.find(t => t.id === trainingId)!;
  const testsRequired = await requiresPrePostTest(selected);
  const participants = await Participant.findAll({ where: { training_id: trainingId }, order: [["full_name", "ASC"]], transaction, lock: transaction.LOCK.UPDATE });
  const sessions = group.sessions.filter(s => s.training_id === trainingId);
  const assessments = await TrainingAssessment.findAll({ where: { training_id: trainingId }, transaction, lock: transaction.LOCK.UPDATE });
  if (assessments.some(a => a.session_id && !sessions.some(s => s.id === a.session_id))) throw new AppError(409, "Assessment sessions do not match this Training");
  const ids = participants.map(p => p.id);
  const attendance = ids.length ? await Attendance.findAll({ where: { participant_id: { [Op.in]: ids } }, transaction, lock: transaction.LOCK.UPDATE }) : [];
  const submissions = ids.length && assessments.length ? await TrainingAssessmentSubmission.findAll({ where: { participant_id: { [Op.in]: ids }, assessment_id: { [Op.in]: assessments.map(a => a.id) }, submitted_at: { [Op.lte]: now } }, transaction, lock: transaction.LOCK.UPDATE }) : [];
  const certificates = await Certificate.findAll({ where: { training_id: trainingId }, transaction });
  const profiles = ids.length ? await StudentMasterProfile.findAll({ where: { keycloak_subject: { [Op.in]: participants.map(p => p.student_subject).filter((id): id is string => Boolean(id)) } }, transaction }) : [];
  const accounts = profiles.length ? await Account.findAll({ where: { id: { [Op.in]: profiles.map(p => p.account_id) } }, transaction }) : [];
  const course = await Course.findByPk(training.course_id, { transaction });
  const [category, rfCourse] = await Promise.all([
    course?.category_id ? CourseCategory.findByPk(course.category_id, { transaction }) : Promise.resolve(null),
    RequestFormCourse.findOne({ where: { request_form_id: group.form.id, course_id: training.course_id }, transaction }),
  ]);
  const isOnline = training.class_format === "ONLINE" || rfCourse?.class_format === "ONLINE";
  const classPrefix: "50" | "30" = isOnline ? "30" : "50";
  const productType = category?.product_type ?? "A";
  return {
    training: { id: training.id, classCode: training.class_code, year: training.class_code_year, name: training.name, courseId: training.course_id, courseName: course?.name ?? training.name, status: training.status, classFormat: training.class_format, classPrefix, productType },
    requestFormNumber: group.form.request_form_number, ready: group.ready,
    batches: group.trainings.map(t => ({ id: t.id, classCode: t.class_code, year: t.class_code_year, status: t.status })),
    sessionDates: [...new Set(sessions.map(s => jakartaDate(new Date(s.starts_at))))].sort(),
    participants: participants.map(p => {
      const profile = profiles.find(s => s.keycloak_subject === p.student_subject);
      const cert = certificates.find(c => c.participant_id === p.id);
      return { id: p.id, name: p.full_name, accountId: profile?.account_id ?? null, accountName: accounts.find(a => a.id === profile?.account_id)?.name ?? null, deliveryMode: p.delivery_mode,
        certificateId: cert?.id ?? null, serialNumber: cert?.serial_number ?? null,
        ...participantEligibility(group.ready, sessions.map(s => s.id), attendance.filter(a => a.participant_id === p.id), assessments, submissions.filter(s => s.participant_id === p.id).map(s => s.assessment_id), testsRequired) };
    }),
  };
}

export type CertificateSnapshot = {
  version: 1; participantName: string; accountName: string | null; accountId: string | null;
  courseName: string; classCode: string; year: number; requestFormNumber: string;
  sessionDates: string[]; templateName: string; signee: string; signeeRole?: string | null; signatureImage?: string | null; serialNumber: string; issuedOn: string;
};

export async function issueCertificates(trainingId: string, templateId: string, transaction: Transaction, now = new Date()) {
  // Recheck on POST under the RF lock, never trust eligibility sent by a browser.
  const detail = await certificateTrainingDetail(trainingId, transaction, now);
  if (!detail.ready) throw new AppError(409, "All Training batches from this Request Form must be completed before generating certificates");
  if (detail.training.classFormat === "HYBRID" && detail.participants.some(p => !p.deliveryMode)) throw new AppError(409, "Set every Hybrid participant to Online or Offline in Manage Participant before generating certificates");
  const template = await CertificateTemplate.findByPk(templateId, { transaction, lock: transaction.LOCK.UPDATE });
  if (!template || !template.signature) throw new AppError(409, "Configure a certificate template and signee first");
  formatCertificateSerial(DEFAULT_CERTIFICATE_SERIAL_FORMAT, now, "1", { classPrefix: detail.training.classPrefix, productType: detail.training.productType });
  const alias = await CertificateCourseAlias.findOne({ where: { course_id: detail.training.courseId }, transaction });
  const eligible = detail.participants.filter(p => p.eligible && !p.certificateId);
  if (!eligible.length && !detail.participants.some(p => p.certificateId)) throw new AppError(409, "No participant meets the attendance and pre-test/post-test requirements");
  const created: Certificate[] = [];
  for (const participant of eligible) {
    const participantPrefix: "50" | "30" = detail.training.classFormat === "HYBRID"
      ? (participant.deliveryMode === "ONLINE" ? "30" : "50")
      : detail.training.classPrefix;
    const serialContext = { classPrefix: participantPrefix, productType: detail.training.productType };
    let serial: string;
    // Global, transaction-safe sequence. Skip historical serials when importing
    // an existing database or changing a template's format.
    do {
      const rows = await sequelize.query<{ last_number: string }>(`INSERT INTO certificate_serial_sequence (id,last_number) VALUES (1,1)
        ON CONFLICT (id) DO UPDATE SET last_number=certificate_serial_sequence.last_number+1 RETURNING last_number`, { transaction, type: QueryTypes.SELECT });
      serial = formatCertificateSerial(DEFAULT_CERTIFICATE_SERIAL_FORMAT, now, String(rows[0].last_number), serialContext);
    } while (await Certificate.count({ where: { serial_number: serial }, transaction }));
    const snapshot: CertificateSnapshot = { version: 1, participantName: participant.name, accountName: participant.accountName, accountId: participant.accountId,
      courseName: alias?.alias_name ?? detail.training.courseName, classCode: detail.training.classCode, year: detail.training.year,
      requestFormNumber: detail.requestFormNumber, sessionDates: detail.sessionDates, templateName: template.template_name,
      signee: template.signature, signeeRole: template.signee_role ?? "Director", signatureImage: template.signature_image ?? null, serialNumber: serial, issuedOn: jakartaDate(now) };
    created.push(await Certificate.create({ id: randomUUID(), template_id: template.id, training_id: trainingId, participant_id: participant.id,
      alias_name: alias?.alias_name ?? null, is_alias: Boolean(alias), serial_number: serial, publish_date: jakartaDate(now), snapshot }, { transaction }));
  }
  return { created, skipped: detail.participants.filter(p => !p.eligible).map(p => ({ id: p.id, name: p.name, reasons: p.reasons })), alreadyIssued: detail.participants.filter(p => p.certificateId).length };
}

export async function verifyCertificateBySerial(serial: string) {
  const certificate = await Certificate.findOne({ where: { serial_number: serial } });
  if (!certificate || !certificate.publish_date) return null;
  const snapshot = certificate.snapshot as CertificateSnapshot | null;
  if (!snapshot) return null;
  return {
    serialNumber: certificate.serial_number,
    participantName: snapshot.participantName,
    companyName: snapshot.accountName ?? "Public Participant",
    courseName: snapshot.courseName,
    courseDate: snapshot.issuedOn,
    trainingLocation: "Jakarta",
  };
}

const LOGO_PATH = join(__dirname, "../../assets/ExecuTrain_logo.png");
const LOGO_BUFFER = existsSync(LOGO_PATH) ? readFileSync(LOGO_PATH) : null;
const SEAL_PATH = join(__dirname, "../../assets/gold-seal.png");
const SEAL_BUFFER = existsSync(SEAL_PATH) ? readFileSync(SEAL_PATH) : null;

export async function certificatePdf(snapshot: CertificateSnapshot): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: 0, info: { Title: `Certificate ${snapshot.serialNumber}`, Author: snapshot.templateName } });
    const chunks: Buffer[] = [];
    doc.on("data", chunk => chunks.push(chunk)); doc.on("end", () => resolve(Buffer.concat(chunks))); doc.on("error", reject);

    const pageW = doc.page.width;   // 841.89
    const pageH = doc.page.height;  // 595.28
    const marginX = pageW * 0.068;  // ~57.25
    const marginY = pageH * 0.07;   // ~41.67
    const centerW = pageW - pageW * 0.16;

    // Warm ivory background
    doc.rect(0, 0, pageW, pageH).fill("#FDFBF7");

    // Double maroon border matching 3.2% and 4.2% insets
    const outerX = pageW * 0.032;
    const outerY = pageH * 0.032;
    const innerX = pageW * 0.042;
    const innerY = pageH * 0.042;
    doc.lineWidth(1.5).strokeColor("#7D2923").rect(outerX, outerY, pageW - outerX * 2, pageH - outerY * 2).stroke();
    doc.lineWidth(0.9).strokeColor("#7D2923").rect(innerX, innerY, pageW - innerX * 2, pageH - innerY * 2).stroke();

    // Top-left real scannable QR code -> portal certificate verification page (left 6.8%, top 7%, width 10.5%)
    const verificationBaseUrl = (
      process.env.CERTIFICATE_VERIFICATION_URL ??
      process.env.FRONTEND_BASE_URL ??
      "http://localhost:3000"
    ).replace(/\/+$/, "");
    const qrTargetUrl = `${verificationBaseUrl}/preview-certificate-verification?serial=${encodeURIComponent(snapshot.serialNumber)}`;
    const qr = QRCode.create(qrTargetUrl, { errorCorrectionLevel: "M" });
    const qrModules = qr.modules.size;
    const qrBox = pageW * 0.105;
    const qrInner = qrBox - 6;
    const cell = qrInner / qrModules;
    const qrX = marginX;
    const qrY = marginY;
    doc.rect(qrX, qrY, qrBox, qrBox).fillAndStroke("#FFFFFF", "#E5E5E5");
    for (let r = 0; r < qrModules; r++) {
      for (let c = 0; c < qrModules; c++) {
        if (qr.modules.get(r, c)) {
          doc.rect(qrX + 3 + c * cell, qrY + 3 + r * cell, cell, cell).fill("#111111");
        }
      }
    }

    // Header: ExecuTrain (top 8.5%, scaled to match 600px preview ratio)
    doc.fillColor("#2B2B2B").font("Helvetica").fontSize(25).text("ExecuTrain", pageW * 0.08, pageH * 0.085, { width: centerW, align: "center" });

    // Center Body text (larger font sizes, vertically centered between header and footer)
    doc.fillColor("#333333").font("Times-Italic").fontSize(18).text("certifies that", pageW * 0.08, pageH * 0.255, { width: centerW, align: "center" });
    doc.fillColor("#111111").font("Times-Italic").fontSize(34).text(snapshot.participantName, pageW * 0.08, pageH * 0.315, { width: centerW, align: "center", height: 48, ellipsis: true });
    doc.fillColor("#333333").font("Times-Italic").fontSize(18).text("has successfully completed the requirements", pageW * 0.08, pageH * 0.425, { width: centerW, align: "center" });
    doc.fillColor("#333333").font("Times-Italic").fontSize(18).text("of the training course", pageW * 0.08, pageH * 0.465, { width: centerW, align: "center" });
    doc.fillColor("#111111").font("Times-Roman").fontSize(20).text(snapshot.courseName, pageW * 0.08, pageH * 0.53, { width: centerW, align: "center", height: 42, ellipsis: true });

    const issuedDateObj = new Date(snapshot.issuedOn);
    const formattedDate = Number.isNaN(issuedDateObj.getTime())
      ? snapshot.issuedOn
      : issuedDateObj.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "Asia/Jakarta" });
    doc.fillColor("#333333").font("Times-Roman").fontSize(15).text(`Jakarta, ${formattedDate}`, pageW * 0.08, pageH * 0.605, { width: centerW, align: "center" });

    // Gold Seal: top 28%, right 6.8%, width 17% (exact PNG rendered from GoldSealSvg)
    const sealDiameter = pageW * 0.17;
    const sealX = pageW - marginX - sealDiameter;
    const sealY = pageH * 0.28;
    if (SEAL_BUFFER) {
      doc.image(SEAL_BUFFER, sealX, sealY, { width: sealDiameter, height: sealDiameter });
    }

    // Bottom Bar (bottom 7%, left 6.8%, right 6.8%)
    const bottomBaseline = pageH - marginY;
    const logoWidth = pageW * 0.30;
    if (LOGO_BUFFER) {
      doc.image(LOGO_BUFFER, marginX, bottomBaseline - 62, { fit: [logoWidth, 62], valign: "bottom" });
    } else {
      doc.fillColor("#8B2E24").font("Helvetica").fontSize(22).text("ExecuTrain", marginX, bottomBaseline - 40);
      doc.fillColor("#555555").font("Helvetica-Oblique").fontSize(9).text("performance is the bottom line", marginX, bottomBaseline - 14);
    }

    // Bottom-right Serial Number & Signature Column (scaled to match 600px preview ratio)
    const serialWidth = 155;
    const serialX = pageW - marginX - serialWidth;
    const sigWidth = 185;
    const sigLeft = serialX - 18 - sigWidth;
    const sigLineY = bottomBaseline - 18;

    if (snapshot.signatureImage && snapshot.signatureImage.startsWith("data:image/png;base64,")) {
      try {
        const sigBuf = Buffer.from(snapshot.signatureImage.slice("data:image/png;base64,".length), "base64");
        doc.image(sigBuf, sigLeft + 7, sigLineY - 68, { fit: [170, 48], align: "center", valign: "bottom" });
      } catch {
        // Ignore invalid signature PNG
      }
    }
    doc.fillColor("#222222").font("Times-Italic").fontSize(14).text(snapshot.signee, sigLeft, sigLineY - 19, { width: sigWidth, align: "center" });
    doc.lineWidth(0.9).strokeColor("#333333").moveTo(sigLeft, sigLineY).lineTo(sigLeft + sigWidth, sigLineY).stroke();
    doc.fillColor("#222222").font("Times-Italic").fontSize(12).text(snapshot.signeeRole?.trim() || "Director", sigLeft, sigLineY + 5, { width: sigWidth, align: "center" });
    doc.fillColor("#333333").font("Helvetica").fontSize(12).text(snapshot.serialNumber, serialX, sigLineY + 5, { width: serialWidth, align: "right" });

    doc.end();
  });
}
