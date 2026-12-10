import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { Op, QueryTypes, type Transaction } from "sequelize";
import { sequelize } from "../../database/sequelize";
import { Account, Attendance, Certificate, CertificateCourseAlias, CertificateTemplate, Course, CourseCategory, Evaluation, Participant, RequestFormCourse, StudentMasterProfile, Training, TrainingAssessment, TrainingAssessmentSubmission } from "../../database/models";
import { requiresPrePostTest } from "../trainings/assessment-requirement";
import { AppError } from "../../errors/app-error";
import { participantEligibility } from "../trainings/training-completion.policy";
import { refreshRequestFormCompletion } from "../trainings/training-completion.service";

export const CERTIFICATE_CRITERIA = "All Request Form Training batches completed; at least 75% session attendance; Student Evaluation submitted";
export const DEFAULT_CERTIFICATE_SERIAL_FORMAT = "{CLASS}-{MMYY}-{PRODUCT}-{seq6}";
export const jakartaDate = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
function certificateVerificationBaseUrl() {
  return (
    process.env.CERTIFICATE_VERIFICATION_URL?.trim() ||
    process.env.INTERNAL_FRONTEND_URL?.trim() ||
    process.env.FRONTEND_BASE_URL?.trim() ||
    "https://mis.executrain.co.id"
  ).replace(/\/+$/, "");
}
function formatTrainingDateRange(values: string[]) {
  const dates = [...new Set(values)].map(value => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return null;
    const [, year, month, day] = match;
    return { value, year: Number(year), month: Number(month), day: Number(day), time: Date.UTC(Number(year), Number(month) - 1, Number(day)) };
  }).filter((date): date is NonNullable<typeof date> => Boolean(date)).sort((a, b) => a.time - b.time);
  if (!dates.length) return "Training dates unavailable";
  const ranges: Array<{ start: typeof dates[number]; end: typeof dates[number] }> = [];
  for (const date of dates) {
    const last = ranges[ranges.length - 1];
    if (last && date.time - last.end.time === 86_400_000 && date.month === last.end.month && date.year === last.end.year) last.end = date;
    else ranges.push({ start: date, end: date });
  }
  const monthGroups: Array<{ year: number; month: number; ranges: typeof ranges }> = [];
  for (const range of ranges) {
    const last = monthGroups[monthGroups.length - 1];
    if (last?.year === range.start.year && last.month === range.start.month) last.ranges.push(range);
    else monthGroups.push({ year: range.start.year, month: range.start.month, ranges: [range] });
  }
  const years = new Set(dates.map(date => date.year));
  const monthName = (year: number, month: number, abbreviated: boolean) => new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-US", { month: abbreviated ? "short" : "long", timeZone: "UTC" });
  const render = (abbreviated: boolean) => {
    const renderedGroups = monthGroups.map(group => {
      const tokens = group.ranges.map(({ start, end }) => ({
        text: start.value === end.value ? String(start.day) : `${start.day} - ${end.day}`,
        isRange: start.value !== end.value,
      }));
      const separator = tokens.length === 2 && (tokens.every(token => !token.isRange) || (tokens[0].isRange && !tokens[1].isRange)) ? " & " : ", ";
      const yearLabel = years.size > 1 ? `, ${group.year}` : "";
      return { text: `${monthName(group.year, group.month, abbreviated)} ${tokens.map(token => token.text).join(separator)}${yearLabel}`, tokens };
    });
    const separator = renderedGroups.length === 2
      && renderedGroups.every(group => group.tokens.length === 1)
      && (renderedGroups.every(group => !group.tokens[0].isRange) || (renderedGroups[0].tokens[0].isRange && !renderedGroups[1].tokens[0].isRange))
      ? " & "
      : ", ";
    const dateLabel = renderedGroups.map(group => group.text).join(separator);
    return years.size === 1 ? `${dateLabel}, ${dates[0].year}` : dateLabel;
  };
  const fullMonthLabel = render(false);
  return fullMonthLabel.length > 34 ? render(true) : fullMonthLabel;
}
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
  const evaluations = ids.length ? await Evaluation.findAll({ where: { training_id: trainingId, participant_id: { [Op.in]: ids } }, attributes: ["participant_id"], transaction, lock: transaction.LOCK.UPDATE }) : [];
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
  const sessionDates = [...new Set(sessions.map(s => jakartaDate(new Date(s.starts_at))))].sort();
  return {
    training: { id: training.id, classCode: training.class_code, year: training.class_code_year, name: training.name, courseId: training.course_id, courseName: course?.name ?? training.name, status: training.status, trainingType: training.training_type, classFormat: training.class_format, classPrefix, productType },
    requestFormNumber: group.form.request_form_number, ready: group.ready,
    batches: group.trainings.map(t => ({ id: t.id, classCode: t.class_code, year: t.class_code_year, status: t.status })),
    sessionDates,
    trainingDateLabel: formatTrainingDateRange(sessionDates),
    participants: participants.map(p => {
      const profile = profiles.find(s => s.keycloak_subject === p.student_subject);
      const cert = certificates.find(c => c.participant_id === p.id);
      return { id: p.id, name: p.full_name, accountId: profile?.account_id ?? null, accountName: accounts.find(a => a.id === profile?.account_id)?.name ?? null, deliveryMode: p.delivery_mode,
        certificateId: cert?.id ?? null, serialNumber: cert?.serial_number ?? null,
        ...participantEligibility(group.ready, sessions.map(s => s.id), attendance.filter(a => a.participant_id === p.id), assessments, submissions.filter(s => s.participant_id === p.id).map(s => s.assessment_id), testsRequired, evaluations.some(e => e.participant_id === p.id)) };
    }),
  };
}

