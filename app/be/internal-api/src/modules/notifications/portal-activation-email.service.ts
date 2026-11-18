import nodemailer from "nodemailer";
import { NotificationTemplate } from "../../database/models";
import { env } from "../../config/env";
import { AppError } from "../../errors/app-error";
import { keycloakAccountProvisioner } from "../accounts/keycloak-account-provisioner";
import { PORTAL_ACCOUNT_ACTIVATION_TRIGGER, renderHtmlBody, renderSubject, renderText } from "./notification-template.service";

const ACTIVATION_LIFESPAN_SECONDS = 24 * 60 * 60;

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
  await transport.sendMail({
    from: { name: env.mailFromName, address: env.mailFromAddress },
    to: input.email,
    subject: renderSubject(template.subject_email, variables),
    text: renderText(template.content, variables),
    html: renderHtmlBody(template.content, variables),
  });

  return { sent: true, expiresAt: new Date(Date.now() + ACTIVATION_LIFESPAN_SECONDS * 1000) };
}
