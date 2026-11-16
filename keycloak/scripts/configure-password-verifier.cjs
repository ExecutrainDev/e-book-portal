#!/usr/bin/env node
// Create the confidential, direct-grant client used only to check a student's current password.
// Run explicitly after setting the four environment variables below.
const baseUrl = (process.env.KEYCLOAK_ADMIN_URL || "http://keycloak:8080").replace(/\/$/, "");
const realm = process.env.KEYCLOAK_REALM || "mis-student-portal";
const username = process.env.KEYCLOAK_ADMIN_USERNAME;
const password = process.env.KEYCLOAK_ADMIN_PASSWORD;
const secret = process.env.KEYCLOAK_PASSWORD_VERIFY_CLIENT_SECRET;
const clientId = "mis-password-verifier";

if (!username || !password || !secret || secret === "CHANGE_ME" || secret.length < 32) {
  console.error("Set KEYCLOAK_ADMIN_USERNAME, KEYCLOAK_ADMIN_PASSWORD and a random KEYCLOAK_PASSWORD_VERIFY_CLIENT_SECRET (at least 32 characters).");
  process.exit(1);
}

async function main() {
  const tokenResponse = await fetch(`${baseUrl}/realms/master/protocol/openid-connect/token`, {
    method: "POST", body: new URLSearchParams({ grant_type: "password", client_id: "admin-cli", username, password }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!tokenResponse.ok) throw new Error(`Keycloak admin authentication failed: HTTP ${tokenResponse.status}`);
  const { access_token: token } = await tokenResponse.json();
  const adminBase = `${baseUrl}/admin/realms/${encodeURIComponent(realm)}/clients`;
  const headers = { authorization: `Bearer ${token}`, "content-type": "application/json" };
  const lookup = await fetch(`${adminBase}?clientId=${clientId}`, { headers, signal: AbortSignal.timeout(15_000) });
  if (!lookup.ok) throw new Error(`Could not read clients: HTTP ${lookup.status}`);
  const matches = (await lookup.json()).filter((item) => item.clientId === clientId);
  if (matches.length > 1) throw new Error("Duplicate password verifier clients exist");
  const current = matches.length ? await (await fetch(`${adminBase}/${matches[0].id}`, { headers, signal: AbortSignal.timeout(15_000) })).json() : {};
  const body = { ...current, clientId, name: "MIS Student Password Verifier", enabled: true,
    protocol: "openid-connect", publicClient: false, clientAuthenticatorType: "client-secret", secret,
    standardFlowEnabled: false, directAccessGrantsEnabled: true, serviceAccountsEnabled: false,
    implicitFlowEnabled: false, fullScopeAllowed: false };
  const response = await fetch(matches.length ? `${adminBase}/${matches[0].id}` : adminBase, {
    method: matches.length ? "PUT" : "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`Could not configure password verifier: HTTP ${response.status}`);
  console.log(`Configured ${clientId} in realm ${realm}. Set the same secret in internal-api KEYCLOAK_PASSWORD_VERIFY_CLIENT_SECRET.`);
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; });