export type CertificateSnapshot = {
  version: 1; participantName: string; accountName: string | null; accountId: string | null;
  courseName: string; printedCourseName?: string; classCode: string; year: number; requestFormNumber: string; designKey?: "EXECUTRAIN" | "MICROSOFT";
  sessionDates: string[]; trainingDateLabel?: string; trainingLocation?: string; templateName: string; signee: string; signeeRole?: string | null; signatureImage?: string | null; serialNumber: string; issuedOn: string;
};

function certificateTrainingDateLabel(snapshot: Pick<CertificateSnapshot, "trainingDateLabel" | "sessionDates" | "issuedOn">) {
  if (snapshot.sessionDates?.length) return formatTrainingDateRange(snapshot.sessionDates);
  if (snapshot.trainingDateLabel) return snapshot.trainingDateLabel;
  const issuedOn = new Date(snapshot.issuedOn);
  return Number.isNaN(issuedOn.getTime())
    ? snapshot.issuedOn
    : issuedOn.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "Asia/Jakarta" });
}

function certificateTrainingLocation(snapshot: Pick<CertificateSnapshot, "trainingLocation">) {
  return snapshot.trainingLocation === undefined ? "Jakarta" : snapshot.trainingLocation.trim();
}

export async function issueCertificates(trainingId: string, trainingLocationInput: string | undefined, transaction: Transaction, now = new Date()) {
  // Recheck on POST under the RF lock, never trust eligibility sent by a browser.
  const detail = await certificateTrainingDetail(trainingId, transaction, now);
  if (!detail.ready) throw new AppError(409, "All Training batches from this Request Form must be completed before generating certificates");
  if (detail.training.classFormat === "HYBRID" && detail.participants.some(p => !p.deliveryMode)) throw new AppError(409, "Set every Hybrid participant to Online or Offline in Manage Participant before generating certificates");
  const trainingLocation = trainingLocationInput === undefined
    ? (detail.training.trainingType === "INHOUSE" ? "" : "Jakarta")
    : trainingLocationInput.trim();
  if (detail.training.trainingType === "INHOUSE" && !trainingLocation) throw new AppError(400, "Training location is required for In-House training");
  const designKey = detail.training.productType === "C" ? "MICROSOFT" : "EXECUTRAIN";
  const template = await CertificateTemplate.findOne({ where: { design_key: designKey }, order: [["created_at", "ASC"], ["id", "ASC"]], transaction, lock: transaction.LOCK.UPDATE });
  if (!template || !template.signature) throw new AppError(409, "Configure a certificate template and signee first");
  const templateName = designKey === "MICROSOFT" ? "Microsoft Certificate of Achievement" : "ExecuTrain";
  const serialFormat = template.series_format?.trim() || DEFAULT_CERTIFICATE_SERIAL_FORMAT;
  formatCertificateSerial(serialFormat, now, "1", { classPrefix: detail.training.classPrefix, productType: detail.training.productType });
  const alias = await CertificateCourseAlias.findOne({ where: { training_id: trainingId }, transaction });
  const eligible = detail.participants.filter(p => p.eligible && !p.certificateId);
  if (!eligible.length && !detail.participants.some(p => p.certificateId)) throw new AppError(409, "No participant meets the attendance and student evaluation requirements");
  const serialContexts = eligible.map(participant => {
    const participantPrefix: "50" | "30" = detail.training.classFormat === "HYBRID"
      ? (participant.deliveryMode === "ONLINE" ? "30" : "50")
      : detail.training.classPrefix;
    return { participant, serialContext: { classPrefix: participantPrefix, productType: detail.training.productType } };
  });

  // Reserve sequence numbers in one database round trip, then check collisions
  // as a batch so classes of 30 do not perform a serial query per participant.
  const serials: Array<string | undefined> = Array.from({ length: eligible.length }, () => undefined);
  while (serials.some(serial => !serial)) {
    const missingIndexes = serials.flatMap((serial, index) => serial ? [] : [index]);
    const reserveCount = missingIndexes.length;
    const rows = await sequelize.query<{ last_number: string }>(`INSERT INTO certificate_serial_sequence (id,last_number) VALUES (1,:reserveCount)
      ON CONFLICT (id) DO UPDATE SET last_number=certificate_serial_sequence.last_number+EXCLUDED.last_number RETURNING last_number`, {
      replacements: { reserveCount }, transaction, type: QueryTypes.SELECT,
    });
    const firstNumber = BigInt(rows[0].last_number) - BigInt(reserveCount) + 1n;
    const candidates = Array.from({ length: reserveCount }, (_, index) => formatCertificateSerial(serialFormat, now, String(firstNumber + BigInt(index)), serialContexts[missingIndexes[index]].serialContext));
    const collisions = new Set((await Certificate.findAll({ where: { serial_number: { [Op.in]: candidates } }, attributes: ["serial_number"], transaction })).map(c => c.serial_number));
    candidates.forEach((serial, index) => { if (!collisions.has(serial)) serials[missingIndexes[index]] = serial; });
  }

  const created = await Certificate.bulkCreate(serialContexts.map(({ participant }, index) => {
    const serial = serials[index]!;
    const snapshot: CertificateSnapshot = { version: 1, participantName: participant.name, accountName: participant.accountName, accountId: participant.accountId,
      courseName: detail.training.courseName, printedCourseName: alias?.alias_name ?? detail.training.courseName, classCode: detail.training.classCode, year: detail.training.year,
      requestFormNumber: detail.requestFormNumber, sessionDates: detail.sessionDates, trainingDateLabel: detail.trainingDateLabel, trainingLocation, templateName,
      designKey, signee: template.signature!, signeeRole: template.signee_role ?? "Director", signatureImage: template.signature_image ?? null, serialNumber: serial, issuedOn: jakartaDate(now) };
    return { id: randomUUID(), template_id: template.id, training_id: trainingId, participant_id: participant.id,
      alias_name: alias?.alias_name ?? null, is_alias: Boolean(alias), serial_number: serial, publish_date: jakartaDate(now), snapshot };
  }), { transaction });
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
    courseDate: certificateTrainingDateLabel(snapshot),
    trainingLocation: certificateTrainingLocation(snapshot) || "-",
  };
}

