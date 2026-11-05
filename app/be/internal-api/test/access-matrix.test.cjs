const assert = require("node:assert/strict");
const test = require("node:test");

process.env.NODE_ENV = "test";
process.env.DB_HOST ??= "127.0.0.1";
process.env.DB_NAME ??= "mis-test";
process.env.DB_USER ??= "test";
process.env.DB_PASSWORD ??= "test";
process.env.GATEWAY_SHARED_SECRET ??= "gateway-test-secret";
process.env.SERVICE_SHARED_SECRET ??= "service-test-secret";

const { ACCESS_ACTIONS } = require("@mis/shared-types");
const { authorizeCapability } = require("../dist/middlewares/authorize-capability.middleware.js");
const { canRoleAccess } = require("../dist/modules/authorization/role-access-policy.service.js");

function invoke(middleware, auth, body = {}) {
  const req = { auth, body, query: {}, headers: { "x-active-role": "sales" } };
  const res = {
    statusCode: 200,
    body: undefined,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
  };
  let nextCalled = false;
  let nextError;
  const result = middleware(req, res, (error) => {
    if (error) nextError = error;
    else nextCalled = true;
  });
  return Promise.resolve(result).then(() => ({ req, res, nextCalled, nextError }));
}

test("code-owned role policy allows configured role/resource/action pairs", () => {
  assert.equal(canRoleAccess("sales", "ACCOUNT", ACCESS_ACTIONS.VIEW), true);
  assert.equal(canRoleAccess("admin", "COURSE", ACCESS_ACTIONS.EDIT), true);
  assert.equal(canRoleAccess("finance", "INDUSTRY", ACCESS_ACTIONS.VIEW), true);
});

test("unconfigured role/resource/action combinations are denied by default", () => {
  assert.equal(canRoleAccess("admin", "ACCOUNT", ACCESS_ACTIONS.DELETE), false);
  assert.equal(canRoleAccess("finance", "ACCOUNT", ACCESS_ACTIONS.VIEW), false);
});

test("unknown roles, resources, and actions are denied", () => {
  assert.equal(canRoleAccess("master_admin", "ACCOUNT", "VIEW"), false);
  assert.equal(canRoleAccess("sales", "UNKNOWN_RESOURCE", "VIEW"), false);
  assert.equal(canRoleAccess("sales", "ACCOUNT", "EXPORT"), false);
});

test("middleware uses req.auth.activeRole, not another role or client-selected role", async () => {
  const result = await invoke(
    authorizeCapability("ACCOUNT", ACCESS_ACTIONS.VIEW),
    { userId: "user-1", roles: ["sales", "trainer"], activeRole: "trainer" },
    { role: "sales" },
  );
  assert.equal(result.res.statusCode, 403);
  assert.equal(result.nextCalled, false);
});

test("middleware denies missing auth", async () => {
  const noAuth = await invoke(authorizeCapability("ACCOUNT", ACCESS_ACTIONS.VIEW), undefined);
  assert.equal(noAuth.res.statusCode, 403);
  assert.equal(noAuth.nextCalled, false);
});
