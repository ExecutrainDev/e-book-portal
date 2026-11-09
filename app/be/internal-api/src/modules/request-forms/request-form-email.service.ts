import nodemailer from "nodemailer";
import { ROLES } from "@mis/shared-types";
import { env } from "../../config/env";
import { keycloakAccountProvisioner } from "../accounts/keycloak-account-provisioner";

export type RequestFormEmailPayload = {
  formType: "REQUEST" | "REGISTRATION";
  requestFormNumber: string;
  accountName: string;
  trainingTitle: string;
  submittedAt: Date;
  submittedBy?: {
    name?: string | null;
    email?: string | null;
  };
};

const JAKARTA_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Jakarta",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export async function sendRequestFormSubmissionEmail(
  payload: RequestFormEmailPayload
): Promise<{ sent: number; recipients: string[] }> {
  try {
    const admins = await keycloakAccountProvisioner.listRoleMembers(ROLES.ADMIN);
    const adminEmails = Array.from(
      new Set(
        admins
          .map((admin) => admin.email?.trim().toLowerCase())
          .filter((email): email is string => Boolean(email && email.includes("@")))
      )
    );

    if (!adminEmails.length) {
      console.warn("[Email Notification] No admin users found with valid email address in Keycloak.");
      return { sent: 0, recipients: [] };
    }

    if (!env.mailHost || !env.mailUsername || !env.mailPassword || !env.mailFromAddress) {
      console.warn(
        `[Email Notification] SMTP is not fully configured. Notification email skipped for admin recipients: ${adminEmails.join(", ")}`
      );
      return { sent: 0, recipients: adminEmails };
    }

    const transport = nodemailer.createTransport({
      host: env.mailHost,
      port: env.mailPort,
      secure: env.mailPort === 465,
      auth: { user: env.mailUsername, pass: env.mailPassword },
      requireTLS: env.mailEncryption === "tls",
    });

    const formTypeName = payload.formType === "REGISTRATION" ? "Registration Form" : "Request Form";
    const formattedDate = JAKARTA_FORMATTER.format(payload.submittedAt);
    const submitter = payload.submittedBy?.name || payload.submittedBy?.email || "Sales Team";
    const portalUrl = `${process.env.INTERNAL_FRONTEND_URL || "http://localhost:3000"}/admin/trainings?tab=requested`;

    const subject = `[ExecuTrain MIS] ${formTypeName} Baru Perlu Diproses - ${payload.requestFormNumber}`;
    
    const textContent = [
      `Halo Admin,`,
      ``,
      `Terdapat ${formTypeName} baru yang telah disubmit oleh ${submitter} dan memerlukan peninjauan / persetujuan Anda.`,
      ``,
      `Detail ${formTypeName}:`,
      `- Nomor Form: ${payload.requestFormNumber}`,
      `- Tipe Form: ${formTypeName}`,
      `- Akun / Perusahaan: ${payload.accountName || "-"}`,
      `- Judul Training: ${payload.trainingTitle || "-"}`,
      `- Waktu Submit: ${formattedDate} WIB`,
      `- Diajukan Oleh: ${submitter}`,
      ``,
      `Silakan buka tautan berikut untuk memproses form:`,
      portalUrl,
      ``,
      `Salam,`,
      `Sistem MIS ExecuTrain`,
    ].join("\n");

    const htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${subject}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f9fafb; margin: 0; padding: 24px; color: #1f2937; }
    .container { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #fee2e2; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); }
    .header { background: radial-gradient(circle at 50% 0%, #f87171, #e11d48); padding: 24px; text-align: center; color: #ffffff; }
    .header h1 { margin: 0; font-size: 20px; font-weight: 600; }
    .content { padding: 24px; }
    .badge { display: inline-block; background-color: #ffe4e6; color: #be123c; font-size: 12px; font-weight: 600; padding: 4px 10px; border-radius: 9999px; margin-bottom: 12px; }
    .table { width: 100%; border-collapse: collapse; margin-top: 16px; margin-bottom: 24px; }
    .table td { padding: 10px 12px; border-bottom: 1px solid #f3f4f6; font-size: 14px; }
    .table td.label { width: 35%; color: #6b7280; font-weight: 500; }
    .table td.value { color: #111827; font-weight: 600; }
    .btn-container { text-align: center; margin-top: 24px; margin-bottom: 16px; }
    .btn { display: inline-block; background-color: #e11d48; color: #ffffff !important; font-size: 14px; font-weight: 600; text-decoration: none; padding: 12px 28px; border-radius: 9999px; }
    .footer { padding: 16px 24px; background-color: #f9fafb; border-top: 1px solid #f3f4f6; text-align: center; font-size: 12px; color: #9ca3af; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>ExecuTrain MIS</h1>
    </div>
    <div class="content">
      <span class="badge">${formTypeName} Baru</span>
      <h2 style="margin: 0 0 8px 0; font-size: 18px; color: #111827;">Pemberitahuan ${formTypeName} Baru</h2>
      <p style="margin: 0 0 16px 0; font-size: 14px; color: #4b5563; line-height: 1.5;">
        Terdapat <strong>${formTypeName}</strong> baru yang telah diajukan oleh <strong>${submitter}</strong> dan saat ini menunggu proses peninjauan / persetujuan Admin.
      </p>

      <table class="table">
        <tr>
          <td class="label">Nomor Form</td>
          <td class="value">${payload.requestFormNumber}</td>
        </tr>
        <tr>
          <td class="label">Tipe Form</td>
          <td class="value">${formTypeName}</td>
        </tr>
        <tr>
          <td class="label">Akun / Klien</td>
          <td class="value">${payload.accountName || "-"}</td>
        </tr>
        <tr>
          <td class="label">Judul Training</td>
          <td class="value">${payload.trainingTitle || "-"}</td>
        </tr>
        <tr>
          <td class="label">Diajukan Oleh</td>
          <td class="value">${submitter}</td>
        </tr>
        <tr>
          <td class="label">Waktu Submit</td>
          <td class="value">${formattedDate} WIB</td>
        </tr>
      </table>

      <div class="btn-container">
        <a href="${portalUrl}" class="btn" target="_blank">Tinjau di Portal Admin</a>
      </div>
    </div>
    <div class="footer">
      Email ini dikirim secara otomatis oleh Sistem MIS ExecuTrain ke akun dengan role Admin.
    </div>
  </div>
</body>
</html>
    `.trim();

    await transport.sendMail({
      from: { name: env.mailFromName, address: env.mailFromAddress },
      to: adminEmails,
      subject,
      text: textContent,
      html: htmlContent,
    });

    console.info(
      `[Email Notification] Successfully sent ${formTypeName} (${payload.requestFormNumber}) submission email to ${adminEmails.length} admin(s): ${adminEmails.join(", ")}`
    );
    return { sent: adminEmails.length, recipients: adminEmails };
  } catch (error) {
    console.error("[Email Notification] Failed to send email to admins:", error);
    return { sent: 0, recipients: [] };
  }
}