function findCertificateAsset(fileName: string) {
  const candidates = [
    join(__dirname, "../../assets", fileName),
    join(__dirname, "../../../src/assets", fileName),
    join(process.cwd(), "src/assets", fileName),
    join(process.cwd(), "app/be/internal-api/src/assets", fileName),
  ];
  return candidates.find(existsSync) ?? null;
}
const LOGO_PATH = findCertificateAsset("ExecuTrain_logo.png");
const LOGO_BUFFER = LOGO_PATH ? readFileSync(LOGO_PATH) : null;
const SEAL_PATH = findCertificateAsset("gold-seal.png");
const SEAL_BUFFER = SEAL_PATH ? readFileSync(SEAL_PATH) : null;

async function microsoftCertificatePdf(snapshot: CertificateSnapshot): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: 0, info: { Title: `Certificate ${snapshot.serialNumber}`, Author: snapshot.templateName } });
    const chunks: Buffer[] = [];
    doc.on("data", chunk => chunks.push(chunk)); doc.on("end", () => resolve(Buffer.concat(chunks))); doc.on("error", reject);
    const w = doc.page.width, h = doc.page.height;
    const at = (x: number, y: number) => [w * x / 100, h * y / 100] as const;
    const polygon = (points: Array<[number, number]>, color: string) => {
      doc.moveTo(...at(points[0][0], points[0][1]));
      for (const point of points.slice(1)) doc.lineTo(...at(point[0], point[1]));
      doc.closePath().fill(color);
    };
    doc.rect(0, 0, w, h).fill("#FFFFFF");

    // Microsoft Achievement visual: teal geometric header and green separator.
    doc.rect(0, 0, w, h * 0.258).fill("#00A98F");
    polygon([[0, 0], [34, 0], [17, 25.8], [0, 25.8]], "#76C6BF");
    polygon([[0, 0], [100, 0], [100, 5], [0, 21]], "#168E86");
    polygon([[34, 0], [48, 0], [39, 13], [29, 4]], "#22B5A2");
    polygon([[57, 0], [70, 0], [63, 11], [53, 3]], "#16B7A5");
    polygon([[83, 0], [100, 0], [100, 16], [94, 21], [79, 8]], "#07977F");
    doc.rect(0, h * 0.254, w, h * 0.014).fill("#7FC34E");
    doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(12).text("MICROSOFT CERTIFICATE OF", w * 0.57, h * 0.08, { width: w * 0.35, align: "right", characterSpacing: 1.5 });
    doc.font("Helvetica").fontSize(49).text("Achievement", w * 0.17, h * 0.115, { width: w * 0.79, align: "right", characterSpacing: -1.5, lineBreak: false });

    doc.fillColor("#263948").font("Helvetica").fontSize(13).text("This certificate accredits that", w * 0.12, h * 0.315, { width: w * 0.76, align: "center" });
    doc.font("Helvetica").fontSize(30).text(snapshot.participantName, w * 0.10, h * 0.365, { width: w * 0.80, align: "center", height: 42, ellipsis: true, lineBreak: false });
    doc.font("Helvetica").fontSize(13).text("has successfully completed the following", w * 0.39, h * 0.495, { width: w * 0.40, align: "left" });
    doc.font("Helvetica-Bold").fontSize(13).text("Microsoft Official Course:", w * 0.39, h * 0.525, { width: w * 0.40, align: "left" });
    doc.font("Helvetica").fontSize(15).text(snapshot.printedCourseName ?? snapshot.courseName, w * 0.39, h * 0.562, { width: w * 0.40, height: 40, ellipsis: true, lineBreak: false });

    // Four-color partner mark, built as vector so no development watermark is present.
    const logoX = w * 0.065, logoY = h * 0.535, tile = 9;
    doc.rect(logoX, logoY, tile, tile).fill("#F25022"); doc.rect(logoX + tile + 2, logoY, tile, tile).fill("#7FBA00");
    doc.rect(logoX, logoY + tile + 2, tile, tile).fill("#00A4EF"); doc.rect(logoX + tile + 2, logoY + tile + 2, tile, tile).fill("#FFB900");
    doc.fillColor("#303030").font("Helvetica-Bold").fontSize(15).text("Microsoft Partner", logoX + 25, logoY + 2, { width: 150 });
    doc.fillColor("#777777").font("Helvetica").fontSize(7).text("Silver Learning", logoX + 25, logoY + 19, { width: 150 });

    // Blue achievement seal, recreated as vector and without the reference watermark.
    const cx = w * 0.885, cy = h * 0.505, radius = w * 0.087;
    const points: Array<[number, number]> = [];
    for (let i = 0; i < 72; i++) {
      const r = radius * (i % 2 === 0 ? 1 : 0.91), a = -Math.PI / 2 + i * Math.PI / 36;
      points.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
    doc.moveTo(points[0][0], points[0][1]); points.slice(1).forEach(([x, y]) => doc.lineTo(x, y));
    doc.closePath().fillAndStroke("#D7E6F8", "#24539A");
    doc.circle(cx, cy, radius * 0.78).lineWidth(2).strokeColor("#24539A").stroke();
    doc.circle(cx, cy, radius * 0.55).lineWidth(1).strokeColor("#24539A").stroke();
    const starPoints: Array<[number, number]> = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? radius * 0.34 : radius * 0.15, a = -Math.PI / 2 + i * Math.PI / 5;
      starPoints.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
    doc.moveTo(starPoints[0][0], starPoints[0][1]); starPoints.slice(1).forEach(([x, y]) => doc.lineTo(x, y));
    doc.closePath().fill("#24539A");
    doc.fontSize(5.8).text("MICROSOFT CERTIFICATE OF ACHIEVEMENT", cx - radius * 0.75, cy + radius * 0.58, { width: radius * 1.5, align: "center" });

    // Teal footer; dynamic date, signer, and system-generated serial remain editable data.
    doc.rect(0, h * 0.90, w, h * 0.10).fill("#14A99B");
    polygon([[0, 90], [24, 90], [13, 100], [0, 100]], "#72C9C0");
    polygon([[100, 90], [77, 90], [89, 100], [100, 100]], "#078E83");
    const issueDateLabel = certificateTrainingDateLabel(snapshot);
    const dateAndLocation = [certificateTrainingLocation(snapshot), issueDateLabel].filter(Boolean).join(", ");
    doc.fillColor("#153E43").font("Helvetica").fontSize(7).text(dateAndLocation, w * 0.07, h * 0.86, { width: w * 0.26 });
    const sigX = w * 0.65, sigY = h * 0.77, sigWidth = w * 0.20;
    if (snapshot.signatureImage?.startsWith("data:image/png;base64,")) {
      try { doc.image(Buffer.from(snapshot.signatureImage.slice("data:image/png;base64,".length), "base64"), sigX + 18, h * 0.715, { fit: [sigWidth - 36, 22], align: "center", valign: "bottom" }); } catch { /* Ignore invalid signature PNG. */ }
    }
    doc.strokeColor("#23444A").lineWidth(0.7).moveTo(sigX, h * 0.80).lineTo(sigX + sigWidth, h * 0.80).stroke();
    doc.fillColor("#153E43").font("Helvetica").fontSize(8).text(snapshot.signee, sigX, h * 0.765, { width: sigWidth, align: "center" });
    doc.fontSize(6.5).text(snapshot.signeeRole?.trim() || "Microsoft Certified Trainer", sigX, h * 0.81, { width: sigWidth, align: "center" });
    doc.font("Helvetica").fontSize(6.5).text(snapshot.serialNumber, w * 0.86, h * 0.81, { width: w * 0.12, align: "right" });

    const verificationBaseUrl = certificateVerificationBaseUrl();
    const qr = QRCode.create(`${verificationBaseUrl}/preview-certificate-verification?serial=${encodeURIComponent(snapshot.serialNumber)}`, { errorCorrectionLevel: "M" });
    const qrSize = qr.modules.size, box = w * 0.055, cell = box / qrSize, qx = w * 0.02, qy = h * 0.918;
    doc.rect(qx - 2, qy - 2, box + 4, box + 4).fill("#FFFFFF");
    for (let row = 0; row < qrSize; row++) for (let col = 0; col < qrSize; col++) if (qr.modules.get(row, col)) doc.rect(qx + col * cell, qy + row * cell, cell + 0.1, cell + 0.1).fill("#111111");
    doc.end();
  });
}

