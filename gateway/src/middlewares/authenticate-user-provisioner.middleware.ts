import type { NextFunction, Request, Response } from "express";
import { KEYCLOAK_ADMIN_ROLES, isKeycloakAdminRole } from "@mis/shared-types";
import { env } from "../config/env";
import { getCurrentRealmRoles } from "../auth/current-roles";
import { verifyIdentity } from "./verify-identity.middleware";

export function getUserProvisionerRole(roles: readonly string[]): string | null {
  return roles.find((role) => isKeycloakAdminRole(role) && role === KEYCLOAK_ADMIN_ROLES.USER_PROVISIONER) ?? null;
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

/** Administrative identity is separate from business activeRole and is only used on the account provisioning route. */
export async function authenticateUserProvisioner(req: Request, res: Response, next: NextFunction) {
  const typed = await verifyIdentity(req, res);
  if (!typed?.sub) return;
  let currentRoles: string[];
  try {
    currentRoles = await getCurrentRealmRoles(typed.sub);
  } catch {
    return res.status(503).json({ code: "ROLE_CHECK_UNAVAILABLE", message: "Unable to verify current role assignments. Try again shortly." });
  }

  const adminRole = getUserProvisionerRole(currentRoles);
  if (!adminRole) return res.status(403).json({ message: "Forbidden" });

  // Never forward client-provided trusted context; the Internal API validates the gateway secret too.
  overwriteTrustedAdminHeaders(req.headers, typed.sub, adminRole, env.gatewaySharedSecret);
  return next();
}
