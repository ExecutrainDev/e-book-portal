import { isBusinessRole, isKeycloakAdminRole } from "@mis/shared-types";
import { env } from "../config/env";

type TokenResponse = { access_token?: unknown; expires_in?: unknown };
type RoleRepresentation = { name?: unknown };

export class RoleDirectoryUnavailableError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "RoleDirectoryUnavailableError";
  }
}

let serviceToken: { value: string; expiresAt: number } | null = null;
let pendingTokenRequest: Promise<string> | null = null;

const keycloakBase = env.keycloakInternalUrl.replace(/\/$/, "");
const realmPath = `/admin/realms/${encodeURIComponent(env.keycloakRealm)}`;

async function fetchServiceToken(): Promise<string> {
  const endpoint = `${keycloakBase}/realms/${encodeURIComponent(env.keycloakRealm)}/protocol/openid-connect/token`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: env.keycloakRoleReaderClientId,
      client_secret: env.keycloakRoleReaderClientSecret,
    }),
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) {
    throw new RoleDirectoryUnavailableError(`Keycloak role-reader token request failed with HTTP ${response.status}`);
  }

  const payload = await response.json() as TokenResponse;
  if (typeof payload.access_token !== "string" || !payload.access_token) {
    throw new RoleDirectoryUnavailableError("Keycloak role-reader token response was invalid");
  }
  const lifetimeSeconds = typeof payload.expires_in === "number" ? payload.expires_in : 60;
  serviceToken = { value: payload.access_token, expiresAt: Date.now() + Math.max(1, lifetimeSeconds - 15) * 1_000 };
  return payload.access_token;
}

async function getServiceToken(): Promise<string> {
  if (serviceToken && serviceToken.expiresAt > Date.now()) return serviceToken.value;
  if (!pendingTokenRequest) {
    pendingTokenRequest = fetchServiceToken().finally(() => { pendingTokenRequest = null; });
  }
  return pendingTokenRequest;
}

/** Fetches current Keycloak realm roles on every protected request; only the M2M token is cached. */
export async function getCurrentRealmRoles(userId: string): Promise<string[]> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const token = await getServiceToken();
    let response: Response;
    try {
      response = await fetch(`${keycloakBase}${realmPath}/users/${encodeURIComponent(userId)}/role-mappings/realm/composite`, {
        headers: { authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(5_000),
      });
    } catch (error) {
      throw new RoleDirectoryUnavailableError("Could not reach Keycloak to verify current role assignments", { cause: error });
    }

    if (response.status === 401 && attempt === 0) {
      serviceToken = null;
      continue;
    }
    if (response.status === 404) return [];
    if (!response.ok) {
      throw new RoleDirectoryUnavailableError(`Keycloak role lookup failed with HTTP ${response.status}`);
    }

    const roles = await response.json() as RoleRepresentation[];
    if (!Array.isArray(roles)) throw new RoleDirectoryUnavailableError("Keycloak returned an invalid role list");
    return [...new Set(roles.flatMap((role) => typeof role?.name === "string" && (isBusinessRole(role.name) || isKeycloakAdminRole(role.name)) ? [role.name] : []))];
  }
  throw new RoleDirectoryUnavailableError("Keycloak rejected the role-reader service token");
}
