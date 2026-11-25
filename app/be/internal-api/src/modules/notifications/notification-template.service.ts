import { BUSINESS_ROLES, isRole, type Role } from "@mis/shared-types";
import { NotificationTemplate } from "../../database/models";
import { AppError } from "../../errors/app-error";
import { keycloakAccountProvisioner } from "../accounts/keycloak-account-provisioner";
import type { Transaction } from "sequelize";

export type TemplateRecipientType = "ROLE" | "EMAIL" | "GROUP";
export type TemplateRecipient = { type: TemplateRecipientType; value: string; label?: string };

export const REQUEST_FORM_SUBMITTED_TRIGGER = "REQUEST_FORM_SUBMITTED";
export const REQUEST_FORM_UPDATED_TRIGGER = "REQUEST_FORM_UPDATED";
export const PORTAL_ACCOUNT_ACTIVATION_TRIGGER = "PORTAL_ACCOUNT_ACTIVATION";
export const REQUEST_FORM_SUBMITTED_IN_APP_TRIGGER = "REQUEST_FORM_SUBMITTED_IN_APP";
export const REQUEST_FORM_SLA_IN_APP_TRIGGER = "REQUEST_FORM_SLA_IN_APP";
export const INVOICE_PUBLISHED_IN_APP_TRIGGER = "INVOICE_PUBLISHED_IN_APP";

type TriggerDefinition = { variables: readonly string[]; requiredVariables: readonly string[] };

/** Code-owned catalog: a trigger only accepts the variables its sender actually provides. */
export const TRIGGER_DEFINITIONS: Record<string, TriggerDefinition> = {
  [PORTAL_ACCOUNT_ACTIVATION_TRIGGER]: {
    variables: ["user_name", "username", "portal_role", "activation_url", "activation_expires_in", "portal_url"],
    requiredVariables: ["activation_url"],
  },
  [REQUEST_FORM_SUBMITTED_TRIGGER]: {
    variables: [
      "email_subject",
      "request_form_number",
      "form_type",
      "account_name",
      "training_title",
      "training_dates",
      "student_count",
      "submitted_by",
      "submitted_at",
      "request_form_url",
    ],
    requiredVariables: [],
  },
  [REQUEST_FORM_UPDATED_TRIGGER]: {
    variables: [
      "request_form_number",
      "form_type",
      "account_name",
      "training_title",
      "update_title",
      "update_detail",
      "field_changes",
      "updated_by",
      "updated_at",
      "request_form_url",
    ],
    requiredVariables: ["request_form_url", "field_changes"],
  },
  [REQUEST_FORM_SUBMITTED_IN_APP_TRIGGER]: {
    variables: ["form_type", "request_form_number", "account_name", "training_title", "submitted_at"],
    requiredVariables: ["request_form_number"],
  },
  [REQUEST_FORM_SLA_IN_APP_TRIGGER]: {
    variables: ["request_form_number", "account_name", "training_title", "submitted_at"],
    requiredVariables: ["request_form_number"],
  },
  [INVOICE_PUBLISHED_IN_APP_TRIGGER]: {
    variables: ["invoice_number", "bill_to_name"],
    requiredVariables: ["invoice_number"],
  },
};

