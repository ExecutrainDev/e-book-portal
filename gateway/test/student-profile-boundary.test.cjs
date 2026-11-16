const assert = require("node:assert/strict");
const test = require("node:test");
const { authorizeInternalBoundary } = require("../dist/middlewares/authorize-boundary.middleware.js");

function check(method, originalUrl, activeRole = "student") {
  let passed = false;
  let status;
  const req = { method, originalUrl, auth: { activeRole } };
  const res = { status(code) { status = code; return this; }, json() { return this; } };
  authorizeInternalBoundary(req, res, () => { passed = true; });
  return { passed, status };
}

test("Student may read own profile and submit password change only at the exact paths", () => {
  assert.deepEqual(check("GET", "/api/v1/internal/student-profile/me"), { passed: true, status: undefined });
  assert.deepEqual(check("POST", "/api/v1/internal/student-profile/me/password"), { passed: true, status: undefined });
  assert.deepEqual(check("GET", "/api/v1/internal/student-profile/me/password"), { passed: false, status: 403 });
  assert.deepEqual(check("POST", "/api/v1/internal/student-profile/other/password"), { passed: false, status: 403 });
});
