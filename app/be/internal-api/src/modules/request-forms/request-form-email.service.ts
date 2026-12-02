import nodemailer from "nodemailer";
import { QueryTypes } from "sequelize";
import { mailboxMode, replyAllMicrosoftMail, sendMicrosoftMail, type MailAttachment } from "../quotations/sales-mailbox.service";
import { env } from "../../config/env";
import { sequelize } from "../../database/sequelize";
import { NotificationTemplate } from "../../database/models";
import {
  REQUEST_FORM_SUBMITTED_TRIGGER,
  REQUEST_FORM_UPDATED_TRIGGER,
  renderSubject,
  renderText,
  resolveRecipientEmails,
} from "../notifications/notification-template.service";

export type RequestFormEmailPayload = {
  requestFormId: string;
  senderUserId?: string;
  formType: "REQUEST" | "REGISTRATION";
  requestFormNumber: string;
  accountName: string;
  trainingTitle: string;
  deliveryType?: string | null;
  trainingDates?: string[];
  location?: string | null;
  studentCount?: number;
  submittedAt: Date;
  submittedBy?: {
    name?: string | null;
    email?: string | null;
  };
  attachments?: MailAttachment[];
  revisionChanges?: string;
};

function formatTrainingDates(dates: string[] = []): string {
  const uniqueDates = [...new Set(dates.map((value) => String(value).slice(0, 10)).filter((value) => /^\d{4}-\d{2}-\d{2}$/.test(value)))].sort();
  const parsed = uniqueDates.map((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isNaN(date.getTime()) ? null : date;
  }).filter((date): date is Date => date !== null);
  if (!parsed.length) return "-";

  const groups = new Map<string, Date[]>();
  for (const date of parsed) {
    const key = `${date.getUTCFullYear()}-${date.getUTCMonth()}`;
    const group = groups.get(key) ?? [];
    group.push(date);
    groups.set(key, group);
  }

  const dayFormatter = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric" });
  const monthYearFormatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  });

  return [...groups.values()].map((group) => {
    const segments: string[] = [];
    let rangeStart = group[0];
    let rangeEnd = group[0];

    const flushRange = () => {
      const startDay = dayFormatter.format(rangeStart);
      const endDay = dayFormatter.format(rangeEnd);
      segments.push(rangeStart.getTime() === rangeEnd.getTime() ? startDay : `${startDay}${String.fromCharCode(0x2013)}${endDay}`);
    };

    for (const date of group.slice(1)) {
      const expectedNextDay = new Date(rangeEnd);
      expectedNextDay.setUTCDate(expectedNextDay.getUTCDate() + 1);
      if (date.getTime() === expectedNextDay.getTime()) {
        rangeEnd = date;
        continue;
      }
      flushRange();
      rangeStart = date;
      rangeEnd = date;
    }
    flushRange();

    return `${segments.join(", ")} ${monthYearFormatter.format(group[0])}`;
  }).join(", ");
}

function buildSubmissionSubject(payload: RequestFormEmailPayload): string {
  const deliveryType = String(payload.deliveryType ?? "").toUpperCase();
  const accountAndDate = `for ${payload.accountName || "-"} ${formatTrainingDates(payload.trainingDates)}`;
  if (deliveryType.includes("ONLINE")) return `Online Training ${accountAndDate}`.replace(/\s+/g, " ").trim().slice(0, 150);
  if (deliveryType === "HYBRID") return `Hybrid Training ${accountAndDate} ${payload.location?.trim() || ""}`.replace(/\s+/g, " ").trim().slice(0, 150);
  if (deliveryType === "INHOUSE") {
    const location = payload.location?.trim() || "Location TBD";
    return `(Inhouse)Training ${accountAndDate} ${location}`.replace(/\s+/g, " ").trim().slice(0, 150);
  }
  return `Training ${accountAndDate}`.replace(/\s+/g, " ").trim().slice(0, 150);
}

const JAKARTA_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Jakarta",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/**
 * Sends the "Request Form submitted" notification using the template managed in
 * Manage Notifications. Never throws: a failed email must not undo the submit.
 */