const EMAIL_PATTERN = /^[^\s@,;<>()"]+@[^\s@,;<>()"]+\.[^\s@,;<>()"]+$/;
const VARIABLE_PATTERN = /\{\{\s*([a-z_]+)\s*\}\}/gi;
const MAX_RECIPIENTS = 50;

export function parseRecipients(input: unknown, field: string): TemplateRecipient[] {
  if (!Array.isArray(input)) throw new AppError(400, `${field} must be a list`);
  if (input.length > MAX_RECIPIENTS) throw new AppError(400, `${field} may contain at most ${MAX_RECIPIENTS} entries`);

  const seen = new Set<string>();
  const result: TemplateRecipient[] = [];
  for (const entry of input) {
    const type = (entry as { type?: unknown })?.type;
    const rawValue = (entry as { value?: unknown })?.value;
    const rawLabel = (entry as { label?: unknown })?.label;
    if (type !== "ROLE" && type !== "EMAIL" && type !== "GROUP") {
      throw new AppError(400, `${field} contains an invalid recipient type`);
    }
    if (typeof rawValue !== "string") throw new AppError(400, `${field} contains an invalid recipient value`);
    const value = rawValue.trim().toLowerCase();

    if (type === "ROLE") {
      if (!isRole(value)) throw new AppError(400, `${field} contains an unknown role "${rawValue}"`);
    } else if (value.length > 150 || !EMAIL_PATTERN.test(value)) {
      throw new AppError(400, `${field} contains an invalid email "${rawValue}"`);
    }

    const key = `${type === "ROLE" ? "ROLE" : "EMAIL"}:${value}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const recipient: TemplateRecipient = { type, value };
    if (type === "GROUP") {
      const label = typeof rawLabel === "string" ? rawLabel.trim().slice(0, 100) : "";
      if (label) recipient.label = label;
    }
    result.push(recipient);
  }
  return result;
}

export function validateTemplateText(triggerKey: string | null, subject: string, content: string) {
  const definition = triggerKey ? TRIGGER_DEFINITIONS[triggerKey] : undefined;
  if (!definition) return;

  const used = new Set<string>();
  for (const text of [subject, content]) {
    for (const match of text.matchAll(VARIABLE_PATTERN)) used.add(match[1].toLowerCase());
  }
  const unknown = [...used].filter((name) => !definition.variables.includes(name));
  if (unknown.length) {
    throw new AppError(400, `Unknown variable(s): ${unknown.map((name) => `{{${name}}}`).join(", ")}`);
  }

  const bodyVariables = new Set(Array.from(content.matchAll(VARIABLE_PATTERN), (match) => match[1].toLowerCase()));
  const missing = definition.requiredVariables.filter((name) => !bodyVariables.has(name));
  if (missing.length) {
    throw new AppError(400, `Body must include ${missing.map((name) => `{{${name}}}`).join(", ")}`);
  }
}

/** Expands roles through Keycloak and returns unique, lowercased email addresses. */
export async function resolveRecipientEmails(recipients: TemplateRecipient[]): Promise<string[]> {
  const emails = new Set<string>();
  const roles = new Set<Role>();

  for (const recipient of recipients) {
    if (recipient.type === "ROLE") {
      if ((BUSINESS_ROLES as readonly string[]).includes(recipient.value)) roles.add(recipient.value as Role);
    } else if (EMAIL_PATTERN.test(recipient.value)) {
      emails.add(recipient.value.trim().toLowerCase());
    }
  }

  await Promise.all(
    [...roles].map(async (role) => {
      try {
        const members = await keycloakAccountProvisioner.listRoleMembers(role);
        for (const member of members) {
          const email = member.email?.trim().toLowerCase();
          if (email && EMAIL_PATTERN.test(email)) emails.add(email);
        }
      } catch (error) {
        console.error(`[Notification] Could not resolve recipients for role "${role}":`, error);
      }
    }),
  );

  return [...emails];
}

export function renderText(template: string, variables: Record<string, string>): string {
  const plainText = template
    .replace(/<br\s*\/?\s*>/gi, "\n")
    .replace(/<\/(?:p|div|li|tr|h[1-6])\s*>/gi, "\n")
    .replace(/<[^>]*>/g, "");
  return plainText.replace(VARIABLE_PATTERN, (_match, name: string) => variables[name.toLowerCase()] ?? "");
}

export function renderSubject(template: string, variables: Record<string, string>): string {
  return renderText(template, variables).replace(/[\r\n]+/g, " ").trim();
}

export async function renderInAppNotification(
  triggerKey: string,
  variables: Record<string, string>,
  transaction?: Transaction,
): Promise<{ title: string; message: string } | null> {
  const template = await NotificationTemplate.findOne({
    where: { trigger_key: triggerKey, channel: "IN_APP" },
    ...(transaction ? { transaction } : {}),
  });
  if (!template?.is_active) return null;
  return {
    title: renderSubject(template.subject_email, variables),
    message: renderText(template.content, variables),
  };
}