export async function certificatePdf(snapshot: CertificateSnapshot): Promise<Buffer> {
  if (snapshot.designKey === "MICROSOFT") return microsoftCertificatePdf(snapshot);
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
    const verificationBaseUrl = certificateVerificationBaseUrl();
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
    doc.fillColor("#111111").font("Times-Roman").fontSize(20).text(snapshot.printedCourseName ?? snapshot.courseName, pageW * 0.08, pageH * 0.53, { width: centerW, align: "center", height: 42, ellipsis: true });

    const formattedDate = certificateTrainingDateLabel(snapshot);
    const dateAndLocation = [certificateTrainingLocation(snapshot), formattedDate].filter(Boolean).join(", ");
    doc.fillColor("#333333").font("Times-Roman").fontSize(15).text(dateAndLocation, pageW * 0.08, pageH * 0.605, { width: centerW, align: "center" });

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

    let signatureDrawn = false;
    if (snapshot.signatureImage && snapshot.signatureImage.startsWith("data:image/png;base64,")) {
      try {
        const sigBuf = Buffer.from(snapshot.signatureImage.slice("data:image/png;base64,".length), "base64");
        doc.image(sigBuf, sigLeft + 7, sigLineY - 68, { fit: [170, 48], align: "center", valign: "bottom" });
        signatureDrawn = true;
      } catch {
        // Ignore invalid signature PNG
      }
    }
    if (!signatureDrawn) {
      const x = sigLeft + 37, y = sigLineY - 64;
      doc.save().strokeColor("#242424").lineWidth(1.05).lineCap("round").lineJoin("round");
      doc.moveTo(x, y + 26).bezierCurveTo(x + 6, y + 5, x + 7, y + 44, x + 13, y + 25)
        .bezierCurveTo(x + 18, y + 7, x + 17, y + 34, x + 24, y + 23)
        .bezierCurveTo(x + 30, y + 12, x + 28, y + 29, x + 36, y + 20)
        .bezierCurveTo(x + 42, y + 11, x + 45, y + 27, x + 53, y + 17)
        .bezierCurveTo(x + 61, y + 7, x + 62, y + 30, x + 72, y + 16).stroke();
      doc.moveTo(x + 48, y + 29).bezierCurveTo(x + 59, y + 23, x + 74, y + 23, x + 88, y + 21).stroke();
      doc.restore();
    }
    doc.fillColor("#222222").font("Times-Italic").fontSize(14).text(snapshot.signee, sigLeft, sigLineY - 19, { width: sigWidth, align: "center" });
    doc.lineWidth(0.9).strokeColor("#333333").moveTo(sigLeft, sigLineY).lineTo(sigLeft + sigWidth, sigLineY).stroke();
    doc.fillColor("#222222").font("Times-Italic").fontSize(12).text(snapshot.signeeRole?.trim() || "Director", sigLeft, sigLineY + 5, { width: sigWidth, align: "center" });
    doc.fillColor("#333333").font("Helvetica").fontSize(12).text(snapshot.serialNumber, serialX, sigLineY + 5, { width: serialWidth, align: "right" });

    doc.end();
  });
}

