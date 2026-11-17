const assert = require("node:assert/strict");
const test = require("node:test");
const { summarizeTrainingTests } = require("../dist/modules/trainers/training-test-monitor");

test("Trainer monitoring uses saved submissions and preserves zero and negative gains", () => {
  const assessments = [
    { id: "pre", kind: "PRE_TEST", status: "PUBLISHED" },
    { id: "post", kind: "POST_TEST", status: "PUBLISHED" },
  ];
  const submissions = [
    { assessment_id: "pre", participant_id: "student-1", score: 80 },
    { assessment_id: "post", participant_id: "student-1", score: 60 },
    { assessment_id: "pre", participant_id: "student-2", score: 0 },
    { assessment_id: "post", participant_id: "student-2", score: 0 },
    { assessment_id: "pre", participant_id: "student-3", score: 100 },
  ];
  const result = summarizeTrainingTests(["student-1", "student-2", "student-3"], assessments, submissions);
  assert.deepEqual(result.byParticipant.get("student-1"), {
    preTest: "Taken: 80/100", postTest: "Taken: 60/100", knowledgeGain: "-20", gainType: "moderate",
  });
  assert.deepEqual(result.byParticipant.get("student-2"), {
    preTest: "Taken: 0/100", postTest: "Taken: 0/100", knowledgeGain: "0", gainType: "moderate",
  });
  assert.equal(result.byParticipant.get("student-3").postTest, "Not Taken");
  assert.deepEqual([result.preTestCount, result.postTestCount, result.averagePreTest, result.averagePostTest, result.averageGain], [3, 2, 60, 30, -10]);
});

test("Missing submissions and unpublished tests do not count as completed", () => {
  const result = summarizeTrainingTests(["student-1"], [
    { id: "pre", kind: "PRE_TEST", status: "PUBLISHED" },
    { id: "post", kind: "POST_TEST", status: "DRAFT" },
  ], [{ assessment_id: "pre", participant_id: "student-1", score: null }]);
  assert.equal(result.byParticipant.get("student-1").preTest, "Taken");
  assert.equal(result.byParticipant.get("student-1").postTest, "-");
  assert.equal(result.preTestCount, 1);
  assert.equal(result.postTestCount, 0);
  assert.equal(result.averageGain, null);
});
