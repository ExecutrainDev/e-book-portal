"use strict";

const fs = require("node:fs");
const path = require("node:path");

const BUSINESS_ROLES = ["student", "pic", "trainer", "sales", "admin", "finance", "management"];
const USERS = [
  ["Adele Vance", "AdeleV@M365x90527621.OnMicrosoft.com", "trainer"],
  ["Alex Wilber", "AlexW@M365x90527621.OnMicrosoft.com", "trainer"],
  ["Allan Deyoung", "AllanD@M365x90527621.OnMicrosoft.com", "trainer"],
  ["Christie Cline", "ChristieC@M365x90527621.OnMicrosoft.com", "trainer"],
  ["Debra Berger", "DebraB@M365x90527621.OnMicrosoft.com", "sales"],
  ["Diego Siciliani", "DiegoS@M365x90527621.OnMicrosoft.com", "sales"],
  ["Grady Archie", "GradyA@M365x90527621.OnMicrosoft.com", "admin"],
  ["Irvin Sayers", "IrvinS@M365x90527621.OnMicrosoft.com", "admin"],
  ["Isaiah Langer", "IsaiahL@M365x90527621.OnMicrosoft.com", "finance"],
  ["Johanna Lorenz", "JohannaL@M365x90527621.OnMicrosoft.com", "finance"],
  ["Joni Sherman", "JoniS@M365x90527621.OnMicrosoft.com", "admin"],
  ["Lee Gu", "LeeG@M365x90527621.OnMicrosoft.com", "management"],
  ["Lidia Holloway", "LidiaH@M365x90527621.OnMicrosoft.com", "management"],
  ["Megan Bowen", "MeganB@M365x90527621.OnMicrosoft.com", "student"],
  ["Miriam Graham", "MiriamG@M365x90527621.OnMicrosoft.com", "student"],
  ["Nestor Wilke", "NestorW@M365x90527621.OnMicrosoft.com", "student"],
  ["Patti Fernandez", "PattiF@M365x90527621.OnMicrosoft.com", "pic"],
  ["Pradeep Gupta", "PradeepG@M365x90527621.OnMicrosoft.com", "pic"],
];

function readEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  return Object.fromEntries(
    fs.readFileSync(filePath, "utf8")
      .split(/\r?\n/)
      .filter((line) => line && !line.startsWith("#") && line.includes("="))
      .map((line) => {
        const index = line.indexOf("=");
        return [line.slice(0, index).trim(), line.slice(index + 1).trim().replace(/^(['"])(.*)\1$/, "$2")];
      }),
  );
}

const root = path.resolve(__dirname, "../..");
const fileEnv = readEnvFile(path.join(root, "keycloak", ".env"));
const env = { ...fileEnv, ...process.env };
const baseUrl = env.KEYCLOAK_ADMIN_URL || `http://localhost:${env.KEYCLOAK_PORT || "8080"}`;
const realm = env.KEYCLOAK_REALM || "mis-student-portal";
const adminUsername = env.KEYCLOAK_ADMIN_USERNAME || env.KC_BOOTSTRAP_ADMIN_USERNAME || "admin";
const adminPassword = env.KEYCLOAK_ADMIN_PASSWORD || env.KC_BOOTSTRAP_ADMIN_PASSWORD;
const userPassword = env.SEED_USER_PASSWORD || "123";

if (!adminPassword || adminPassword === "CHANGE_ME") {
  throw new Error("Set KC_BOOTSTRAP_ADMIN_PASSWORD in keycloak/.env before seeding users.");
}

async function request(url, options = {}, operation = options.method || "GET") {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal });
      const text = await response.text();
      let body;
      try {
        body = text ? JSON.parse(text) : undefined;
      } catch {
        body = text;
      }
      if (!response.ok) {
        throw new Error(`${operation} failed with HTTP ${response.status}: ${typeof body === "string" ? body : JSON.stringify(body)}`);
      }
      return body;
    } catch (error) {
      lastError = error;
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
    } finally {
      clearTimeout(timeout);
    }
  }
  const reason = lastError instanceof Error ? `${lastError.name}: ${lastError.message}` : String(lastError);
  throw new Error(`${operation} failed for ${url}: ${reason}`);
}

async function main() {
  const adminToken = await request(
    `${baseUrl}/realms/master/protocol/openid-connect/token`,
    {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "password",
        client_id: "admin-cli",
        username: adminUsername,
        password: adminPassword,
      }),
    },
    "requesting Keycloak admin token",
  );
  const headers = {
    authorization: `Bearer ${adminToken.access_token}`,
    "content-type": "application/json",
  };
  const adminApi = `${baseUrl}/admin/realms/${encodeURIComponent(realm)}`;

  for (const [displayName, email, role] of USERS) {
    const [firstName, ...lastParts] = displayName.split(" ");
    const lastName = lastParts.join(" ");
    const desiredRoles = role === "admin" ? BUSINESS_ROLES : [role];
    const existing = await request(`${adminApi}/users?username=${encodeURIComponent(email)}&exact=true`, { headers }, `finding ${email}`);
    let user = existing[0];

    if (!user) {
      const createResponse = await request(`${adminApi}/users`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          username: email,
          email,
          firstName,
          lastName,
          enabled: true,
          emailVerified: true,
          credentials: [{ type: "password", value: userPassword, temporary: false }],
        }),
      }, `creating ${email}`);
      if (createResponse !== undefined) throw new Error(`Unexpected response while creating ${email}`);
      user = (await request(`${adminApi}/users?username=${encodeURIComponent(email)}&exact=true`, { headers }, `finding created user ${email}`))[0];
    } else {
      await request(`${adminApi}/users/${user.id}`, {
        method: "PUT",
        headers,
        body: JSON.stringify({ firstName, lastName, email, enabled: true, emailVerified: true }),
      }, `updating ${email}`);
      await request(`${adminApi}/users/${user.id}/reset-password`, {
        method: "PUT",
        headers,
        body: JSON.stringify({ type: "password", value: userPassword, temporary: false }),
      }, `resetting password for ${email}`);
    }

    if (!user || !user.id) throw new Error(`Could not resolve Keycloak user ${email}`);
    const currentMappings = await request(`${adminApi}/users/${user.id}/role-mappings/realm`, { headers }, `reading roles for ${email}`);
    const removable = currentMappings.filter((mapping) => BUSINESS_ROLES.includes(mapping.name));
    if (removable.length) {
      await request(`${adminApi}/users/${user.id}/role-mappings/realm`, {
        method: "DELETE",
        headers,
        body: JSON.stringify(removable),
      }, `removing old roles for ${email}`);
    }
    const mappings = await Promise.all(desiredRoles.map((name) => request(`${adminApi}/roles/${name}`, { headers }, `reading role ${name}`)));
    await request(`${adminApi}/users/${user.id}/role-mappings/realm`, {
      method: "POST",
      headers,
      body: JSON.stringify(mappings),
    }, `assigning roles to ${email}`);
    console.log(`${email}: ${desiredRoles.join(", ")}`);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