function certificateFontPath(fileName: string) {
  const candidates = [
    join(__dirname, "../../assets/fonts", fileName),
    join(process.cwd(), "app/be/internal-api/src/assets/fonts", fileName),
    join("/usr/share/fonts/truetype/msttcorefonts", fileName.toLowerCase()),
    join("/usr/share/fonts/truetype/microsoft", fileName.toLowerCase()),
    join("C:/Windows/Fonts", fileName),
  ];
  return candidates.find(existsSync);
}

export async function certificateHardcopyPdf(snapshot: CertificateSnapshot): Promise<Buffer> {
  const isMicrosoft = snapshot.designKey === "MICROSOFT";
  const width = isMicrosoft ? 784.92 : 720;
  const height = isMicrosoft ? 609.48 : 540;
  const nameFont = certificateFontPath(isMicrosoft ? "arial.ttf" : "MTCORSVA.TTF");
  const courseFont = certificateFontPath(isMicrosoft ? "arial.ttf" : "timesbd.ttf");
  const detailFont = certificateFontPath(isMicrosoft ? "arial.ttf" : "BKANT.TTF");
  const codeFont = certificateFontPath("GOTHIC.TTF");
  const qr = QRCode.create(`${certificateVerificationBaseUrl()}/preview-certificate-verification?serial=${encodeURIComponent(snapshot.serialNumber)}`, { errorCorrectionLevel: "M" });

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: [width, height], margin: 0, info: { Title: `Print Certificate ${snapshot.serialNumber}`, Author: snapshot.templateName } });
    const chunks: Buffer[] = [];
    doc.on("data", chunk => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    if (nameFont) doc.registerFont("CertificateName", nameFont);
    if (courseFont) doc.registerFont("CertificateCourse", courseFont);
    if (detailFont) doc.registerFont("CertificateDetails", detailFont);
    if (codeFont) doc.registerFont("CertificateCode", codeFont);

    // This PDF is a transparent overlay for the pre-printed certificate stock.
    // Keep only variable fields and the verification QR; the paper supplies artwork/signature.
    const centerX = width / 2;
    if (isMicrosoft) {
      doc.fillColor("#000000").font(nameFont ? "CertificateName" : "Helvetica").fontSize(29)
        .text(snapshot.participantName, width * 0.12, height * 0.385, { width: width * 0.76, align: "center", lineBreak: false, ellipsis: true });
      doc.font(courseFont ? "CertificateCourse" : "Helvetica").fontSize(12)
        .text(snapshot.printedCourseName ?? snapshot.courseName, width * 0.15, height * 0.565, { width: width * 0.70, align: "center", lineBreak: false, ellipsis: true });
      doc.font(detailFont ? "CertificateDetails" : "Helvetica").fontSize(10)
        .text(`${certificateTrainingLocation(snapshot)}, ${certificateTrainingDateLabel(snapshot)}`, width * 0.15, height * 0.625, { width: width * 0.70, align: "center", lineBreak: false, ellipsis: true });
      const box = 40, x = width * 0.89, y = height * 0.90;
      const cell = box / qr.modules.size;
      for (let row = 0; row < qr.modules.size; row++) for (let col = 0; col < qr.modules.size; col++) if (qr.modules.get(row, col)) doc.rect(x + col * cell, y + row * cell, cell + 0.1, cell + 0.1).fill("#000000");
      doc.fillColor("#000000").font(codeFont ? "CertificateCode" : "Helvetica").fontSize(10)
        .text(snapshot.serialNumber, width * 0.67, height * 0.965, { width: width * 0.20, align: "right", lineBreak: false });
    } else {
      doc.fillColor("#000000").font(nameFont ? "CertificateName" : "Times-Italic").fontSize(40)
        .text(snapshot.participantName, width * 0.12, height * 0.55, { width: width * 0.76, align: "center", lineBreak: false, ellipsis: true });
      doc.font(courseFont ? "CertificateCourse" : "Times-Bold").fontSize(12)
        .text(snapshot.printedCourseName ?? snapshot.courseName, width * 0.15, height * 0.705, { width: width * 0.70, align: "center", lineBreak: false, ellipsis: true });
      doc.font(detailFont ? "CertificateDetails" : "Times-Roman").fontSize(10)
        .text(`${certificateTrainingLocation(snapshot)}, ${certificateTrainingDateLabel(snapshot)}`, width * 0.15, height * 0.755, { width: width * 0.70, align: "center", lineBreak: false, ellipsis: true });
      const box = 54, x = width * 0.13, y = height * 0.12;
      const cell = box / qr.modules.size;
      for (let row = 0; row < qr.modules.size; row++) for (let col = 0; col < qr.modules.size; col++) if (qr.modules.get(row, col)) doc.rect(x + col * cell, y + row * cell, cell + 0.1, cell + 0.1).fill("#000000");
      doc.fillColor("#000000").font(codeFont ? "CertificateCode" : "Helvetica").fontSize(10)
        .text(snapshot.serialNumber, width * 0.77, height * 0.965, { width: width * 0.18, align: "right", lineBreak: false });
    }
    doc.end();
  });
}

export async function certificatePdfForRecord(certificate: Certificate): Promise<Buffer> {
  const snapshot = certificate.snapshot as CertificateSnapshot;
  if (snapshot.signatureImage) return certificatePdf(snapshot);
  const template = certificate.template_id
    ? await CertificateTemplate.findByPk(certificate.template_id, { attributes: ["signature_image"] })
    : null;
  return certificatePdf({ ...snapshot, signatureImage: template?.signature_image ?? null });
}
