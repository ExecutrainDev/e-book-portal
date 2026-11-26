import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { QueryTypes } from "sequelize";
import { sequelize } from "../../database/sequelize";
import { AppError } from "../../errors/app-error";
import { keycloakAccountProvisioner } from "../accounts/keycloak-account-provisioner";

const SCOPES = "openid offline_access User.Read Mail.Send Mail.ReadWrite";
type MailboxRow = { mailbox: string; encrypted_refresh_token: string };
type MicrosoftToken = { access_token?: unknown; refresh_token?: unknown };
type Config = { tenant: string; clientId: string; clientSecret: string; redirectUri: string; key: Buffer };

export function mailboxMode(): "smtp" | "microsoft" {
  const mode = process.env.QUOTATION_MAIL_MODE ?? "smtp";
  if (mode !== "smtp" && mode !== "microsoft") throw new Error("Invalid QUOTATION_MAIL_MODE");
  return mode;
}

function config(): Config {
  if (mailboxMode() !== "microsoft") throw new AppError(409, "Microsoft mailbox connections are not enabled");
  const tenant = process.env.MICROSOFT_TENANT_ID ?? "";
  const clientId = process.env.MICROSOFT_CLIENT_ID ?? "";
  const clientSecret = process.env.MICROSOFT_CLIENT_SECRET ?? "";
  const redirectUri = process.env.MICROSOFT_REDIRECT_URI ?? "";
  const encodedKey = process.env.MICROSOFT_TOKEN_ENCRYPTION_KEY ?? "";
  const key = Buffer.from(encodedKey, "base64");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tenant) ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clientId) ||
      !clientSecret || key.length !== 32 || key.toString("base64") !== encodedKey) {
    throw new AppError(503, "Microsoft mailbox integration is not configured");
  }
  let url: URL;
  try { url = new URL(redirectUri); } catch { throw new AppError(503, "Microsoft redirect URI is invalid"); }
  if (url.username || url.password || url.search || url.hash || url.pathname !== "/sales/quotation" ||
      (url.protocol !== "https:" && !(url.protocol === "http:" && url.hostname === "localhost" && process.env.NODE_ENV !== "production"))) {
    throw new AppError(503, "Microsoft redirect URI is invalid");
  }
  return { tenant, clientId, clientSecret, redirectUri, key };
}

function encrypt(value: string, userId: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(userId));
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString("base64")).join(".");
}

function decrypt(value: string, userId: string, key: Buffer): string {
  const parts = value.split(".");
  if (parts.length !== 3) throw new Error("Invalid encrypted mailbox token");
  const [iv, tag, data] = parts.map((part) => Buffer.from(part, "base64"));
  const cipher = createDecipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(userId));
  cipher.setAuthTag(tag);
  return Buffer.concat([cipher.update(data), cipher.final()]).toString("utf8");
}

