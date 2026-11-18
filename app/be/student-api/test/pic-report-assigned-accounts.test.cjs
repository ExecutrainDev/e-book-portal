const assert = require("node:assert/strict");
const test = require("node:test");
const express = require("express");

process.env.DB_HOST ??= "localhost";
process.env.DB_NAME ??= "mis_test";
process.env.DB_USER ??= "test";
process.env.DB_PASSWORD ??= "test";
process.env.GATEWAY_SHARED_SECRET ??= "gateway-test-secret";
process.env.SERVICE_SHARED_SECRET ??= "service-test-secret";

const { PicProfile, PicAccountAssignment } = require("../dist/database/models");
const { picDomainRouter } = require("../dist/modules/pics/pic-domain.route.js");

test("PIC service returns only active Account assignments for the authenticated PIC", async () => {
  const originalProfile = PicProfile.findOne;
  const originalAssignments = PicAccountAssignment.findAll;
  let profileFilter;
  let assignmentFilter;
  PicProfile.findOne = async options => { profileFilter = options.where; return { id: "pic-profile" }; };
  PicAccountAssignment.findAll = async options => {
    assignmentFilter = options.where;
    return [{ account_id: "account-a" }, { account_id: "account-a" }];
  };
  const app = express();
  app.use((req, _res, next) => { req.auth = { userId: "pic-subject", roles: ["pic"], activeRole: "pic" }; next(); });
  app.use("/pics", picDomainRouter);
  app.use((error, _req, res, _next) => res.status(error.statusCode ?? 500).json({ message: error.message }));
  const server = app.listen(0, "127.0.0.1");
  try {
    await new Promise(resolve => server.once("listening", resolve));
    const response = await fetch(`http://127.0.0.1:${server.address().port}/pics/me/assigned-accounts`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { accountIds: ["account-a"] });
    assert.deepEqual(profileFilter, { keycloak_subject: "pic-subject", status: "ACTIVE" });
    assert.deepEqual(assignmentFilter, { pic_profile_id: "pic-profile", ended_at: null });
  } finally {
    await new Promise(resolve => server.close(resolve));
    PicProfile.findOne = originalProfile;
    PicAccountAssignment.findAll = originalAssignments;
  }
});
