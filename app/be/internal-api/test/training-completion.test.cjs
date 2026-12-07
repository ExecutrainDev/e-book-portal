const assert = require("node:assert/strict");
const test = require("node:test");
const { scheduledStatus, rfCompletionReady, participantEligibility, multiplyPrice } = require("../dist/modules/trainings/training-completion.policy");
const sessions = [
  { id: "friday", starts_at: "2026-11-13T09:00:00+07:00", ends_at: "2026-11-13T16:00:00+07:00" },
  { id: "monday", starts_at: "2026-11-16T09:00:00+07:00", ends_at: "2026-11-16T16:00:00+07:00" },
];
test("status follows first start and last end, including weekend gaps and restart catch-up", () => {
  assert.equal(scheduledStatus("SCHEDULED", sessions, new Date("2026-11-13T08:59:59+07:00")), "SCHEDULED");
  assert.equal(scheduledStatus("SCHEDULED", sessions, new Date(sessions[0].starts_at)), "ONGOING");
  assert.equal(scheduledStatus("ONGOING", sessions, new Date("2026-11-15T12:00:00+07:00")), "ONGOING");
  assert.equal(scheduledStatus("ONGOING", sessions, new Date("2026-11-16T15:59:59+07:00")), "ONGOING");
  assert.equal(scheduledStatus("ONGOING", sessions, new Date(sessions[1].ends_at)), "COMPLETED");
  assert.equal(scheduledStatus("SCHEDULED", sessions, new Date("2026-11-20")), "COMPLETED");
  assert.equal(scheduledStatus("CANCELLED", sessions, new Date("2026-11-20")), "CANCELLED");
  assert.equal(scheduledStatus("SCHEDULED", [], new Date("2026-11-20")), "SCHEDULED");
  assert.equal(scheduledStatus("SCHEDULED", [{ ...sessions[0], ends_at: "invalid" }], new Date("2026-11-20")), "SCHEDULED");
});
test("RF requires complete allocation and every batch completed, with valid past sessions", () => {
  const course = { course_id: "course", amount_student: 20, allocated_student: 20 };
  const batches = [16, 4].map(expected_students => ({ course_id: "course", expected_students, status: "COMPLETED", sessions }));
  const now = new Date("2026-11-17");
  assert.equal(rfCompletionReady("APPROVED", [course], batches, now), true);
  assert.equal(rfCompletionReady("WAITING", [course], batches, now), false);
  assert.equal(rfCompletionReady("APPROVED", [{ ...course, allocated_student: 16 }], batches, now), false);
  assert.equal(rfCompletionReady("APPROVED", [course], [batches[0]], now), false);
  for (const status of ["SCHEDULED", "ONGOING", "CANCELLED"]) assert.equal(rfCompletionReady("APPROVED", [course], [batches[0], { ...batches[1], status }], now), false);
  assert.equal(rfCompletionReady("APPROVED", [course], batches, new Date("2026-11-15")), false);
  assert.equal(rfCompletionReady("APPROVED", [course], [{ ...batches[0], sessions: [] }, batches[1]], now), false);
});
test("participant graduation requires at least 75% attendance and submitted student evaluation", () => {
  const attendance = sessions.map(s => ({ session_id: s.id, status: "PRESENT" }));
  const questions = [{ id: "q", prompt: "Question", choices: ["A", "B"] }];
  const assessments = [{ id: "pre1", kind: "PRE_TEST", questions }, { id: "pre2", kind: "PRE_TEST", questions }, { id: "post", kind: "POST_TEST", questions }];
  const check = (ready, a, tests, submitted) => participantEligibility(ready, sessions.map(s => s.id), a, tests, submitted);
  assert.equal(check(true, attendance, assessments, ["pre1", "pre2", "post"]).eligible, true);
  assert.equal(participantEligibility(true, sessions.map(s => s.id), attendance, assessments, ["pre1", "pre2", "post"], true, false).eligible, false);
  assert.match(participantEligibility(true, sessions.map(s => s.id), attendance, assessments, ["pre1", "pre2", "post"], true, false).reasons.join(" "), /Student evaluation/);
  assert.equal(check(false, attendance, assessments, ["pre1", "pre2", "post"]).eligible, true);
  assert.equal(check(true, [attendance[0]], assessments, ["pre1", "pre2", "post"]).eligible, false);
  assert.equal(check(true, [{ ...attendance[0], status: "LATE" }, attendance[1]], assessments, ["pre1", "pre2", "post"]).eligible, true);
  assert.equal(check(true, [{ ...attendance[0], status: "EXCUSED" }, attendance[1]], assessments, ["pre1", "pre2", "post"]).eligible, false);
  assert.equal(check(true, [], assessments, ["pre1", "pre2", "post"]).eligible, false);
  assert.equal(check(true, attendance, assessments, ["pre1", "post"]).eligible, true);
  assert.equal(check(true, attendance, [], []).eligible, true);
  assert.equal(check(true, attendance, [assessments[0]], ["pre1"]).eligible, true);
  assert.equal(participantEligibility(true, sessions.map(s => s.id), attendance, [], [], false).eligible, true);
  assert.equal(participantEligibility(true, sessions.map(s => s.id), [], [], [], false).eligible, false);
  assert.equal(check(true, [attendance[0], attendance[0]], assessments, ["pre1", "pre2", "post"]).eligible, false);
});
test("invoice arithmetic preserves DECIMAL precision and rejects overflow", () => {
  assert.equal(multiplyPrice("123.4567", 4), "493.8268");
  assert.equal(multiplyPrice("0.1", 3), "0.3000");
  assert.equal(multiplyPrice("900719925474099.0001", 1), "900719925474099.0001");
  assert.throws(() => multiplyPrice("999999999999999.9999", 2));
  for (const price of ["-1", "NaN", "1e5", "0.00001"]) assert.throws(() => multiplyPrice(price, 1));
});
