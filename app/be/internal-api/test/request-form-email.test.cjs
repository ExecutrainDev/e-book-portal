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
const { NotificationTemplate } = require("../dist/database/models");
const salesMailbox = require("../dist/modules/quotations/sales-mailbox.service");
const { sequelize } = require("../dist/database/sequelize");
const { sendRequestFormUpdateEmail } = require("../dist/modules/request-forms/request-form-email.service");

let threadRows = [];
const threadWrites = [];
const { sendRequestFormSubmissionEmail } = require("../dist/modules/request-forms/request-form-email.service");
const {
  parseRecipients,
  validateTemplateText,
} = require("../dist/modules/notifications/notification-template.service");

const TEMPLATE = {
  is_active: true,
  subject_email: "[ExecuTrain MIS] {{form_type}} Baru Perlu Diproses - {{request_form_number}}",
  content: "Form {{request_form_number}} dari {{account_name}} <b>{{training_title}}</b> oleh {{submitted_by}}\n{{request_form_url}}",
  to_recipients: [
    { type: "ROLE", value: "admin" },
    { type: "ROLE", value: "finance" },
    { type: "GROUP", label: "Trainer SDA", value: "trainersda@example.com" },
    { type: "EMAIL", value: "joni@example.com" },
  ],
  cc_recipients: [{ type: "ROLE", value: "management" }],
};

const PAYLOAD = {
  requestFormId: "11111111-2222-3333-4444-555555555555",
  formType: "REQUEST",
  requestFormNumber: "RF/2026/001",
  accountName: "PT Global Tech",
  trainingTitle: "Advanced Data Engineering",
  submittedAt: new Date("2026-11-09T10:00:00.000Z"),
  submittedBy: { name: "Rian Sales", email: "rian@executrain.co.id" },
};

function mockDirectory(t) {
  t.mock.method(sequelize, "query", async (sql, options) => {
    if (/^\s*SELECT/i.test(sql)) return threadRows;
    threadWrites.push(options.replacements);
    return [];
  });
  const members = {
    admin: [
      { userId: "a1", username: "a1", email: "Admin1@executrain.co.id", enabled: true },
      { userId: "a2", username: "a2", email: null, enabled: true },
    ],
    finance: [
      { userId: "f1", username: "f1", email: "finance@executrain.co.id", enabled: true },
      { userId: "f2", username: "f2", email: "admin1@executrain.co.id", enabled: true },
    ],
    management: [
      { userId: "m1", username: "m1", email: "boss@executrain.co.id", enabled: true },
      { userId: "m2", username: "m2", email: "finance@executrain.co.id", enabled: true },
    ],
  };
  t.mock.method(keycloakAccountProvisioner, "listRoleMembers", async (role) => members[role] ?? []);
}

function mockTransport(t, sent) {
  t.mock.method(nodemailer, "createTransport", () => ({
    sendMail: async (options) => {
      sent.push(options);
      return { messageId: "msg" };
    },
  }));
}

test("sends to template recipients with management in CC and a detail link", async (t) => {
  process.env.QUOTATION_MAIL_MODE = "smtp";
  t.after(() => { delete process.env.QUOTATION_MAIL_MODE; });
  const sent = [];
  t.mock.method(NotificationTemplate, "findOne", async () => TEMPLATE);
  mockDirectory(t);
  mockTransport(t, sent);

  const result = await sendRequestFormSubmissionEmail(PAYLOAD);

  assert.equal(sent.length, 1);
  const mail = sent[0];
  assert.deepEqual([...mail.to].sort(), [
    "admin1@executrain.co.id",
    "finance@executrain.co.id",
    "joni@example.com",
    "trainersda@example.com",
  ]);
  assert.deepEqual(mail.cc, ["boss@executrain.co.id"]);
  assert.equal(result.sent, 4);
  assert.equal(mail.subject, "[ExecuTrain MIS] Request Form Baru Perlu Diproses - RF/2026/001");
  const url = "http://localhost:3100/admin/trainings?tab=requested&requestFormId=11111111-2222-3333-4444-555555555555";
  assert.ok(mail.text.includes(url));
  assert.ok(mail.html.includes(`href="${url.replace(/&/g, "&amp;")}"`));
  assert.ok(mail.html.includes("&lt;b&gt;Advanced Data Engineering&lt;/b&gt;"));
});

test("in microsoft mode the email is sent from the submitting sales mailbox, not shared SMTP", async (t) => {
  process.env.QUOTATION_MAIL_MODE = "microsoft";
  t.after(() => { delete process.env.QUOTATION_MAIL_MODE; });
  threadWrites.length = 0;
  const smtp = [];
  const graph = [];
  t.mock.method(NotificationTemplate, "findOne", async () => TEMPLATE);
  mockDirectory(t);
  mockTransport(t, smtp);
  t.mock.method(salesMailbox, "sendMicrosoftMail", async (userId, message) => {
    graph.push({ userId, message });
    return { internetMessageId: "<orig@mail>", conversationId: "conv-1" };
  });

  const result = await sendRequestFormSubmissionEmail({ ...PAYLOAD, senderUserId: "sales-1" });

  assert.equal(threadWrites.length, 1);
  assert.equal(threadWrites[0].internetMessageId, "<orig@mail>");
  assert.equal(threadWrites[0].senderUserId, "sales-1");
  assert.equal(smtp.length, 0);
  assert.equal(graph.length, 1);
  assert.equal(graph[0].userId, "sales-1");
  assert.deepEqual(graph[0].message.cc, ["boss@executrain.co.id"]);
  assert.equal(graph[0].message.to.length, 4);
  assert.ok(graph[0].message.html.includes("requestFormId=11111111"));
  assert.equal(result.sent, 4);
});

