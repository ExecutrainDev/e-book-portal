const assert = require("node:assert/strict");
const test = require("node:test");
const nodemailer = require("nodemailer");

process.env.NODE_ENV = "test";
for (const key of [
  "DB_HOST", "DB_NAME", "DB_USER", "DB_PASSWORD",
  "GATEWAY_SHARED_SECRET", "SERVICE_SHARED_SECRET",
  "MAIL_HOST", "MAIL_USERNAME", "MAIL_PASSWORD", "MAIL_FROM_ADDRESS"
]) {
  process.env[key] = "email-test";
}

const { keycloakAccountProvisioner } = require("../dist/modules/accounts/keycloak-account-provisioner");
const { sendRequestFormSubmissionEmail } = require("../dist/modules/request-forms/request-form-email.service");

test("sendRequestFormSubmissionEmail sends email to all admin accounts for Request Form", async (t) => {
  const sentMessages = [];
  
  t.mock.method(keycloakAccountProvisioner, "listRoleMembers", async (role) => {
    assert.equal(role, "admin");
    return [
      { userId: "admin-1", username: "admin1", email: "admin1@executrain.co.id", enabled: true },
      { userId: "admin-2", username: "admin2", email: "admin2@executrain.co.id", enabled: true },
      { userId: "admin-3", username: "admin3", email: null, enabled: true },
    ];
  });

  t.mock.method(nodemailer, "createTransport", () => ({
    sendMail: async (mailOptions) => {
      sentMessages.push(mailOptions);
      return { messageId: "msg-123" };
    },
  }));

  const result = await sendRequestFormSubmissionEmail({
    formType: "REQUEST",
    requestFormNumber: "RF/2026/001",
    accountName: "PT Global Tech",
    trainingTitle: "Advanced Data Engineering",
    submittedAt: new Date("2026-11-09T10:00:00.000Z"),
    submittedBy: {
      name: "Rian Sales",
      email: "rian@executrain.co.id",
    },
  });

  assert.equal(result.sent, 2);
  assert.deepEqual(result.recipients, ["admin1@executrain.co.id", "admin2@executrain.co.id"]);
  assert.equal(sentMessages.length, 1);

  const mail = sentMessages[0];
  assert.deepEqual(mail.to, ["admin1@executrain.co.id", "admin2@executrain.co.id"]);
  assert.equal(mail.subject, "[ExecuTrain MIS] Request Form Baru Perlu Diproses - RF/2026/001");
  assert.match(mail.text, /Request Form/);
  assert.match(mail.text, /RF\/2026\/001/);
  assert.match(mail.text, /PT Global Tech/);
  assert.match(mail.text, /Advanced Data Engineering/);
  assert.match(mail.text, /Rian Sales/);
  assert.match(mail.html, /RF\/2026\/001/);
});

test("sendRequestFormSubmissionEmail formats Registration Form correctly", async (t) => {
  const sentMessages = [];

  t.mock.method(keycloakAccountProvisioner, "listRoleMembers", async () => [
    { userId: "admin-1", username: "admin1", email: "admin@executrain.co.id", enabled: true },
  ]);

  t.mock.method(nodemailer, "createTransport", () => ({
    sendMail: async (mailOptions) => {
      sentMessages.push(mailOptions);
      return { messageId: "msg-456" };
    },
  }));

  const result = await sendRequestFormSubmissionEmail({
    formType: "REGISTRATION",
    requestFormNumber: "REG/2026/088",
    accountName: "Bank Mandiri",
    trainingTitle: "Power BI Public Class",
    submittedAt: new Date("2026-11-09T10:00:00.000Z"),
    submittedBy: {
      name: "Sales Rep",
      email: "sales@executrain.co.id",
    },
  });

  assert.equal(result.sent, 1);
  const mail = sentMessages[0];
  assert.equal(mail.subject, "[ExecuTrain MIS] Registration Form Baru Perlu Diproses - REG/2026/088");
  assert.match(mail.text, /Registration Form/);
  assert.match(mail.text, /REG\/2026\/088/);
  assert.match(mail.text, /Bank Mandiri/);
  assert.match(mail.text, /Power BI Public Class/);
});

test("sendRequestFormSubmissionEmail handles errors gracefully without throwing", async (t) => {
  t.mock.method(keycloakAccountProvisioner, "listRoleMembers", async () => {
    throw new Error("Keycloak directory down");
  });

  const result = await sendRequestFormSubmissionEmail({
    formType: "REQUEST",
    requestFormNumber: "RF/2026/999",
    accountName: "PT Test",
    trainingTitle: "Test",
    submittedAt: new Date(),
  });

  assert.equal(result.sent, 0);
  assert.deepEqual(result.recipients, []);
});