export async function sendRequestFormSubmissionEmail(
  payload: RequestFormEmailPayload
): Promise<{ sent: number; recipients: string[]; cc: string[] }> {
  try {
    // A form that was already announced (e.g. resubmitted after revision) continues the same thread.
    if (await findThread(payload.requestFormId) || payload.revisionChanges) {
      return await sendRequestFormUpdateEmail({
        requestFormId: payload.requestFormId,
        event: "RESUBMITTED",
        formType: payload.formType,
        requestFormNumber: payload.requestFormNumber,
        accountName: payload.accountName,
        trainingTitle: payload.trainingTitle,
        updatedBy: payload.submittedBy?.name || payload.submittedBy?.email || "Sales Team",
        senderUserId: payload.senderUserId,
        fieldChanges: payload.revisionChanges,
        attachments: payload.attachments,
      });
    }
    const template = await NotificationTemplate.findOne({
      where: { trigger_key: REQUEST_FORM_SUBMITTED_TRIGGER, channel: "EMAIL" },
    });
    if (!template) {
      console.warn("[Email Notification] Template REQUEST_FORM_SUBMITTED not found. Notification skipped.");
      return { sent: 0, recipients: [], cc: [] };
    }
    if (!template.is_active) {
      console.info("[Email Notification] Template REQUEST_FORM_SUBMITTED is inactive. Notification skipped.");
      return { sent: 0, recipients: [], cc: [] };
    }

    const [toEmails, ccCandidates] = await Promise.all([
      resolveRecipientEmails(template.to_recipients ?? []),
      resolveRecipientEmails(template.cc_recipients ?? []),
    ]);
    const cc = ccCandidates.filter((email) => !toEmails.includes(email));

    if (!toEmails.length) {
      console.warn("[Email Notification] No valid recipients resolved for REQUEST_FORM_SUBMITTED.");
      return { sent: 0, recipients: [], cc };
    }

    const viaSalesMailbox = mailboxMode() === "microsoft";
    if (!viaSalesMailbox && (!env.mailHost || !env.mailUsername || !env.mailPassword || !env.mailFromAddress)) {
      console.warn(
        `[Email Notification] SMTP is not fully configured. Notification email skipped for: ${toEmails.join(", ")}`
      );
      return { sent: 0, recipients: toEmails, cc };
    }

    const formTypeName = payload.formType === "REGISTRATION" ? "Registration Form" : "Request Form";
    const submitter = payload.submittedBy?.name || payload.submittedBy?.email || "Sales Team";
    const variables: Record<string, string> = {
      email_subject: buildSubmissionSubject(payload),
      request_form_number: payload.requestFormNumber,
      form_type: formTypeName,
      account_name: payload.accountName || "-",
      training_title: payload.trainingTitle || "-",
      training_dates: formatTrainingDates(payload.trainingDates),
      student_count: String(Math.max(0, Number(payload.studentCount) || 0)),
      submitted_by: submitter,
      submitted_at: `${JAKARTA_FORMATTER.format(payload.submittedAt)} WIB`,
      request_form_url: `${env.internalFrontendUrl}/admin/trainings?tab=requested&requestFormId=${encodeURIComponent(payload.requestFormId)}`,
    };
    const subject = template.subject_email.includes("{{email_subject}}")
      ? buildSubmissionSubject(payload)
      : renderSubject(template.subject_email, variables) || buildSubmissionSubject(payload);

    if (viaSalesMailbox) {
      if (!payload.senderUserId) {
        console.warn("[Email Notification] No sender identity; notification skipped.");
        return { sent: 0, recipients: toEmails, cc };
      }
      const ref = await sendMicrosoftMail(payload.senderUserId, {
        to: toEmails,
        cc,
        subject,
        text: renderText(template.content, variables),
        attachments: payload.attachments,
      });
      if (ref) await saveThread(payload.requestFormId, payload.senderUserId, ref.internetMessageId, ref.conversationId);
      console.info(
        `[Email Notification] Sent ${formTypeName} (${payload.requestFormNumber}) via sales mailbox ${payload.senderUserId}. to=[${toEmails.join(", ")}] cc=[${cc.join(", ")}]`
      );
      return { sent: toEmails.length, recipients: toEmails, cc };
    }

    if (!env.mailHost || !env.mailUsername || !env.mailPassword || !env.mailFromAddress) return { sent: 0, recipients: toEmails, cc };
    const transport = nodemailer.createTransport({
      host: env.mailHost,
      port: env.mailPort,
      secure: env.mailPort === 465,
      auth: { user: env.mailUsername, pass: env.mailPassword },
      requireTLS: env.mailEncryption === "tls",
    });

    const info = await transport.sendMail({
      from: { name: env.mailFromName, address: env.mailFromAddress },
      to: toEmails,
      ...(cc.length ? { cc } : {}),
      subject,
      text: renderText(template.content, variables),
      attachments: payload.attachments,
    });

    if (typeof info?.messageId === "string") await saveThread(payload.requestFormId, null, info.messageId, null);

    console.info(
      `[Email Notification] Sent ${formTypeName} (${payload.requestFormNumber}) submission email to ${toEmails.length} recipient(s), ${cc.length} cc. ` +
        `to=[${toEmails.join(", ")}] cc=[${cc.join(", ")}] accepted=${info?.accepted?.length ?? "?"} rejected=[${(info?.rejected ?? []).join(", ")}] response="${info?.response ?? ""}"`
    );
    return { sent: toEmails.length, recipients: toEmails, cc };
  } catch (error) {
    console.error("[Email Notification] Failed to send request form submission email:", error);
    return { sent: 0, recipients: [], cc: [] };
  }
}

