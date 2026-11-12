import type { Request, Response } from "express";
import { jwtVerify } from "jose";
import { getCurrentAccountState } from "../auth/current-roles";
import type { KeycloakJwtPayload } from "../auth/auth.types";
import { keycloakJwks } from "../auth/jwks";
import { env } from "../config/env";

/** Verify the JWT and its live Keycloak account/session before any business or admin route. */
export async function verifyIdentity(req: Request, res: Response): Promise<KeycloakJwtPayload | null> {
  const authorization = req.header("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    res.status(401).json({ message: "Unauthorized" });
    return null;
  }

  let typed: KeycloakJwtPayload;
  try {
    const { payload } = await jwtVerify(authorization.slice("Bearer ".length), keycloakJwks, {
      issuer: env.keycloakIssuer,
      audience: env.keycloakAudiences,
    });
    typed = payload as KeycloakJwtPayload;
  } catch {
    res.status(401).json({ message: "Invalid or expired access token" });
    return null;
  }

  if (!typed.sub) {
    res.status(401).json({ message: "Authenticated user identity is missing" });
    return null;
  }
  const sessionId = typeof typed.sid === "string" ? typed.sid : typeof typed.session_state === "string" ? typed.session_state : null;
  if (!sessionId) {
    res.status(401).json({ code: "SESSION_REVOKED", message: "Your session is no longer active. Sign in again." });
    return null;
  }

  let state: Awaited<ReturnType<typeof getCurrentAccountState>>;
  try {
    state = await getCurrentAccountState(typed.sub, sessionId);
  } catch {
    res.status(503).json({ code: "ACCOUNT_CHECK_UNAVAILABLE", message: "Unable to verify account and session status. Try again shortly." });
    return null;
  }
  if (state === "DISABLED") {
    res.status(401).json({ code: "ACCOUNT_DISABLED", message: "Your account has been disabled. Sign in again." });
    return null;
  }
  if (state === "SESSION_REVOKED") {
    res.status(401).json({ code: "SESSION_REVOKED", message: "Your session is no longer active. Sign in again." });
    return null;
  }
  return typed;
}
