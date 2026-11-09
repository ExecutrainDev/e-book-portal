const test = require("node:test");
const assert = require("node:assert/strict");

process.env.NODE_ENV = "test";
for (const name of ["DB_HOST", "DB_NAME", "DB_USER", "DB_PASSWORD", "GATEWAY_SHARED_SECRET", "SERVICE_SHARED_SECRET"]) process.env[name] = "test";
process.env.QUOTATION_MAIL_MODE = "microsoft";
process.env.MICROSOFT_TENANT_ID = "11111111-1111-4111-8111-111111111111";
process.env.MICROSOFT_CLIENT_ID = "22222222-2222-4222-8222-222222222222";
process.env.MICROSOFT_CLIENT_SECRET = "test-secret";
process.env.MICROSOFT_REDIRECT_URI = "http://localhost:3100/sales/quotation";
process.env.MICROSOFT_TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");

const { sequelize } = require("../dist/database/sequelize");
const { keycloakAccountProvisioner } = require("../dist/modules/accounts/keycloak-account-provisioner");
const mailbox = require("../dist/modules/quotations/sales-mailbox.service");
const subject = "sales-test";
const verifier = "a".repeat(43);

test("OAuth authorization URL enforces tenant, redirect and PKCE", () => {
  const url = new URL(mailbox.authorizationUrl("b".repeat(43), "c".repeat(43)));
  assert.equal(url.host, "login.microsoftonline.com");
  assert.equal(url.searchParams.get("redirect_uri"), process.env.MICROSOFT_REDIRECT_URI);
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  assert.match(url.searchParams.get("scope"), /Mail.Send/);
  assert.throws(() => mailbox.authorizationUrl("bad", "c".repeat(43)), /Invalid authorization/);
});

test("connecting verifies mailbox ownership and stores only an encrypted refresh token", async (t) => {
  let saved;
  t.mock.method(keycloakAccountProvisioner, "getIdentity", async () => ({ enabled: true, email: "sales@example.test" }));
  t.mock.method(sequelize, "query", async (_sql, options) => { saved = options.replacements; return []; });
  t.mock.method(globalThis, "fetch", async (url) => {
    if (String(url).includes("/token")) return Response.json({ access_token: "access-test", refresh_token: "refresh-test" });
    return Response.json({ mail: "Sales@example.test" });
  });
  assert.equal(await mailbox.connectMailbox(subject, "test-code", verifier), "Sales@example.test");
  assert.equal(saved.userId, subject);
  assert.notEqual(saved.token, "refresh-test");
  assert.ok(!saved.token.includes("refresh-test"));
});

test("connecting a different mailbox is rejected without storing credentials", async (t) => {
  let writes = 0;
  t.mock.method(keycloakAccountProvisioner, "getIdentity", async () => ({ enabled: true, email: "sales@example.test" }));
  t.mock.method(sequelize, "query", async () => { writes++; return []; });
  t.mock.method(globalThis, "fetch", async (url) => String(url).includes("/token")
    ? Response.json({ access_token: "access-test", refresh_token: "refresh-test" })
    : Response.json({ mail: "other@example.test" }));
  await assert.rejects(mailbox.connectMailbox(subject, "test-code", verifier), /must match/);
  assert.equal(writes, 0);
});

test("disconnected users cannot send, and never fall back to shared SMTP", async (t) => {
  t.mock.method(sequelize, "query", async () => []);
  await assert.rejects(mailbox.requireMailbox(subject), /Connect your Microsoft 365 mailbox/);
});

test("refreshes encrypted tokens and sends Graph mail as the verified user", async (t) => {
  let stored;
  const requests = [];
  t.mock.method(keycloakAccountProvisioner, "getIdentity", async () => ({ enabled: true, email: "sales@example.test" }));
  t.mock.method(sequelize, "transaction", async (callback) => callback({}));
  t.mock.method(sequelize, "query", async (sql, options) => {
    if (sql.startsWith("INSERT")) { stored = { mailbox: options.replacements.mailbox, encrypted_refresh_token: options.replacements.token }; return []; }
    if (sql.startsWith("SELECT")) return stored ? [stored] : [];
    if (sql.startsWith("UPDATE")) { stored.encrypted_refresh_token = options.replacements.token; return []; }
    throw new Error(`Unexpected SQL: ${sql}`);
  });
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push({ url: String(url), options });
    if (String(url).includes("/token")) return Response.json({ access_token: "access-test", refresh_token: "refresh-test" });
    if (String(url).includes("/me?")) return Response.json({ mail: "sales@example.test" });
    return new Response(null, { status: 202 });
  });
  await mailbox.connectMailbox(subject, "test-code", verifier);
  await mailbox.sendMicrosoftQuotation(subject, "pic@example.test", "Q-1", Buffer.from("%PDF-test"));
  const request = requests.find((item) => item.url.endsWith("/me/sendMail"));
  assert.ok(request);
  const message = JSON.parse(request.options.body);
  assert.equal(message.message.toRecipients[0].emailAddress.address, "pic@example.test");
  assert.equal(message.message.attachments[0].contentBytes, Buffer.from("%PDF-test").toString("base64"));
  assert.equal(message.saveToSentItems, true);
  assert.equal(message.message.from, undefined);
});

