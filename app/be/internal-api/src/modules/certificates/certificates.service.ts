import { randomUUID } from "node:crypto";
import PDFDocument from "pdfkit";
import { Op, QueryTypes, type Transaction } from "sequelize";
import { sequelize } from "../../database/sequelize";
import { Account, Attendance, Certificate, CertificateCourseAlias, CertificateTemplate, Course, Participant, StudentMasterProfile, Training, TrainingAssessment, TrainingAssessmentSubmission } from "../../database/models";
import { requiresPrePostTest } from "../trainings/assessment-requirement";
import { AppError } from "../../errors/app-error";
import { participantEligibility } from "../trainings/training-completion.policy";
import { refreshRequestFormCompletion } from "../trainings/training-completion.service";

export const CERTIFICATE_CRITERIA = "All RF Training batches completed; at least 50% session attendance; RF-required pre-test and post-test submitted";
export const jakartaDate = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
export function formatCertificateSerial(format: string, date: Date, sequence: string) {
  if (!/\{seq[1-9]\}/.test(format) || /\{(?!YYYY\}|MM\}|seq[1-9]\})/.test(format)) throw new AppError(400, "Serial format must include {seq4} or another width from 1 to 9; optional {YYYY} and {MM} are supported");
  const [year, month] = jakartaDate(date).split("-");
  return format.replaceAll("{YYYY}", year).replaceAll("{MM}", month).replace(/\{seq([1-9])\}/g, (_, width) => sequence.padStart(Number(width), "0"));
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
  return {
    training: { id: training.id, classCode: training.class_code, year: training.class_code_year, name: training.name, courseId: training.course_id, courseName: course?.name ?? training.name, status: training.status },
    requestFormNumber: group.form.request_form_number, ready: group.ready,
    batches: group.trainings.map(t => ({ id: t.id, classCode: t.class_code, year: t.class_code_year, status: t.status })),
    sessionDates: [...new Set(sessions.map(s => jakartaDate(new Date(s.starts_at))))].sort(),
    participants: participants.map(p => {
      const profile = profiles.find(s => s.keycloak_subject === p.student_subject);
      const cert = certificates.find(c => c.participant_id === p.id);
      return { id: p.id, name: p.full_name, accountId: profile?.account_id ?? null, accountName: accounts.find(a => a.id === profile?.account_id)?.name ?? null,
        certificateId: cert?.id ?? null, serialNumber: cert?.serial_number ?? null,
        ...participantEligibility(group.ready, sessions.map(s => s.id), attendance.filter(a => a.participant_id === p.id), assessments, submissions.filter(s => s.participant_id === p.id).map(s => s.assessment_id), testsRequired) };
    }),
  };
}

export type CertificateSnapshot = {
  version: 1; participantName: string; accountName: string | null; accountId: string | null;
  courseName: string; classCode: string; year: number; requestFormNumber: string;
  sessionDates: string[]; templateName: string; signee: string; serialNumber: string; issuedOn: string;
};

export async function issueCertificates(trainingId: string, templateId: string, transaction: Transaction, now = new Date()) {
  // Recheck on POST under the RF lock, never trust eligibility sent by a browser.
  const detail = await certificateTrainingDetail(trainingId, transaction, now);
  if (!detail.ready) throw new AppError(409, "All Training batches from this Request Form must be completed before generating certificates");
  const template = await CertificateTemplate.findByPk(templateId, { transaction, lock: transaction.LOCK.UPDATE });
  if (!template || !template.signature || !template.series_format) throw new AppError(409, "Configure a certificate template, signee and serial format first");
  formatCertificateSerial(template.series_format, now, "1");
  const alias = await CertificateCourseAlias.findOne({ where: { course_id: detail.training.courseId }, transaction });
  const eligible = detail.participants.filter(p => p.eligible && !p.certificateId);
  if (!eligible.length && !detail.participants.some(p => p.certificateId)) throw new AppError(409, "No participant meets the attendance and pre-test/post-test requirements");
  const created: Certificate[] = [];
  for (const participant of eligible) {
    let serial: string;
    // Global, transaction-safe sequence. Skip historical serials when importing
    // an existing database or changing a template's format.
    do {
      const rows = await sequelize.query<{ last_number: string }>(`INSERT INTO certificate_serial_sequence (id,last_number) VALUES (1,1)
        ON CONFLICT (id) DO UPDATE SET last_number=certificate_serial_sequence.last_number+1 RETURNING last_number`, { transaction, type: QueryTypes.SELECT });
      serial = formatCertificateSerial(template.series_format, now, String(rows[0].last_number));
    } while (await Certificate.count({ where: { serial_number: serial }, transaction }));
    const snapshot: CertificateSnapshot = { version: 1, participantName: participant.name, accountName: participant.accountName, accountId: participant.accountId,
      courseName: alias?.alias_name ?? detail.training.courseName, classCode: detail.training.classCode, year: detail.training.year,
      requestFormNumber: detail.requestFormNumber, sessionDates: detail.sessionDates, templateName: template.template_name,
      signee: template.signature, serialNumber: serial, issuedOn: jakartaDate(now) };
    created.push(await Certificate.create({ id: randomUUID(), template_id: template.id, training_id: trainingId, participant_id: participant.id,
      alias_name: alias?.alias_name ?? null, is_alias: Boolean(alias), serial_number: serial, publish_date: jakartaDate(now), snapshot }, { transaction }));
  }
  return { created, skipped: detail.participants.filter(p => !p.eligible).map(p => ({ id: p.id, name: p.name, reasons: p.reasons })), alreadyIssued: detail.participants.filter(p => p.certificateId).length };
}

export async function certificatePdf(snapshot: CertificateSnapshot): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: 50, info: { Title: `Certificate ${snapshot.serialNumber}`, Author: snapshot.templateName } });
    const chunks: Buffer[] = [];
    doc.on("data", chunk => chunks.push(chunk)); doc.on("end", () => resolve(Buffer.concat(chunks))); doc.on("error", reject);
    const width = doc.page.width - 100;
    doc.lineWidth(2).strokeColor("#de1641").rect(24, 24, doc.page.width - 48, doc.page.height - 48).stroke();
    doc.fillColor("#555555").fontSize(14).text(snapshot.templateName, 50, 65, { width, align: "center" });
    doc.fillColor("#333333").fontSize(28).text("CERTIFICATE OF COMPLETION", 50, 115, { width, align: "center" });
    doc.fontSize(12).text("Awarded to", 50, 175, { width, align: "center" });
    doc.fillColor("#de1641").fontSize(26).text(snapshot.participantName, 50, 200, { width, align: "center", height: 60, ellipsis: true });
    doc.fillColor("#333333").fontSize(16).text(snapshot.courseName, 50, 275, { width, align: "center", height: 60, ellipsis: true });
    doc.fontSize(11).text(snapshot.sessionDates.join(" / "), 50, 345, { width, align: "center", height: 60, ellipsis: true });
    doc.fontSize(10).text(`${snapshot.classCode} / ${snapshot.year}  |  ${snapshot.requestFormNumber}`, 50, 410, { width, align: "center" });
    doc.text(`Serial: ${snapshot.serialNumber}\nIssued: ${snapshot.issuedOn}`, 50, 465, { width: width / 2 });
    doc.text(snapshot.signee, 50 + width / 2, 465, { width: width / 2, align: "right" });
    doc.end();
  });
}
