const assert = require("node:assert/strict");
const test = require("node:test");
const express = require("express");
process.env.NODE_ENV = "test";
process.env.DB_HOST ??= "127.0.0.1"; process.env.DB_NAME ??= "test"; process.env.DB_USER ??= "test"; process.env.DB_PASSWORD ??= "test";
process.env.GATEWAY_SHARED_SECRET ??= "test"; process.env.SERVICE_SHARED_SECRET ??= "test";
const { certificatesRouter } = require("../dist/modules/certificates/certificates.route");
const { requestFormReviewRouter } = require("../dist/modules/request-forms/request-forms.route");
const { Training } = require("../dist/database/models");
const { formatCertificateSerial } = require("../dist/modules/certificates/certificates.service");

async function server(run) {
  const app = express(); app.use(express.json());
  app.use((req, _res, next) => { const role = req.header("test-role"); if (role) req.auth = { userId: "test", roles: [role], activeRole: role }; next(); });
  app.use("/certificates", certificatesRouter); app.use("/review", requestFormReviewRouter);
  app.use((error, _req, res, _next) => res.status(error.statusCode ?? 500).json({ message: error.message }));
  const http = app.listen(0, "127.0.0.1"); await new Promise(resolve => http.once("listening", resolve));
  try { await run(`http://127.0.0.1:${http.address().port}`); } finally { await new Promise(resolve => http.close(resolve)); }
}
test("certificate operations require Admin, including reads and generation", async () => {
  await server(async base => {
    for (const role of [undefined, "sales", "trainer", "student", "finance"]) {
      for (const [method, path] of [["GET", ""], ["POST", "/generate"], ["POST", "/templates"], ["POST", "/aliases"], ["DELETE", "/aliases/00000000-0000-4000-8000-000000000001"]]) {
        const response = await fetch(`${base}/certificates${path}`, { method, headers: role ? { "test-role": role } : {} });
        assert.equal(response.status, 403, `${role}: ${method} ${path}`);
      }
    }
    assert.equal((await fetch(`${base}/certificates/trainings/not-a-uuid`, { headers: { "test-role": "admin" } })).status, 400);
  });
});
test("old cancellation endpoint always refuses approved Training without mutation", async () => {
  const original = Training.findByPk;
  let mutations = 0;
  try {
    await server(async base => {
      for (const status of ["SCHEDULED", "ONGOING", "COMPLETED"]) {
        Training.findByPk = async () => ({ id: "training", status, update: async () => { mutations++; } });
        const response = await fetch(`${base}/review/trainings/00000000-0000-4000-8000-000000000001/cancel`, { method: "PATCH", headers: { "test-role": "admin" } });
        assert.equal(response.status, 409);
        assert.match((await response.json()).message, /Approved Training cannot be cancelled/);
      }
    });
    assert.equal(mutations, 0);
  } finally { Training.findByPk = original; }
});
test("serial formatting uses Jakarta date and never truncates a growing sequence", () => {
  assert.equal(formatCertificateSerial("CERT-{YYYY}-{MM}-{seq4}", new Date("2026-12-31T18:00:00Z"), "10000"), "CERT-2027-01-10000");
  assert.throws(() => formatCertificateSerial("CERT-{YYYY}", new Date(), "1"), /Serial format/);
  assert.throws(() => formatCertificateSerial("{unknown}-{seq4}", new Date(), "1"), /Serial format/);
});
