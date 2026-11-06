const assert = require("node:assert/strict");
const test = require("node:test");
const { backfill, historicalSource } = require("../scripts/backfill-keycloak-account-source.cjs");

test("historical source prioritizes PIC and Student roles", () => {
  assert.equal(historicalSource([{ name: "sales" }, { name: "pic" }]), "AUTOMATIC");
  assert.equal(historicalSource([{ name: "student" }]), "AUTOMATIC");
  assert.equal(historicalSource([{ name: "trainer" }]), "MANUAL");
});

test("backfill previews and updates only untagged human accounts while preserving other attributes", async () => {
  const users = {
    pic: { id: "pic", username: "pic-user", attributes: { department: ["Sales"] } },
    admin: { id: "admin", username: "admin-user", attributes: {} },
    existing: { id: "existing", username: "old-user", attributes: { mis_account_source: ["AUTOMATIC"] } },
    service: { id: "service", username: "service-account-mis-client", serviceAccountClientId: "mis-client" },
  };
  const updates = [];
  const fetchImpl = async (url, options = {}) => {
    const path = new URL(String(url)).pathname;
    if (path.endsWith("/protocol/openid-connect/token")) return Response.json({ access_token: "token" });
    if (path.endsWith("/users")) return Response.json(Object.values(users).map(({ id }) => ({ id })));
    const userId = path.match(/\/users\/([^/]+)/)?.[1];
    if (options.method === "PUT") {
      updates.push({ id: userId, body: JSON.parse(options.body) });
      return new Response(null, { status: 204 });
    }
    if (path.endsWith("/role-mappings/realm/composite")) {
      return Response.json(userId === "pic" ? [{ name: "sales" }, { name: "pic" }] : [{ name: "admin" }]);
    }
    if (userId && users[userId]) return Response.json(users[userId]);
    throw new Error(`Unexpected Keycloak call: ${url}`);
  };
  const config = { baseUrl: "http://keycloak:8080", realm: "mis-student-portal", clientId: "mis-account-provisioner", clientSecret: "secret", fetchImpl };
  const preview = await backfill(config);
  assert.deepEqual(preview, { scanned: 4, existing: 1, serviceAccounts: 1, automatic: 1, manual: 1, updated: 0 });
  assert.equal(updates.length, 0);
  const applied = await backfill({ ...config, apply: true });
  assert.equal(applied.updated, 2);
  assert.deepEqual(updates.map(({ id, body }) => [id, body.attributes]), [
    ["pic", { department: ["Sales"], mis_account_source: ["AUTOMATIC"] }],
    ["admin", { mis_account_source: ["MANUAL"] }],
  ]);
});