test("a change replies on the original thread from the original sender's mailbox", async (t) => {
  process.env.QUOTATION_MAIL_MODE = "microsoft";
  threadRows = [{ sender_user_id: "sales-1", internet_message_id: "<orig@mail>" }];
  t.after(() => { delete process.env.QUOTATION_MAIL_MODE; threadRows = []; });
  const replies = [];
  t.mock.method(NotificationTemplate, "findOne", async () => ({ ...TEMPLATE, content: "{{update_title}} oleh {{updated_by}}\n{{update_detail}}\n{{request_form_url}}" }));
  mockDirectory(t);
  t.mock.method(salesMailbox, "replyAllMicrosoftMail", async (userId, messageId, html) => { replies.push({ userId, messageId, html }); });

  const result = await sendRequestFormUpdateEmail({
    requestFormId: PAYLOAD.requestFormId, event: "RETURNED", formType: "REQUEST", requestFormNumber: "RF/2026/001",
    accountName: "PT Global Tech", trainingTitle: "X", updatedBy: "Admin Budi", note: "Harga salah",
  });

  assert.equal(result.sent, 1);
  assert.equal(replies.length, 1);
  assert.equal(replies[0].userId, "sales-1");
  assert.equal(replies[0].messageId, "<orig@mail>");
  assert.ok(replies[0].html.includes("dikembalikan untuk revisi oleh Admin Budi"));
  assert.ok(replies[0].html.includes("Harga salah"));
});

test("a resubmitted form replies instead of sending a new email", async (t) => {
  process.env.QUOTATION_MAIL_MODE = "microsoft";
  threadRows = [{ sender_user_id: "sales-1", internet_message_id: "<orig@mail>" }];
  t.after(() => { delete process.env.QUOTATION_MAIL_MODE; threadRows = []; });
  const replies = [];
  const fresh = [];
  t.mock.method(NotificationTemplate, "findOne", async () => TEMPLATE);
  mockDirectory(t);
  t.mock.method(salesMailbox, "replyAllMicrosoftMail", async (userId, messageId) => { replies.push({ userId, messageId }); });
  t.mock.method(salesMailbox, "sendMicrosoftMail", async () => { fresh.push(1); return null; });

  await sendRequestFormSubmissionEmail({ ...PAYLOAD, senderUserId: "sales-1" });

  assert.equal(replies.length, 1);
  assert.equal(fresh.length, 0);
});

test("update is skipped when no earlier email exists", async (t) => {
  threadRows = [];
  t.mock.method(NotificationTemplate, "findOne", async () => TEMPLATE);
  mockDirectory(t);
  const result = await sendRequestFormUpdateEmail({
    requestFormId: PAYLOAD.requestFormId, event: "APPROVED", formType: "REQUEST", requestFormNumber: "RF/2026/001",
    accountName: "A", trainingTitle: "T", updatedBy: "Admin",
  });
  assert.equal(result.sent, 0);
});

test("does not send when the template is inactive or missing", async (t) => {
  const sent = [];
  mockDirectory(t);
  mockTransport(t, sent);

  const inactive = t.mock.method(NotificationTemplate, "findOne", async () => ({ ...TEMPLATE, is_active: false }));
  assert.equal((await sendRequestFormSubmissionEmail(PAYLOAD)).sent, 0);
  inactive.mock.restore();

  t.mock.method(NotificationTemplate, "findOne", async () => null);
  assert.equal((await sendRequestFormSubmissionEmail(PAYLOAD)).sent, 0);
  assert.equal(sent.length, 0);
});

test("handles errors gracefully without throwing", async (t) => {
  mockDirectory(t);
  t.mock.method(NotificationTemplate, "findOne", async () => {
    throw new Error("db down");
  });
  const result = await sendRequestFormSubmissionEmail(PAYLOAD);
  assert.equal(result.sent, 0);
});

test("parseRecipients validates and de-duplicates entries", () => {
  assert.deepEqual(
    parseRecipients(
      [
        { type: "ROLE", value: "Admin" },
        { type: "ROLE", value: "admin" },
        { type: "GROUP", value: "Group@Example.com", label: " Trainer SDA " },
      ],
      "To"
    ),
    [
      { type: "ROLE", value: "admin" },
      { type: "GROUP", value: "group@example.com", label: "Trainer SDA" },
    ]
  );
  assert.throws(() => parseRecipients([{ type: "ROLE", value: "root" }], "To"), /unknown role/);
  assert.throws(() => parseRecipients([{ type: "EMAIL", value: "not-an-email" }], "To"), /invalid email/);
  assert.throws(() => parseRecipients("x", "To"), /must be a list/);
});

test("validateTemplateText requires the detail link and rejects unknown variables", () => {
  assert.doesNotThrow(() => validateTemplateText("REQUEST_FORM_SUBMITTED", "S {{form_type}}", "Link {{request_form_url}}"));
  assert.throws(() => validateTemplateText("REQUEST_FORM_SUBMITTED", "S", "no link"), /request_form_url/);
  assert.throws(() => validateTemplateText("REQUEST_FORM_SUBMITTED", "S {{nope}}", "{{request_form_url}}"), /Unknown variable/);
});
