const assert = require("node:assert/strict");
const test = require("node:test");
const express = require("express");

process.env.NODE_ENV = "test";
process.env.GATEWAY_SHARED_SECRET ??= "gateway-test-secret";
process.env.SERVICE_SHARED_SECRET ??= "service-test-secret";
process.env.DB_HOST ??= "127.0.0.1";
process.env.DB_NAME ??= "mis-test";
process.env.DB_USER ??= "test";
process.env.DB_PASSWORD ??= "test";

const { Account, Course, Industry, Quotation, RequestForm, StudentMasterProfile, Training } = require("../dist/database/models");
const { sequelize } = require("../dist/database/sequelize");
const { studentPicClient } = require("../dist/integrations/student-api/student-api.client");
const { accountsRouter } = require("../dist/modules/accounts/accounts.route");
const { picManagementRouter } = require("../dist/modules/pic/pic-management.route");
const { quotationsRouter } = require("../dist/modules/quotations/quotations.route");
const { requestFormsRouter } = require("../dist/modules/request-forms/request-forms.route");
const { errorHandler } = require("../dist/middlewares/error-handler.middleware");

async function withSalesApp(run) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.auth = { userId: "sales-b", activeRole: "sales", roles: ["sales"] };
    next();
  });
  app.use("/accounts", accountsRouter);
  app.use("/pics", picManagementRouter);
  app.use("/quotations", quotationsRouter);
  app.use("/request-forms", requestFormsRouter);
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  try { await run(`http://127.0.0.1:${server.address().port}`); }
  finally { await new Promise((resolve) => server.close(resolve)); }
}

async function withMocks(mocks, run) {
  const originals = mocks.map(([object, key, replacement]) => {
    const original = object[key];
    object[key] = replacement;
    return [object, key, original];
  });
  try { await run(); }
  finally { for (const [object, key, original] of originals) object[key] = original; }
}

test("Sales B sees Sales A's Account and PIC even when the Account is inactive", async () => {
  const account = {
    id: "account-a", name: "Client A", account_type: "CORPORATE", personal_student_subject: null,
    toJSON: () => ({ id: "account-a", name: "Client A", status: "INACTIVE" }),
    get: (key) => typeof key === "object" ? { id: "account-a", name: "Client A", status: "INACTIVE", industry: { name: "Technology" } } : key === "salesAssignments" ? [{ sales_subject: "sales-a" }] : key === "industry" ? { name: "Technology", industry_code: "TECH" } : undefined,
  };
  let listOptions;
  const pic = { id: "pic-a", name: "PIC A", email: "pic@example.test", status: "ACTIVE", keycloak_subject: "pic-subject", assignments: [{ account_id: "account-a", ended_at: null }] };
  await withMocks([
    [Account, "findAndCountAll", async (options) => { listOptions = options; return { rows: [account], count: 1 }; }],
    [Account, "findAll", async () => [account]],
    [StudentMasterProfile, "findAll", async () => []],
    [Training, "findAll", async () => []],
    [studentPicClient, "list", async () => ({ items: [pic] })],
  ], async () => withSalesApp(async (base) => {
    const accounts = await fetch(`${base}/accounts`);
    assert.equal(accounts.status, 200);
    const accountResult = await accounts.json();
    assert.equal(accountResult.items[0].name, "Client A");
    assert.equal(accountResult.items[0].status, "INACTIVE");
    assert.equal("active_trainings" in accountResult.items[0], false);
    assert.ok(listOptions.include.every((join) => join.as !== "salesAssignments"));
    const pics = await fetch(`${base}/pics`);
    assert.equal(pics.status, 200);
    assert.equal((await pics.json()).items[0].name, "PIC A");
  }));
});