type ThreadRow = { sender_user_id: string | null; internet_message_id: string };

async function findThread(requestFormId: string): Promise<ThreadRow | null> {
  try {
    const rows = await sequelize.query<ThreadRow>(
      "SELECT sender_user_id, internet_message_id FROM request_form_email_thread WHERE request_form_id = :requestFormId",
      { replacements: { requestFormId }, type: QueryTypes.SELECT }
    );
    return rows[0] ?? null;
  } catch (error) {
    console.error("[Email Notification] Could not read the email thread:", error);
    return null;
  }
}

async function saveThread(requestFormId: string, senderUserId: string | null, internetMessageId: string, conversationId: string | null) {
  try {
    await sequelize.query(
      `INSERT INTO request_form_email_thread (request_form_id, sender_user_id, internet_message_id, conversation_id)
       VALUES (:requestFormId, :senderUserId, :internetMessageId, :conversationId)
       ON CONFLICT (request_form_id) DO UPDATE SET sender_user_id = EXCLUDED.sender_user_id,
         internet_message_id = EXCLUDED.internet_message_id, conversation_id = EXCLUDED.conversation_id, updated_at = CURRENT_TIMESTAMP`,
      { replacements: { requestFormId, senderUserId, internetMessageId, conversationId } }
    );
  } catch (error) {
    console.error("[Email Notification] Could not store the email thread:", error);
  }
}

export type RequestFormUpdateEvent = "RESUBMITTED" | "RETURNED" | "APPROVED" | "WITHDRAWN";

export type RequestFormUpdatePayload = {
  requestFormId: string;
  event: RequestFormUpdateEvent;
  formType: "REQUEST" | "REGISTRATION";
  requestFormNumber: string;
  accountName: string;
  trainingTitle: string;
  updatedBy: string;
  senderUserId?: string;
  fieldChanges?: string;
  note?: string | null;
  attachments?: MailAttachment[];
};

const UPDATE_TEXT: Record<RequestFormUpdateEvent, { title: string; detail: string }> = {
  RESUBMITTED: {
    title: "dikirim ulang setelah revisi",
    detail: "Sales telah memperbarui dan mengirim ulang form ini untuk ditinjau kembali.",
  },
  RETURNED: { title: "dikembalikan untuk revisi", detail: "Admin mengembalikan form ini kepada Sales untuk direvisi." },
  APPROVED: { title: "disetujui", detail: "Form ini telah disetujui dan diproses oleh Admin." },
  WITHDRAWN: { title: "ditarik kembali ke Draft", detail: "Sales menarik form ini kembali menjadi Draft, sehingga tidak perlu diproses sementara waktu." },
};

/**
 * Replies on the thread of the original submission email to announce a change.
 * Never throws: a failed email must not undo the change itself.
 */
