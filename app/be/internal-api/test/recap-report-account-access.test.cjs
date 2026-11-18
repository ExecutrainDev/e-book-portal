const assert = require("node:assert/strict");
const test = require("node:test");
const express = require("express");

process.env.DB_HOST ??= "localhost";
process.env.DB_NAME ??= "mis_test";
process.env.DB_USER ??= "test";
process.env.DB_PASSWORD ??= "test";
process.env.GATEWAY_SHARED_SECRET ??= "gateway-test-secret";
process.env.SERVICE_SHARED_SECRET ??= "service-test-secret";

const { Training, Participant, TrainerParticipantAssessment } = require("../dist/database/models");
const { studentPicClient } = require("../dist/integrations/student-api/student-api.client.js");
const { assertPicReportAccess } = require("../dist/modules/trainers/recap-report/recap-report-access.js");
const { TRAINER_ASSESSMENT_CRITERIA, hasCompleteTrainerAssessments } = require("../dist/modules/trainers/recap-report/recap-report-readiness.js");
const { trainersRouter } = require("../dist/modules/trainers/trainers.route.js");

const pic = { userId: "pic-subject", roles: ["pic"], activeRole: "pic" };
const trainingId = "00000000-0000-4000-8000-000000000001";

test("PIC can access reports only for an active assigned Account", async () => {
  const original = studentPicClient.myAssignedAccountIds;
  const originalParticipants = Participant.findAll;
  const originalAssessments = TrainerParticipantAssessment.findAll;
  let receivedActor;
  studentPicClient.myAssignedAccountIds = async actor => {
    receivedActor = actor;
    return { accountIds: ["account-a"] };
  };
  Participant.findAll = async () => [{ id: "participant-a" }];
  TrainerParticipantAssessment.findAll = async () => [{ participant_id: "participant-a", scores: Object.fromEntries(TRAINER_ASSESSMENT_CRITERIA.map(key => [key, 3])) }];
  try {
    await assertPicReportAccess(pic, trainingId, "account-a", "COMPLETED");
    assert.equal(receivedActor.userId, "pic-subject");
    await assert.rejects(assertPicReportAccess(pic, trainingId, "account-b", "COMPLETED"), error => error.statusCode === 404);
    await assert.rejects(assertPicReportAccess(pic, trainingId, null, "COMPLETED"), error => error.statusCode === 404);
    await assert.rejects(assertPicReportAccess(pic, trainingId, "account-a", "ONGOING"), error => error.statusCode === 404);
    await assertPicReportAccess({ ...pic, activeRole: "admin", roles: ["admin"] }, trainingId, "account-b", "ONGOING");
  } finally {
    studentPicClient.myAssignedAccountIds = original;
    Participant.findAll = originalParticipants;
    TrainerParticipantAssessment.findAll = originalAssessments;
  }
});

test("PIC report requires all eight scores for every registered participant", async () => {
  const complete = Object.fromEntries(TRAINER_ASSESSMENT_CRITERIA.map(key => [key, 4]));
  assert.equal(hasCompleteTrainerAssessments(["a", "b"], [{ participant_id: "a", scores: complete }, { participant_id: "b", scores: complete }]), true);
  assert.equal(hasCompleteTrainerAssessments(["a", "b"], [{ participant_id: "a", scores: complete }]), false);
  assert.equal(hasCompleteTrainerAssessments(["a"], [{ participant_id: "a", scores: { ...complete, participation: 0 } }]), false);
  assert.equal(hasCompleteTrainerAssessments([], []), false);
});

test("assigned PIC cannot download until every participant has an assessment", async () => {
  const originalAssignments = studentPicClient.myAssignedAccountIds;
  const originalParticipants = Participant.findAll;
  const originalAssessments = TrainerParticipantAssessment.findAll;
  studentPicClient.myAssignedAccountIds = async () => ({ accountIds: ["account-a"] });
  Participant.findAll = async () => [{ id: "participant-a" }, { id: "participant-b" }];
  TrainerParticipantAssessment.findAll = async () => [{ participant_id: "participant-a", scores: Object.fromEntries(TRAINER_ASSESSMENT_CRITERIA.map(key => [key, 5])) }];
  try {
    await assert.rejects(assertPicReportAccess(pic, trainingId, "account-a", "COMPLETED"), error => error.statusCode === 409);
  } finally {
    studentPicClient.myAssignedAccountIds = originalAssignments;
    Participant.findAll = originalParticipants;
    TrainerParticipantAssessment.findAll = originalAssessments;
  }
});

test("both PIC report endpoints reject a training outside assigned Accounts", async () => {
  const originalFind = Training.findByPk;
  const originalAssignments = studentPicClient.myAssignedAccountIds;
  Training.findByPk = async () => ({ id: trainingId, account_id: "account-b" });
  studentPicClient.myAssignedAccountIds = async () => ({ accountIds: ["account-a"] });
  const app = express();
  app.use((req, _res, next) => { req.auth = pic; next(); });
  app.use("/trainers", trainersRouter);
  app.use((error, _req, res, _next) => res.status(error.statusCode ?? 500).json({ message: error.message }));
  const server = app.listen(0, "127.0.0.1");
  try {
    await new Promise(resolve => server.once("listening", resolve));
    const base = `http://127.0.0.1:${server.address().port}/trainers/me/trainings/${trainingId}`;
    for (const path of ["recap-pdf", "recap-data"]) {
      const response = await fetch(`${base}/${path}`);
      assert.equal(response.status, 404, `${path} must hide another Account's report`);
    }
  } finally {
    await new Promise(resolve => server.close(resolve));
    Training.findByPk = originalFind;
    studentPicClient.myAssignedAccountIds = originalAssignments;
  }
});