async function tokenRequest(settings: Config, values: Record<string, string>): Promise<{ accessToken: string; refreshToken: string }> {
  const response = await fetch(`https://login.microsoftonline.com/${settings.tenant}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: settings.clientId, client_secret: settings.clientSecret,
      // Refreshes keep the scopes originally granted, so connections made before Mail.ReadWrite still work.
      ...(values.grant_type === "authorization_code" ? { scope: SCOPES } : {}), ...values }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new AppError(502, `Microsoft authentication failed (HTTP ${response.status}); reconnect your mailbox`);
  const body = await response.json() as MicrosoftToken;
  if (typeof body.access_token !== "string" || !body.access_token || typeof body.refresh_token !== "string" || !body.refresh_token) {
    throw new AppError(502, "Microsoft did not return the required mailbox credentials");
  }
  return { accessToken: body.access_token, refreshToken: body.refresh_token };
}

async function validateMailbox(userId: string, accessToken: string): Promise<string> {
  const response = await fetch("https://graph.microsoft.com/v1.0/me?$select=mail", {
    headers: { authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new AppError(502, `Microsoft mailbox identity lookup failed (HTTP ${response.status})`);
  const body = await response.json() as { mail?: unknown };
  const identity = await keycloakAccountProvisioner.getIdentity(userId);
  if (!identity.enabled || typeof body.mail !== "string" || !identity.email ||
      body.mail.trim().toLowerCase() !== identity.email.trim().toLowerCase()) {
    throw new AppError(403, "Microsoft mailbox address must match your Keycloak email");
  }
  return body.mail.trim();
}

export function authorizationUrl(state: string, challenge: string): string {
  if (!/^[A-Za-z0-9_-]{43,128}$/.test(state) || !/^[A-Za-z0-9_-]{43}$/.test(challenge)) {
    throw new AppError(400, "Invalid authorization state or PKCE challenge");
  }
  const settings = config();
  const query = new URLSearchParams({ client_id: settings.clientId, response_type: "code", redirect_uri: settings.redirectUri,
    response_mode: "query", scope: SCOPES, state, code_challenge: challenge, code_challenge_method: "S256", prompt: "select_account" });
  return `https://login.microsoftonline.com/${settings.tenant}/oauth2/v2.0/authorize?${query}`;
}

export async function connectMailbox(userId: string, code: string, verifier: string): Promise<string> {
  if (!code || code.length > 8192 || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) throw new AppError(400, "Invalid Microsoft authorization response");
  const settings = config();
  const tokens = await tokenRequest(settings, { grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: settings.redirectUri });
  const mailbox = await validateMailbox(userId, tokens.accessToken);
  await sequelize.query(
    "INSERT INTO sales_mailbox_connection (user_id, mailbox, encrypted_refresh_token, updated_at) VALUES (:userId, :mailbox, :token, CURRENT_TIMESTAMP) ON CONFLICT (user_id) DO UPDATE SET mailbox = EXCLUDED.mailbox, encrypted_refresh_token = EXCLUDED.encrypted_refresh_token, updated_at = CURRENT_TIMESTAMP",
    { replacements: { userId, mailbox, token: encrypt(tokens.refreshToken, userId, settings.key) } },
  );
  return mailbox;
}

export async function mailboxStatus(userId: string): Promise<string | null> {
  const rows = await sequelize.query<MailboxRow>("SELECT mailbox, encrypted_refresh_token FROM sales_mailbox_connection WHERE user_id = :userId", { replacements: { userId }, type: QueryTypes.SELECT });
  return rows[0]?.mailbox ?? null;
}

export async function disconnectMailbox(userId: string): Promise<void> {
  await sequelize.query("DELETE FROM sales_mailbox_connection WHERE user_id = :userId", { replacements: { userId } });
}

export async function requireMailbox(userId: string): Promise<void> {
  if (mailboxMode() === "microsoft") {
    config();
    if (!await mailboxStatus(userId)) throw new AppError(409, "Connect your Microsoft 365 mailbox before sending quotations");
  }
}

async function refreshedAccessToken(userId: string, settings: Config, purpose: string): Promise<string> {
  return sequelize.transaction(async (transaction) => {
    const rows = await sequelize.query<MailboxRow>("SELECT mailbox, encrypted_refresh_token FROM sales_mailbox_connection WHERE user_id = :userId FOR UPDATE", { replacements: { userId }, type: QueryTypes.SELECT, transaction });
    const row = rows[0];
    if (!row) throw new AppError(409, `Connect your Microsoft 365 mailbox before sending ${purpose}`);
    const tokens = await tokenRequest(settings, { grant_type: "refresh_token", refresh_token: decrypt(row.encrypted_refresh_token, userId, settings.key) });
    const mailbox = await validateMailbox(userId, tokens.accessToken);
    if (mailbox.toLowerCase() !== row.mailbox.toLowerCase()) throw new AppError(403, "Connected Microsoft mailbox no longer matches your Keycloak email");
    await sequelize.query("UPDATE sales_mailbox_connection SET encrypted_refresh_token = :token, updated_at = CURRENT_TIMESTAMP WHERE user_id = :userId",
      { replacements: { userId, token: encrypt(tokens.refreshToken, userId, settings.key) }, transaction });
    return tokens.accessToken;
  });
}

export async function sendMicrosoftQuotation(userId: string, to: string, code: string, pdf: Buffer): Promise<void> {
  const settings = config();
  const accessToken = await refreshedAccessToken(userId, settings, "quotations");
  const response = await fetch("https://graph.microsoft.com/v1.0/me/sendMail", {
    method: "POST", headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
    body: JSON.stringify({ message: { subject: `Quotation ${code} from ExecuTrain`, body: { contentType: "Text", content: "Dear client,\n\nPlease find attached your quotation.\n\nRegards,\nExecuTrain" },
      toRecipients: [{ emailAddress: { address: to } }], attachments: [{ "@odata.type": "#microsoft.graph.fileAttachment", name: `${code.replace(/\//g, "-")}.pdf`, contentType: "application/pdf", contentBytes: pdf.toString("base64") }] }, saveToSentItems: true }),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new AppError(502, `Microsoft could not send the quotation (HTTP ${response.status})`);
}

export type SentMailRef = { internetMessageId: string; conversationId: string | null };
export type MailAttachment = { filename: string; content: Buffer; contentType: string };

const bearer = (token: string) => ["Bearer", token].join(" ");
const mailRecipients = (list: string[]) => list.map((address) => ({ emailAddress: { address } }));

/**
 * Sends an HTML email from the user's own connected mailbox. Goes through a draft so the
 * message id can be stored for later replies; connections without Mail.ReadWrite fall back to a
 * plain send (returns null, so no thread can be continued).
 */
async function attachMicrosoftFile(accessToken: string, messageId: string, attachment: MailAttachment): Promise<void> {
  const headers = { authorization: bearer(accessToken), "content-type": "application/json" };
  if (attachment.content.byteLength <= 3 * 1024 * 1024) {
    const response = await fetch(`https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(messageId)}/attachments`, {
      method: "POST", headers,
      body: JSON.stringify({ "@odata.type": "#microsoft.graph.fileAttachment", name: attachment.filename,
        contentType: attachment.contentType, contentBytes: attachment.content.toString("base64") }),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new AppError(502, `Microsoft could not attach ${attachment.filename} (HTTP ${response.status})`);
    return;
  }

  const session = await fetch(`https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(messageId)}/attachments/createUploadSession`, {
    method: "POST", headers,
    body: JSON.stringify({ AttachmentItem: { attachmentType: "file", name: attachment.filename,
      size: attachment.content.byteLength, contentType: attachment.contentType } }),
    signal: AbortSignal.timeout(30000),
  });
  if (!session.ok) throw new AppError(502, `Microsoft could not prepare ${attachment.filename} (HTTP ${session.status})`);
  const upload = await session.json() as { uploadUrl?: unknown };
  if (typeof upload.uploadUrl !== "string") throw new AppError(502, "Microsoft returned an invalid attachment upload session");
  const chunkSize = 320 * 1024;
  for (let start = 0; start < attachment.content.byteLength; start += chunkSize) {
    const end = Math.min(start + chunkSize, attachment.content.byteLength) - 1;
    const chunk = attachment.content.subarray(start, end + 1);
    const response = await fetch(upload.uploadUrl, { method: "PUT", headers: {
      "content-length": String(chunk.byteLength), "content-range": `bytes ${start}-${end}/${attachment.content.byteLength}`,
    }, body: chunk as unknown as BodyInit, signal: AbortSignal.timeout(30000) });
    if (!response.ok && response.status !== 202) throw new AppError(502, `Microsoft could not upload ${attachment.filename} (HTTP ${response.status})`);
  }
}

export async function sendMicrosoftMail(userId: string, message: { to: string[]; cc: string[]; subject: string; html?: string; text?: string; attachments?: MailAttachment[] }): Promise<SentMailRef | null> {
  const settings = config();
  const accessToken = await refreshedAccessToken(userId, settings, "notifications");
  const headers = { authorization: bearer(accessToken), "content-type": "application/json" };
  const graphMessage = { subject: message.subject, body: { contentType: message.text !== undefined ? "Text" : "HTML", content: message.text ?? message.html ?? "" },
    toRecipients: mailRecipients(message.to), ccRecipients: mailRecipients(message.cc) };

  const draft = await fetch("https://graph.microsoft.com/v1.0/me/messages", {
    method: "POST", headers, body: JSON.stringify(graphMessage), signal: AbortSignal.timeout(30000),
  });
  if (draft.ok) {
    const created = await draft.json() as { id?: unknown; internetMessageId?: unknown; conversationId?: unknown };
    if (typeof created.id !== "string" || typeof created.internetMessageId !== "string") throw new AppError(502, "Microsoft returned an invalid draft");
    for (const attachment of message.attachments ?? []) await attachMicrosoftFile(accessToken, created.id, attachment);
    const sent = await fetch(`https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(created.id)}/send`, {
      method: "POST", headers, signal: AbortSignal.timeout(30000),
    });
    if (!sent.ok) throw new AppError(502, `Microsoft could not send the email (HTTP ${sent.status})`);
    return { internetMessageId: created.internetMessageId, conversationId: typeof created.conversationId === "string" ? created.conversationId : null };
  }
  if (draft.status !== 403) throw new AppError(502, `Microsoft could not create the email (HTTP ${draft.status})`);
  if ((message.attachments ?? []).some((attachment) => attachment.content.byteLength > 3 * 1024 * 1024)) {
    throw new AppError(502, "Reconnect Microsoft 365 with Mail.ReadWrite permission to send attachments larger than 3 MB");
  }
  console.warn(`[Sales Mailbox] Mailbox of ${userId} lacks Mail.ReadWrite; sent without thread tracking. Reconnect Microsoft 365 to enable replies.`);

  const response = await fetch("https://graph.microsoft.com/v1.0/me/sendMail", {
    method: "POST", headers, body: JSON.stringify({ message: { ...graphMessage, attachments: (message.attachments ?? []).map((attachment) => ({
      "@odata.type": "#microsoft.graph.fileAttachment", name: attachment.filename, contentType: attachment.contentType,
      contentBytes: attachment.content.toString("base64"),
    })) }, saveToSentItems: true }), signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new AppError(502, `Microsoft could not send the email (HTTP ${response.status})`);
  return null;
}

function replyTextToHtml(text: string): string {
  const escapeHtml = (value: string) => value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");

  return text.split(/\r?\n/).map((line) => {
    const url = line.trim();
    if (/^https?:\/\/\S+$/i.test(url)) {
      const safeUrl = escapeHtml(url);
      return `<a href="${safeUrl}">${safeUrl}</a>`;
    }
    return escapeHtml(line);
  }).join("<br>\n");
}

/** Replies to everyone on an earlier message sent from this user's mailbox, keeping the thread. */
export async function replyAllMicrosoftMail(userId: string, internetMessageId: string, text: string, attachments: MailAttachment[] = []): Promise<void> {
  const settings = config();
  const accessToken = await refreshedAccessToken(userId, settings, "notifications");
  const headers = { authorization: bearer(accessToken), "content-type": "application/json" };
  const filter = `internetMessageId eq '${internetMessageId.replace(/'/g, "''")}'`;
  const lookup = await fetch(`https://graph.microsoft.com/v1.0/me/messages?$filter=${encodeURIComponent(filter)}&$select=id&$top=1`, {
    headers, signal: AbortSignal.timeout(30000),
  });
  if (!lookup.ok) throw new AppError(502, `Microsoft could not find the original email (HTTP ${lookup.status})`);
  const found = await lookup.json() as { value?: Array<{ id?: unknown }> };
  const id = found.value?.[0]?.id;
  if (typeof id !== "string") throw new AppError(404, "The original email is no longer in the sender's mailbox");
  const response = await fetch(`https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(id)}/createReplyAll`, {
    method: "POST", headers,
    body: JSON.stringify({ message: { body: { contentType: "HTML", content: replyTextToHtml(text) } } }),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new AppError(502, `Microsoft could not create the reply (HTTP ${response.status})`);
  const draft = await response.json() as { id?: unknown };
  if (typeof draft.id !== "string") throw new AppError(502, "Microsoft returned an invalid reply draft");
  for (const attachment of attachments) await attachMicrosoftFile(accessToken, draft.id, attachment);
  const sent = await fetch(`https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(draft.id)}/send`, {
    method: "POST", headers, signal: AbortSignal.timeout(30000),
  });
  if (!sent.ok) throw new AppError(502, `Microsoft could not send the reply (HTTP ${sent.status})`);
}