export async function sendRequestFormUpdateEmail(
  payload: RequestFormUpdatePayload
): Promise<{ sent: number; recipients: string[]; cc: string[] }> {
  const skipped = { sent: 0, recipients: [] as string[], cc: [] as string[] };
  try {
    const template = await NotificationTemplate.findOne({
      where: { trigger_key: REQUEST_FORM_UPDATED_TRIGGER, channel: "EMAIL" },
    });
    if (!template?.is_active) {
      console.info("[Email Notification] Template REQUEST_FORM_UPDATED missing or inactive. Update notification skipped.");
      return skipped;
    }
    const thread = await findThread(payload.requestFormId);
    if (!thread && payload.event !== "RESUBMITTED") {
      console.info(`[Email Notification] No earlier email for ${payload.requestFormNumber}; update notification skipped.`);
      return skipped;
    }

    const updateText = UPDATE_TEXT[payload.event];
    const formTypeName = payload.formType === "REGISTRATION" ? "Registration Form" : "Request Form";
    const detail = [updateText.detail, payload.note ? `Catatan: ${payload.note}` : ""].filter(Boolean).join("\n");
    const variables: Record<string, string> = {
      request_form_number: payload.requestFormNumber,
      form_type: formTypeName,
      account_name: payload.accountName || "-",
      training_title: payload.trainingTitle || "-",
      update_title: updateText.title,
      update_detail: detail,
      field_changes: payload.fieldChanges ?? (payload.event === "RESUBMITTED"
        ? "Perubahan data tidak tersedia karena snapshot revisi tidak ditemukan."
        : "Tidak ada perbandingan data untuk pemberitahuan ini."),
      updated_by: payload.updatedBy,
      updated_at: `${JAKARTA_FORMATTER.format(new Date())} WIB`,
      request_form_url: `${env.internalFrontendUrl}/admin/trainings?tab=requested&requestFormId=${encodeURIComponent(payload.requestFormId)}`,
    };
    const text = renderText(template.content, variables);

    if (thread?.sender_user_id) {
      await replyAllMicrosoftMail(thread.sender_user_id, thread.internet_message_id, text, payload.attachments);
      console.info(`[Email Notification] Replied on thread of ${payload.requestFormNumber} (${payload.event}) as ${thread.sender_user_id}.`);
      return { sent: 1, recipients: [], cc: [] };
    }

    const [toEmails, ccCandidates] = await Promise.all([
      resolveRecipientEmails(template.to_recipients ?? []),
      resolveRecipientEmails(template.cc_recipients ?? []),
    ]);
    const cc = ccCandidates.filter((email) => !toEmails.includes(email));
    if (!toEmails.length) return skipped;

    if (!thread && mailboxMode() === "microsoft" && payload.senderUserId) {
      const ref = await sendMicrosoftMail(payload.senderUserId, {
        to: toEmails,
        cc,
        subject: renderSubject(template.subject_email, variables),
        text,
        attachments: payload.attachments,
      });
      if (ref) await saveThread(payload.requestFormId, payload.senderUserId, ref.internetMessageId, ref.conversationId);
      return { sent: toEmails.length, recipients: toEmails, cc };
    }

    if (!env.mailHost || !env.mailUsername || !env.mailPassword || !env.mailFromAddress) return skipped;
    const transport = nodemailer.createTransport({
      host: env.mailHost,
      port: env.mailPort,
      secure: env.mailPort === 465,
      auth: { user: env.mailUsername, pass: env.mailPassword },
      requireTLS: env.mailEncryption === "tls",
    });
    await transport.sendMail({
      from: { name: env.mailFromName, address: env.mailFromAddress },
      to: toEmails,
      ...(cc.length ? { cc } : {}),
      subject: thread ? `Re: ${renderSubject(template.subject_email, variables)}` : renderSubject(template.subject_email, variables),
      text,
      attachments: payload.attachments,
      ...(thread ? { inReplyTo: thread.internet_message_id, references: [thread.internet_message_id] } : {}),
    });
    console.info(`[Email Notification] Sent update (${payload.event}) for ${payload.requestFormNumber} to ${toEmails.length} recipient(s).`);
    return { sent: toEmails.length, recipients: toEmails, cc };
  } catch (error) {
    console.error("[Email Notification] Failed to send request form update email:", error);
    return skipped;
  }
}
