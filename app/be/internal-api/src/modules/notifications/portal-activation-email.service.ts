import nodemailer from "nodemailer";
import { NotificationTemplate } from "../../database/models";
import { env } from "../../config/env";
import { AppError } from "../../errors/app-error";
import { keycloakAccountProvisioner } from "../accounts/keycloak-account-provisioner";
import { logger } from "../monitoring/logger";
import { PORTAL_ACCOUNT_ACTIVATION_TRIGGER, renderSubject, renderText } from "./notification-template.service";

const ACTIVATION_LIFESPAN_SECONDS = 24 * 60 * 60;
const ACTIVATION_LINK_LABEL = "Link to account update";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderActivationHtml(template: string, variables: Record<string, string>): string {
  const linkMarker = "__PORTAL_ACTIVATION_LINK__";
  const rendered = renderText(template, { ...variables, activation_url: linkMarker });
  const [beforeLink, ...afterLink] = rendered.split(linkMarker);
  const link = `<a href="${escapeHtml(variables.activation_url)}" style="color:#0563C1;text-decoration:underline;">${ACTIVATION_LINK_LABEL}</a>`;
  const safeContent = [escapeHtml(beforeLink), ...afterLink.map(escapeHtml)].join(link);
  return `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#242424;">${safeContent.replace(/\r?\n/g, "<br>\n")}</div>`;
}

export type PortalActivationRole = "Student" | "Trainer" | "PIC";

export async function sendPortalActivationEmail(input: {
  userId: string;
  email: string;
  name: string;
  role: PortalActivationRole;
  clientId: string;
  redirectUri: string;
}): Promise<{ sent: boolean; expiresAt: Date | null }> {
  const template = await NotificationTemplate.findOne({
    where: { trigger_key: PORTAL_ACCOUNT_ACTIVATION_TRIGGER, channel: "EMAIL" },
  });
  if (!template) throw new AppError(503, "Portal activation email template is not configured");
  if (!template.is_active) return { sent: false, expiresAt: null };
  if (!env.mailHost || !env.mailUsername || !env.mailPassword || !env.mailFromAddress) {
    throw new AppError(503, "Portal activation email delivery is not configured");
  }

  const token = await keycloakAccountProvisioner.createRequiredActionsToken(
    input.userId,
    ["UPDATE_PASSWORD"],
    ACTIVATION_LIFESPAN_SECONDS,
    input.clientId,
    input.redirectUri,
  );
  const activationUrl = new URL(
    `/realms/${encodeURIComponent(env.keycloakRealm)}/login-actions/action-token`,
    env.keycloakPublicUrl,
  );
  activationUrl.searchParams.set("key", token);

  let portalUrl = env.internalFrontendUrl;
  try {
    portalUrl = new URL(input.redirectUri).origin;
  } catch {
    // Keep the configured internal portal URL as the fallback for malformed redirect settings.
  }

  const variables = {
    user_name: input.name.trim() || input.email,
    username: input.email,
    portal_role: input.role,
    activation_url: activationUrl.toString(),
    activation_expires_in: String(ACTIVATION_LIFESPAN_SECONDS / 3600),
    portal_url: portalUrl,
  };
  const transport = nodemailer.createTransport({
    host: env.mailHost,
    port: env.mailPort,
    secure: env.mailPort === 465,
    auth: { user: env.mailUsername, pass: env.mailPassword },
    requireTLS: env.mailEncryption === "tls",
  });
  const delivery = await transport.sendMail({
    from: { name: env.mailFromName, address: env.mailFromAddress },
    to: input.email,
    subject: renderSubject(template.subject_email, variables),
    text: renderText(template.content, variables),
    html: renderActivationHtml(template.content, variables),
  });
  const expectedRecipient = input.email.trim().toLowerCase();
  const recipientAccepted = delivery.accepted.some((recipient) => {
    const address = typeof recipient === "string" ? recipient : recipient.address;
    return address.trim().toLowerCase() === expectedRecipient;
  });
  if (!recipientAccepted) {
    logger.warn(
      { role: input.role, messageId: delivery.messageId },
      "Microsoft 365 did not accept the portal activation recipient",
    );
    throw new AppError(502, "Microsoft 365 did not accept the activation email recipient");
  }
  logger.info(
    { role: input.role, messageId: delivery.messageId },
    "Portal activation email accepted by Microsoft 365 SMTP",
  );

  return { sent: true, expiresAt: new Date(Date.now() + ACTIVATION_LIFESPAN_SECONDS * 1000) };
}
