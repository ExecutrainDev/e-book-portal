import type { NextFunction, Request, Response } from "express";
import { KEYCLOAK_ADMIN_ROLES, isKeycloakAdminRole } from "@mis/shared-types";
import { env } from "../config/env";
import { getCurrentRealmRoles } from "../auth/current-roles";
import { verifyIdentity } from "./verify-identity.middleware";

export function getUserProvisionerRole(roles: readonly string[]): string | null {
  return roles.find((role) => isKeycloakAdminRole(role) && role === KEYCLOAK_ADMIN_ROLES.USER_PROVISIONER) ?? null;
}

export function getSystemMonitorRole(roles: readonly string[]): string | null {
  return roles.find((role) => isKeycloakAdminRole(role) && role === KEYCLOAK_ADMIN_ROLES.SYSTEM_MONITOR) ?? null;
}

export function overwriteTrustedAdminHeaders(
  headers: Record<string, string | string[] | undefined>,
  userId: string,
  adminRole: string,
  gatewaySecret: string,
) {
  for (const header of [
    "x-active-role", "x-auth-user-id", "x-auth-user-email", "x-auth-user-roles",
    "x-auth-active-role", "x-auth-admin-user-id", "x-auth-admin-role", "x-gateway-secret",
  ]) delete headers[header];
  headers["x-auth-admin-user-id"] = userId;
  headers["x-auth-admin-role"] = adminRole;
  headers["x-gateway-secret"] = gatewaySecret;
}

async function authenticateAdministrativeRole(
  req: Request,
  res: Response,
  next: NextFunction,
  resolveRole: (roles: readonly string[]) => string | null,
) {
  const typed = await verifyIdentity(req, res);
  if (!typed?.sub) return;
  let currentRoles: string[];
  try {
    currentRoles = await getCurrentRealmRoles(typed.sub);
  } catch {
    return res.status(503).json({ code: "ROLE_CHECK_UNAVAILABLE", message: "Unable to verify current role assignments. Try again shortly." });
  }

  const adminRole = resolveRole(currentRoles);
  if (!adminRole) return res.status(403).json({ message: "Forbidden" });

  // Never forward client-provided trusted context; the Internal API validates the gateway secret too.
  overwriteTrustedAdminHeaders(req.headers, typed.sub, adminRole, env.gatewaySharedSecret);
  return next();
}

/** Account provisioning remains restricted to its dedicated administrative role. */
export function authenticateUserProvisioner(req: Request, res: Response, next: NextFunction) {
  return authenticateAdministrativeRole(req, res, next, getUserProvisionerRole);
}

/** Technical monitoring is a separate administrative identity, not a business activeRole. */
export function authenticateSystemMonitor(req: Request, res: Response, next: NextFunction) {
  return authenticateAdministrativeRole(req, res, next, getSystemMonitorRole);
}
