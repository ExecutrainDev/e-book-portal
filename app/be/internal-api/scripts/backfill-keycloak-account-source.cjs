#!/usr/bin/env node
"use strict";

const BATCH_SIZE = 100;
const SOURCE_ATTRIBUTE = "mis_account_source";

function sourceOf(user) {
  const raw = user.attributes?.[SOURCE_ATTRIBUTE];
  return Array.isArray(raw) ? raw[0] : raw;
}

function isServiceAccount(user) {
  return Boolean(user.serviceAccountClientId) || user.username?.startsWith("service-account-");
}

function historicalSource(roleMappings) {
  return roleMappings.some(({ name }) => name === "pic" || name === "student") ? "AUTOMATIC" : "MANUAL";
}

async function backfill({ baseUrl, realm, clientId, clientSecret, apply = false, username, fetchImpl = fetch }) {
  if (!baseUrl || !realm || !clientId || !clientSecret) throw new Error("Keycloak URL, realm, client ID, and client secret are required");
  const root = baseUrl.replace(/\/$/, "");
  const adminBase = `${root}/admin/realms/${encodeURIComponent(realm)}`;
  const tokenResponse = await fetchImpl(`${root}/realms/${encodeURIComponent(realm)}/protocol/openid-connect/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: clientId, client_secret: clientSecret }),
  });
  if (!tokenResponse.ok) throw new Error(`Keycloak authentication failed (HTTP ${tokenResponse.status})`);
  const { access_token: token } = await tokenResponse.json();
  if (!token) throw new Error("Keycloak did not return an access token");
  const headers = { authorization: `Bearer ${token}` };
  const getJson = async (url) => {
    const response = await fetchImpl(url, { headers });
    if (!response.ok) throw new Error(`Keycloak GET failed (HTTP ${response.status}): ${new URL(url).pathname}`);
    return response.json();
  };

  // Collect IDs first so a write cannot change the pagination of the user list.
  const userIds = [];
  if (username) {
    const matches = await getJson(`${adminBase}/users?username=${encodeURIComponent(username)}&exact=true`);
    if (!Array.isArray(matches)) throw new Error("Keycloak returned an invalid user search result");
    if (matches.length !== 1 || !matches[0].id) throw new Error(`Expected one Keycloak user for username ${username}, found ${matches.length}`);
    userIds.push(matches[0].id);
  } else {
    for (let first = 0; ; first += BATCH_SIZE) {
      const page = await getJson(`${adminBase}/users?first=${first}&max=${BATCH_SIZE}`);
      if (!Array.isArray(page)) throw new Error("Keycloak returned an invalid user list");
      for (const user of page) {
        if (!user.id) throw new Error("Keycloak returned a user without an ID");
        userIds.push(user.id);
      }
      if (page.length < BATCH_SIZE) break;
    }
  }

  const counts = { scanned: 0, existing: 0, serviceAccounts: 0, automatic: 0, manual: 0, updated: 0 };
  for (const userId of userIds) {
    const userUrl = `${adminBase}/users/${encodeURIComponent(userId)}`;
    const user = await getJson(userUrl);
    counts.scanned++;
    if (isServiceAccount(user)) { counts.serviceAccounts++; continue; }
    const currentSource = sourceOf(user);
    if (currentSource === "AUTOMATIC" || currentSource === "MANUAL") { counts.existing++; continue; }
    if (currentSource !== undefined && currentSource !== null && currentSource !== "") {
      throw new Error(`User ${userId} has an unrecognized ${SOURCE_ATTRIBUTE} value; resolve it before continuing`);
    }
    const roles = await getJson(`${userUrl}/role-mappings/realm/composite`);
    if (!Array.isArray(roles)) throw new Error(`Keycloak returned invalid role mappings for user ${userId}`);
    const source = historicalSource(roles);
    if (source === "AUTOMATIC") counts.automatic++; else counts.manual++;
    if (apply) {
      const response = await fetchImpl(userUrl, {
        method: "PUT",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({ ...user, attributes: { ...user.attributes, [SOURCE_ATTRIBUTE]: [source] } }),
      });
      if (!response.ok) throw new Error(`Keycloak update failed for user ${userId} (HTTP ${response.status})`);
      counts.updated++;
    }
  }
  return counts;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const options = { apply: false, username: undefined };
  let invalidArgs = false;
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === "--apply") options.apply = true;
    else if (args[index] === "--username" && args[index + 1] && !args[index + 1].startsWith("--")) {
      options.username = args[index + 1];
      index += 1;
    } else invalidArgs = true;
  }
  if (invalidArgs) {
    console.error("Usage: node scripts/backfill-keycloak-account-source.cjs [--apply] [--username <username>]");
    process.exitCode = 1;
  } else {
    backfill({
      baseUrl: process.env.KEYCLOAK_INTERNAL_URL || "http://keycloak:8080",
      realm: process.env.KEYCLOAK_REALM || "mis-student-portal",
      clientId: process.env.KEYCLOAK_PROVISIONER_CLIENT_ID || "mis-account-provisioner",
      clientSecret: process.env.KEYCLOAK_PROVISIONER_CLIENT_SECRET,
      apply: options.apply,
      username: options.username,
    }).then((counts) => {
      console.info(`${options.apply ? "Applied" : "Dry run"}: ${JSON.stringify(counts)}`);
    }).catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
  }
}

module.exports = { backfill, historicalSource };
