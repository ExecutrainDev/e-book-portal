const assert = require("node:assert/strict");
const test = require("node:test");
const Joi = require("joi");
const { rfRequestsPrePostTest, isTestOpen, publicQuestion, scoreAnswers, trainingHours, withinTrainingHours, shuffledQuestions } = require("../dist/modules/trainings/assessment-policy");

test("only the Level 2 RF instruction requires pre and post tests", () => {
  assert.equal(rfRequestsPrePostTest("Training Hours: 08:30\nPre & Post Test (Level 2 Evaluation): Yes"), true);
  assert.equal(rfRequestsPrePostTest("Ada Pre dan Post Test (Evaluasi Level 2): Yes"), true);
  assert.equal(rfRequestsPrePostTest("Pre-Training Assessment (Level 1 Evaluation): Yes"), false);
  assert.equal(rfRequestsPrePostTest(null), false);
});

test("participants see published questions only inside their schedule, without answer keys", () => {
  const opens = new Date("2026-11-13T08:00:00Z");
  const closes = new Date("2026-11-13T09:00:00Z");
  assert.equal(isTestOpen("DRAFT", opens, closes, new Date("2026-11-13T08:30:00Z")), false);
  assert.equal(isTestOpen("PUBLISHED", opens, closes, new Date("2026-11-13T08:00:00Z")), true);
  assert.equal(isTestOpen("PUBLISHED", opens, closes, closes), false);
  const question = { id: "q1", prompt: "Choose one", choices: ["A", "B"], correctChoiceIndex: 1, imagePublicId: "private" };
  assert.deepEqual(publicQuestion(question, "signed-url"), { id: "q1", prompt: "Choose one", choices: ["A", "B"], imageUrl: "signed-url" });
  assert.equal(scoreAnswers([question], { q1: "B" }), 100);
  assert.equal(scoreAnswers([question], { q1: "A" }), 0);
  assert.throws(() => scoreAnswers([{ ...question, correctChoiceIndex: undefined }], { q1: "B" }));
});

test("Training Hours use 24-hour WIB boundaries", () => {
  const hours = trainingHours("Training Hours: 08:30 - 17:00 WIB\nPre & Post Test (Level 2 Evaluation): Yes");
  assert.deepEqual(hours, { start: "08:30", end: "17:00" });
  assert.equal(withinTrainingHours(new Date("2026-11-13T01:30:00Z"), hours), true);
  assert.equal(withinTrainingHours(new Date("2026-11-13T10:00:00Z"), hours), true);
  assert.equal(withinTrainingHours(new Date("2026-11-13T01:00:00Z"), hours), false);
  assert.equal(trainingHours("Training Hours: 17:00 - 08:30 WIB"), null);
});

test("published schedules accept the ISO timestamps sent by the Trainer form", () => {
  const timestamp = new Date("2026-11-13T08:30:00+07:00").toISOString();
  assert.equal(Joi.string().isoDate().validate(timestamp, { convert: false }).error, undefined);
});

test("question and answer order stays stable for each participant and test", () => {
  const questions = Array.from({ length: 8 }, (_, index) => ({ id: `q${index}`, prompt: `Question ${index}`, choices: ["A", "B", "C", "D"], correctChoiceIndex: 2 }));
  const first = shuffledQuestions(questions, "pre-id", "student-1");
  assert.deepEqual(shuffledQuestions(questions, "pre-id", "student-1"), first);
  assert.notDeepEqual(shuffledQuestions(questions, "post-id", "student-1"), first);
  assert.notDeepEqual(shuffledQuestions(questions, "pre-id", "student-2"), first);
  assert.deepEqual(new Set(first.map(item => item.id)), new Set(questions.map(item => item.id)));
  assert.equal(scoreAnswers(first, Object.fromEntries(first.map(item => [item.id, "C"]))), 100);
});
