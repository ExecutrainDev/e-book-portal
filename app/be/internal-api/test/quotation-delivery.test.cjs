const assert = require("node:assert/strict");
const test = require("node:test");
const express = require("express");

process.env.NODE_ENV = "test";
for (const key of ["DB_HOST", "DB_NAME", "DB_USER", "DB_PASSWORD", "GATEWAY_SHARED_SECRET", "SERVICE_SHARED_SECRET",
  "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET", "MAIL_HOST", "MAIL_USERNAME", "MAIL_PASSWORD", "MAIL_FROM_ADDRESS"]) {
  process.env[key] = "delivery-test";
}

const { sequelize } = require("../dist/database/sequelize");
const models = require("../dist/database/models");
const { keycloakAccountProvisioner } = require("../dist/modules/accounts/keycloak-account-provisioner");
const { studentPicClient } = require("../dist/integrations/student-api/student-api.client");
const document = require("../dist/modules/quotations/quotation-document");
const cloudinary = require("cloudinary").v2;
const nodemailer = require("nodemailer");
const { quotationsRouter } = require("../dist/modules/quotations/quotations.route");

for (const [initialStatus, mode] of [["SEND_FAILED", "resend"], ["WAITING", "resend"], ["WAITING", "edit"], ["SEND_FAILED", "edit"], ["APPROVED", "edit"], ["CANCELLED", "edit"], ["WAITING", "edit-failure"], ["APPROVED", "resend-blocked"], ["CANCELLED", "resend-blocked"], ["WAITING", "approve"]]) {
  test(`${mode} records the original ${initialStatus} state even when update mutates the model`, async (t) => {
    const accountId = "10000000-0000-4000-8000-000000000001";
    const previousVersion = initialStatus === "SEND_FAILED" ? 0 : 1;
    const quote = {
      id: "quote-test", quotation_code: "QTN-TEST", account_id: accountId, pic_profile_id: "pic-test",
      created_by_subject: "sales-test", class_type: "PRIVATE", status: initialStatus,
      get: () => ({ email: "pic@example.test" }),
      update: async function (values) { Object.assign(this, values); },
    };
    const audits = [], documents = [];
    let emails = 0;
    t.mock.method(models.Quotation, "findOne", async () => quote);
    t.mock.method(models.Account, "findOne", async () => ({ name: "Test Account" }));
    t.mock.method(studentPicClient, "get", async () => ({ name: "Test PIC", email: "pic@example.test", status: "ACTIVE", assignments: [{ account_id: accountId, ended_at: null }] }));
    t.mock.method(models.Course, "findAll", async () => [{ id: "course-test", name: "Test Course", duration_minutes: 480 }]);
    t.mock.method(models.QuotationOrder, "findAll", async () => [{ course_id: "course-test", amount_student: 1, price: 100, location: "Test" }]);
    t.mock.method(models.QuotationOrder, "destroy", async () => 1);
    t.mock.method(models.QuotationOrder, "bulkCreate", async () => []);
    t.mock.method(models.QuotationDocument, "findAll", async () => previousVersion ? [{ version: previousVersion }] : []);
    t.mock.method(models.QuotationDocument, "create", async (row) => { documents.push(row); });
    t.mock.method(models.AuditTrail, "create", async (row) => { audits.push(row); });
    t.mock.method(sequelize, "transaction", async (run) => run({ LOCK: { UPDATE: "UPDATE" } }));
    // All external services are mocked: no real email, upload, PDF, or identity lookup.
    t.mock.method(keycloakAccountProvisioner, "getIdentity", async () => ({ firstName: "Sales", lastName: "Test" }));
    t.mock.method(document, "generateQuotationPdf", async () => Buffer.from("test pdf"));
    t.mock.method(cloudinary, "config", () => ({}));
    t.mock.method(cloudinary.uploader, "upload_stream", (_options, callback) => ({ end: () => callback(null, { public_id: "test", asset_id: "test" }) }));
    t.mock.method(nodemailer, "createTransport", () => ({ sendMail: async () => { if (mode === "edit-failure") throw new Error("SMTP unavailable"); emails += 1; } }));

    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => { req.auth = { userId: "sales-test", activeRole: "sales", roles: ["sales"] }; next(); });
    app.use(quotationsRouter);
    app.use((error, _req, res, _next) => res.status(error.statusCode ?? 500).json({ message: error.message }));
    const server = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    try {
      const isResend = mode.startsWith("resend");
      const response = await fetch(`http://127.0.0.1:${server.address().port}/quote-test${isResend ? "/resend" : mode === "approve" ? "/status" : ""}`, {
        method: isResend ? "POST" : mode === "approve" ? "PATCH" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: isResend ? undefined : JSON.stringify(mode === "approve" ? { status: "APPROVED" } : {
          quotationCode: "QTN-TEST", accountId: "10000000-0000-4000-8000-000000000001", picId: "10000000-0000-4000-8000-000000000002", classType: "PRIVATE",
          lines: [{ courseId: "10000000-0000-4000-8000-000000000003", amountStudent: 2, pricePerPax: 100, location: "Test" }],
        }),
      });
      const body = await response.json();
      if (mode === "edit-failure") {
        assert.equal(response.status, 500);
        assert.equal(quote.status, "REVISION");
        assert.equal(emails, 0);
        assert.equal(documents.length, 0);
        return;
      }
      if (mode === "resend-blocked") {
        assert.equal(response.status, 409);
        assert.equal(body.message, "Edit this quotation as a Revision before sending it again");
        assert.equal(quote.status, initialStatus);
        assert.equal(emails, 0);
        return;
      }
      assert.equal(response.status, 200, body.message);
      if (mode === "approve") {
        assert.equal(body.item.status, "APPROVED");
        assert.equal(emails, 0);
        assert.equal(documents.length, 0);
        assert.deepEqual(JSON.parse(audits[0].data_before), { status: "WAITING" });
        assert.deepEqual(JSON.parse(audits[0].data_after), { status: "APPROVED" });
        return;
      }
      assert.equal(body.item.status, "WAITING");
      assert.equal(emails, 1);
      assert.equal(documents[0].version, previousVersion + 1);
      const deliveryAudit = audits.find((row) => row.object_type === "QUOTATION_DELIVERY");
      assert.deepEqual(JSON.parse(deliveryAudit.data_before), { status: mode === "edit" ? "REVISION" : initialStatus, version: previousVersion });
      assert.deepEqual(JSON.parse(deliveryAudit.data_after), { status: "WAITING", version: previousVersion + 1 });
      if (mode === "edit") {
        const editAudit = audits.find((row) => row.object_type === "QUOTATION");
        assert.equal(JSON.parse(editAudit.data_before).status, initialStatus);
        assert.equal(JSON.parse(editAudit.data_before).lines[0].amountStudent, 1);
        assert.equal(JSON.parse(editAudit.data_after).lines[0].amountStudent, 2);
        assert.equal(JSON.parse(editAudit.data_after).status, "REVISION");
      }
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
}

test("Microsoft mode rejects creation before writing a quotation when mailbox is disconnected", async (t) => {
  const values = {
    QUOTATION_MAIL_MODE: "microsoft",
    MICROSOFT_TENANT_ID: "11111111-1111-4111-8111-111111111111",
    MICROSOFT_CLIENT_ID: "22222222-2222-4222-8222-222222222222",
    MICROSOFT_CLIENT_SECRET: "test-secret",
    MICROSOFT_REDIRECT_URI: "http://localhost:3100/sales/quotation",
    MICROSOFT_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
  };
  for (const [key, value] of Object.entries(values)) {
    const previous = process.env[key];
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
    process.env[key] = value;
  }
  let transactions = 0;
  t.mock.method(sequelize, "query", async () => []);
  t.mock.method(sequelize, "transaction", async () => { transactions++; throw new Error("Unexpected write"); });
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.auth = { userId: "sales-test", activeRole: "sales", roles: ["sales"] }; next(); });
  app.use(quotationsRouter);
  app.use((error, _req, res, _next) => res.status(error.statusCode ?? 500).json({ message: error.message }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
    });
    assert.equal(response.status, 409);
    assert.match((await response.json()).message, /Connect your Microsoft 365 mailbox/);
    assert.equal(transactions, 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