test("disconnect deletes only the current user's connection", async (t) => {
  let call;
  t.mock.method(sequelize, "query", async (sql, options) => { call = { sql, options }; return []; });
  await mailbox.disconnectMailbox(subject);
  assert.match(call.sql, /^DELETE .*WHERE user_id = :userId$/);
  assert.equal(call.options.replacements.userId, subject);
});

test("a token copied from another user cannot be decrypted", async (t) => {
  let stored;
  let tokenRequests = 0;
  t.mock.method(keycloakAccountProvisioner, "getIdentity", async () => ({ enabled: true, email: "sales@example.test" }));
  t.mock.method(sequelize, "transaction", async (callback) => callback({}));
  t.mock.method(sequelize, "query", async (sql, options) => {
    if (sql.startsWith("INSERT")) { stored = { mailbox: options.replacements.mailbox, encrypted_refresh_token: options.replacements.token }; return []; }
    if (sql.startsWith("SELECT")) return [stored];
    throw new Error("Unexpected database write");
  });
  t.mock.method(globalThis, "fetch", async (url) => {
    if (String(url).includes("/token")) { tokenRequests++; return Response.json({ access_token: "access-test", refresh_token: "refresh-test" }); }
    return Response.json({ mail: "sales@example.test" });
  });
  await mailbox.connectMailbox(subject, "test-code", verifier);
  await assert.rejects(mailbox.sendMicrosoftQuotation("different-user", "pic@example.test", "Q-1", Buffer.from("pdf")));
  assert.equal(tokenRequests, 1);
});

test("a rejected Graph send is surfaced without another mail request", async (t) => {
  let stored;
  const requests = [];
  t.mock.method(keycloakAccountProvisioner, "getIdentity", async () => ({ enabled: true, email: "sales@example.test" }));
  t.mock.method(sequelize, "transaction", async (callback) => callback({}));
  t.mock.method(sequelize, "query", async (sql, options) => {
    if (sql.startsWith("INSERT")) { stored = { mailbox: options.replacements.mailbox, encrypted_refresh_token: options.replacements.token }; return []; }
    if (sql.startsWith("SELECT")) return [stored];
    if (sql.startsWith("UPDATE")) return [];
    throw new Error("Unexpected query");
  });
  t.mock.method(globalThis, "fetch", async (url) => {
    requests.push(String(url));
    if (String(url).includes("/token")) return Response.json({ access_token: "access-test", refresh_token: "refresh-test" });
    if (String(url).includes("/me?")) return Response.json({ mail: "sales@example.test" });
    return new Response(null, { status: 403 });
  });
  await mailbox.connectMailbox(subject, "test-code", verifier);
  await assert.rejects(mailbox.sendMicrosoftQuotation(subject, "pic@example.test", "Q-1", Buffer.from("pdf")), /Microsoft could not send.*403/);
  assert.equal(requests.filter((url) => url.endsWith("/me/sendMail")).length, 1);
});

test("revoked refresh credentials are reported without attempting to send", async (t) => {
  let stored;
  let connecting = true;
  const requests = [];
  t.mock.method(keycloakAccountProvisioner, "getIdentity", async () => ({ enabled: true, email: "sales@example.test" }));
  t.mock.method(sequelize, "transaction", async (callback) => callback({}));
  t.mock.method(sequelize, "query", async (sql, options) => {
    if (sql.startsWith("INSERT")) { stored = { mailbox: options.replacements.mailbox, encrypted_refresh_token: options.replacements.token }; return []; }
    if (sql.startsWith("SELECT")) return [stored];
    throw new Error("Unexpected database write");
  });
  t.mock.method(globalThis, "fetch", async (url) => {
    requests.push(String(url));
    if (String(url).includes("/token")) return connecting ? Response.json({ access_token: "access-test", refresh_token: "refresh-test" }) : new Response(null, { status: 400 });
    return Response.json({ mail: "sales@example.test" });
  });
  await mailbox.connectMailbox(subject, "test-code", verifier);
  connecting = false;
  await assert.rejects(mailbox.sendMicrosoftQuotation(subject, "pic@example.test", "Q-1", Buffer.from("pdf")), /reconnect your mailbox/);
  assert.ok(!requests.some((url) => url.endsWith("/me/sendMail")));
});