test("Sales B can choose Sales A's active Account for Quotation and Request Form while Sales A's documents stay private", async () => {
  const account = { id: "account-a", name: "Client A", account_code: "ACC-1", status: "ACTIVE" };
  let quotationAccountOptions;
  let requestAccountOptions;
  await withMocks([
    [Account, "findAll", async (options) => { assert.equal(options.where.status, "ACTIVE"); if (!quotationAccountOptions) quotationAccountOptions = options; else requestAccountOptions = options; return [account]; }],
    [Course, "findAll", async () => []],
    [Quotation, "findAll", async () => []],
    [Quotation, "findOne", async (options) => {
      assert.equal(options.where.created_by_subject, "sales-b");
      return null;
    }],
  ], async () => withSalesApp(async (base) => {
    const quotationOptions = await fetch(`${base}/quotations/options`);
    assert.equal(quotationOptions.status, 200);
    assert.equal((await quotationOptions.json()).accounts[0].name, "Client A");
    assert.equal(quotationAccountOptions.include, undefined);
    const requestOptions = await fetch(`${base}/request-forms/options?formType=REQUEST`);
    assert.equal(requestOptions.status, 200);
    assert.equal((await requestOptions.json()).accounts[0].name, "Client A");
    assert.equal(requestAccountOptions.include, undefined);
    const otherQuotation = await fetch(`${base}/quotations/quotation-a`);
    assert.equal(otherQuotation.status, 404);
  }));
});

test("Sales B cannot delete Sales A's Account if a Quotation references it", async () => {
  let destroyed = false;
  const account = { id: "account-a", account_code: "ACC-1", name: "Client A", destroy: async () => { destroyed = true; } };
  await withMocks([
    [sequelize, "transaction", async () => ({ LOCK: { UPDATE: "UPDATE" }, rollback: async () => {}, commit: async () => {} })],
    [Account, "findByPk", async () => account],
    [Training, "count", async () => 0],
    [Quotation, "count", async () => 1],
    [RequestForm, "count", async () => 0],
  ], async () => withSalesApp(async (base) => {
    const response = await fetch(`${base}/accounts/account-a`, { method: "DELETE" });
    assert.equal(response.status, 409);
    assert.match((await response.json()).message, /Quotation/);
    assert.equal(destroyed, false);
  }));
});

test("Sales B can edit Sales A's Account without changing its historical Sales assignment", async () => {
  let updated = false;
  const account = {
    id: "account-a", name: "Client A", industry_id: "industry-a", account_type: "CORPORATE", status: "ACTIVE",
    update: async () => { updated = true; },
    toJSON: () => ({ id: "account-a", name: "Client A", status: "ACTIVE" }),
  };
  await withMocks([
    [sequelize, "transaction", async () => ({ LOCK: { UPDATE: "UPDATE" }, rollback: async () => {}, commit: async () => {} })],
    [Account, "findByPk", async () => account],
    [Industry, "findByPk", async () => ({ id: "industry-a", industry_code: "TECH", status: "ACTIVE" })],
  ], async () => withSalesApp(async (base) => {
    const response = await fetch(`${base}/accounts/account-a`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Client A", industryId: "industry-a", status: "ACTIVE" }),
    });
    assert.equal(response.status, 200);
    assert.equal(updated, true);
    assert.equal((await response.json()).item.name, "Client A");
  }));
});

test("Sales B cannot delete Sales A's PIC if a Request Form references it", async () => {
  const profile = { id: "pic-a", keycloak_subject: "pic-subject", name: "PIC A", status: "ACTIVE", assignments: [{ account_id: "account-a", ended_at: null }] };
  await withMocks([
    [studentPicClient, "get", async () => profile],
    [Account, "findOne", async () => ({ get: () => ({ id: "account-a", name: "Client A", status: "ACTIVE", industry: null }) })],
    [Quotation, "count", async () => 0],
    [RequestForm, "count", async () => 1],
  ], async () => withSalesApp(async (base) => {
    const response = await fetch(`${base}/pics/pic-a`, { method: "DELETE" });
    assert.equal(response.status, 409);
    assert.match((await response.json()).message, /Request Form/);
  }));
});
