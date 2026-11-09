import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { QueryTypes } from "sequelize";
import { sequelize } from "../../database/sequelize";
import { AppError } from "../../errors/app-error";
import { keycloakAccountProvisioner } from "../accounts/keycloak-account-provisioner";

const SCOPES = "openid offline_access User.Read Mail.Send";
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
    body: new URLSearchParams({ client_id: settings.clientId, client_secret: settings.clientSecret, scope: SCOPES, ...values }),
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

export async function sendMicrosoftQuotation(userId: string, to: string, code: string, pdf: Buffer): Promise<void> {
  const settings = config();
  const accessToken = await sequelize.transaction(async (transaction) => {
    const rows = await sequelize.query<MailboxRow>("SELECT mailbox, encrypted_refresh_token FROM sales_mailbox_connection WHERE user_id = :userId FOR UPDATE", { replacements: { userId }, type: QueryTypes.SELECT, transaction });
    const row = rows[0];
    if (!row) throw new AppError(409, "Connect your Microsoft 365 mailbox before sending quotations");
    const tokens = await tokenRequest(settings, { grant_type: "refresh_token", refresh_token: decrypt(row.encrypted_refresh_token, userId, settings.key) });
    const mailbox = await validateMailbox(userId, tokens.accessToken);
    if (mailbox.toLowerCase() !== row.mailbox.toLowerCase()) throw new AppError(403, "Connected Microsoft mailbox no longer matches your Keycloak email");
    await sequelize.query("UPDATE sales_mailbox_connection SET encrypted_refresh_token = :token, updated_at = CURRENT_TIMESTAMP WHERE user_id = :userId",
      { replacements: { userId, token: encrypt(tokens.refreshToken, userId, settings.key) }, transaction });
    return tokens.accessToken;
  });
  const response = await fetch("https://graph.microsoft.com/v1.0/me/sendMail", {
    method: "POST", headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
    body: JSON.stringify({ message: { subject: `Quotation ${code} from ExecuTrain`, body: { contentType: "Text", content: "Dear client,\n\nPlease find attached your quotation.\n\nRegards,\nExecuTrain" },
      toRecipients: [{ emailAddress: { address: to } }], attachments: [{ "@odata.type": "#microsoft.graph.fileAttachment", name: `${code.replace(/\//g, "-")}.pdf`, contentType: "application/pdf", contentBytes: pdf.toString("base64") }] }, saveToSentItems: true }),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new AppError(502, `Microsoft could not send the quotation (HTTP ${response.status})`);
}
