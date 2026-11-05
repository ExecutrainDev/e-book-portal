import type { NextFunction, Request, Response } from "express";
import { jwtVerify } from "jose";
import { env } from "../config/env";
import { keycloakJwks } from "../auth/jwks";
import type { KeycloakJwtPayload } from "../auth/auth.types";
import { isBusinessRole } from "@mis/shared-types";
import { getCurrentRealmRoles } from "../auth/current-roles";
import {
  overwriteTrustedAuthHeaders,
  validateActiveRole,
} from "../auth/active-role";

export async function authenticate(req: Request, res: Response, next: NextFunction) {
  const authorization = req.header("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  let typed: KeycloakJwtPayload;
  try {
    const { payload } = await jwtVerify(authorization.slice("Bearer ".length), keycloakJwks, {
      issuer: env.keycloakIssuer,
      audience: env.keycloakAudiences,
    });
    typed = payload as KeycloakJwtPayload;
  } catch {
    return res.status(401).json({ message: "Invalid or expired access token" });
  }

  if (!typed.sub) return res.status(401).json({ message: "Authenticated user identity is missing" });

  let currentRealmRoles: string[];
  try {
    currentRealmRoles = await getCurrentRealmRoles(typed.sub);
  } catch {
    return res.status(503).json({ code: "ROLE_CHECK_UNAVAILABLE", message: "Unable to verify current role assignments. Try again shortly." });
  }

  const currentRoles = currentRealmRoles.filter(isBusinessRole);
  const requestedRole = req.header("x-active-role");
  const activeRole = validateActiveRole(currentRoles, requestedRole);
  if (!activeRole) {
    const tokenRoles = (typed.realm_access?.roles ?? []).filter(isBusinessRole);
    if (isBusinessRole(requestedRole) && tokenRoles.includes(requestedRole) && !currentRoles.includes(requestedRole)) {
      return res.status(403).json({ code: "ACTIVE_ROLE_REVOKED", message: "Your active role is no longer assigned. Your remaining roles are being refreshed." });
    }
    return res.status(403).json({ message: "Invalid active role" });
  }

  req.auth = { payload: typed, roles: currentRoles, activeRole };

  // Role membership is re-read from Keycloak on each request; never trust stale JWT role claims downstream.
  overwriteTrustedAuthHeaders(
    req.headers,
    { userId: typed.sub, email: typed.email, roles: currentRoles, activeRole, clientIp: req.ip },
    env.gatewaySharedSecret,
  );

  return next();
}
