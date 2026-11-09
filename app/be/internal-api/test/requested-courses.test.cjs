const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");

process.env.NODE_ENV = "test";
process.env.GATEWAY_SHARED_SECRET ??= "gateway-test-secret";
process.env.SERVICE_SHARED_SECRET ??= "service-test-secret";
process.env.DB_HOST ??= "127.0.0.1";
process.env.DB_NAME ??= "mis-test";
process.env.DB_USER ??= "test";
process.env.DB_PASSWORD ??= "test";

const { Course, CourseCategory, RequestFormCourse } = require("../dist/database/models");
const { sequelize } = require("../dist/database/sequelize");
const auditTrail = require("../dist/modules/audit-trail/audit-trail.service");
const { coursesRouter } = require("../dist/modules/courses/courses.route");
const { requestFormsRouter } = require("../dist/modules/request-forms/request-forms.route");
const { errorHandler } = require("../dist/middlewares/error-handler.middleware");

const uuid = "8b292b3a-e218-4ac2-bfdc-1680d1492b56";
const proposedCourse = {
  courseId: null,
  proposedCourseName: "New Sales Course",
  amountStudent: 12,
  deliveryType: "PRIVATE",
  serviceType: "STANDARD",
  language: "Indonesia",
  roomRental: false,
  roomPc: null,
  roomServices: [],
  locationType: "INTERNAL",
  locationName: "",
  locationAddress: "",
  sessions: [{ date: "2026-11-20" }],
};

async function withApp(run, role = "sales") {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.auth = { userId: "test-user", activeRole: role, roles: [role] };
    next();
  });
  app.use("/request-forms", requestFormsRouter);
  app.use("/courses", coursesRouter);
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

test("Draft RF model accepts a proposed Course name without a Course ID", () => {
  assert.equal(RequestFormCourse.rawAttributes.course_id.allowNull, true);
  assert.equal(RequestFormCourse.rawAttributes.proposed_course_name.allowNull, true);
  assert.equal(Course.rawAttributes.course_code.allowNull, true);
  assert.equal(Course.rawAttributes.category_id.allowNull, true);
});

test("Other is rejected for Registration Forms and RFs linked to Quotation", async () => {
  await withApp(async (base) => {
    const draft = { accountId: uuid, picId: uuid, courses: [proposedCourse] };
    for (const input of [
      { ...draft, formType: "REGISTRATION" },
      { ...draft, formType: "REQUEST", quotationId: uuid },
      { ...draft, formType: "REQUEST", courses: [{ ...proposedCourse, proposedCourseName: "" }] },
    ]) {
      const response = await fetch(`${base}/request-forms`, {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input),
      });
      assert.equal(response.status, 400);
    }
  });
});

test("Admin completion activates an Unassigned Course without a client supplied status", async () => {
  let updated = null;
  const course = {
    id: uuid, course_code: null, category_id: null, name: "New Sales Course",
    duration_minutes: null, level: null, status: "UNASSIGNED",
    update: async (values) => { updated = values; Object.assign(course, values); },
    toJSON: () => ({ id: course.id, status: course.status, course_code: course.course_code }),
  };
  const body = { courseCode: "CRS-NEW", name: course.name, categoryId: uuid, durationDays: 2, level: "BEGINNER" };
  await withMocks([
    [sequelize, "transaction", async () => ({ LOCK: { UPDATE: "UPDATE" }, commit: async () => {}, rollback: async () => {} })],
    [CourseCategory, "findByPk", async () => ({ id: uuid })],
    [Course, "findByPk", async () => course],
    [Course, "findOne", async () => null],
    [auditTrail, "appendRequestAuditTrail", async () => {}],
  ], async () => withApp(async (base) => {
    const response = await fetch(`${base}/courses/${uuid}`, {
      method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
    });
    assert.equal(response.status, 200);
    assert.equal(updated.status, "ACTIVE");
    assert.equal(updated.course_code, "CRS-NEW");
    assert.equal(updated.duration_minutes, 960);
    assert.equal((await response.json()).item.status, "ACTIVE");
  }, "admin"));
});
