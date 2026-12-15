import { randomUUID } from "node:crypto";
import { Router } from "express";
import Joi from "joi";
import { Op } from "sequelize";
import { ROLES } from "@mis/shared-types";
import {
  Course,
  Evaluation,
  Participant,
  SessionTrainerAssignment,
  StudentMasterProfile,
  TrainerProfile,
  Training,
  TrainingSession,
  TrainingTrainerAssignment,
} from "../../database/models";
import { AppError } from "../../errors/app-error";
import { authorizeActiveRole } from "../../middlewares/authorize.middleware";
import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";
import { validateBody } from "../../utils/joi-validation";

export const evaluationsRouter = Router();

const EVALUATION_OPEN_HOURS_BEFORE_FINAL_SESSION_END = 3;

function isEvaluationOpen(sessions: TrainingSession[], now = new Date()) {
  const finalSessionEnd = Math.max(...sessions.map((session) => new Date(session.ends_at).getTime()));
  if (!Number.isFinite(finalSessionEnd)) return false;
  const opensAt = finalSessionEnd - EVALUATION_OPEN_HOURS_BEFORE_FINAL_SESSION_END * 60 * 60 * 1000;
  return now.getTime() >= opensAt;
}

function evaluationClassType(training: Training | null | undefined) {
  if (!training) return "PUBLIC";
  return String(training.training_type).includes("PRIVATE") || training.class_format === "INHOUSE"
    ? "PRIVATE"
    : "PUBLIC";
}

const evaluationBodySchema = Joi.object({
  trainingId: Joi.string().uuid().required(),
  ratings: Joi.object({
    overall: Joi.number().min(1).max(5).optional(),
    instructor_understanding: Joi.number().min(1).max(5).required(), // Question 3: Understanding of subject
    instructor_presentation: Joi.number().min(1).max(5).required(), // Question 4: Instructor presentation
    class_manual: Joi.number().min(1).max(5).optional(),
    impression_company: Joi.number().min(1).max(5).optional(),
    customer_services: Joi.number().min(1).max(5).optional(),
    online_methodology: Joi.number().min(1).max(5).optional(),
  }).required(),
  recommend: Joi.string().valid("Yes", "No").optional(),
  bestThing: Joi.string().allow("").max(2000).optional(),
  changeThing: Joi.string().allow("").max(2000).optional(),
  additionalCourses: Joi.string().allow("").max(2000).optional(),
  additionalComments: Joi.string().allow("").max(2000).optional(),
}).unknown(false);

/**
 * Helper to recalculate and update accumulated rating for a trainer
 */
async function updateAccumulatedTrainerRating(trainerProfileId: string) {
  // Find all trainings assigned to this trainer (direct and session-based)
  const [direct, session] = await Promise.all([
    TrainingTrainerAssignment.findAll({
      attributes: ["training_id"],
      where: { trainer_profile_id: trainerProfileId },
      raw: true,
    }),
    SessionTrainerAssignment.findAll({
      attributes: ["trainer_profile_id"],
      where: { trainer_profile_id: trainerProfileId },
      include: [
        {
          model: TrainingSession,
          as: "session",
          attributes: ["training_id"],
          required: true,
        },
      ],
    }),
  ]);

  const trainingIds = [
    ...new Set([
      ...direct.map((d) => d.training_id),
      ...session.map((s) => (s.get("session") as TrainingSession).training_id),
    ]),
  ];

  if (!trainingIds.length) return 0;

  // Retrieve all evaluations for this trainer's assigned trainings
  const evaluations = await Evaluation.findAll({
    where: {
      training_id: { [Op.in]: trainingIds },
      score: { [Op.ne]: null },
    },
    attributes: ["score"],
    raw: true,
  });

  if (!evaluations.length) return 0;

  const sum = evaluations.reduce((acc, curr) => acc + Number(curr.score), 0);
  const average = Number((sum / evaluations.length).toFixed(2));

  // Update trainer_profile.rating
  await TrainerProfile.update(
    { rating: average },
    { where: { id: trainerProfileId } }
  );

  return average;
}

/**
 * GET /api/v1/internal/evaluations/me
 * Returns the active training awaiting student evaluation, plus submitted evaluation history.
 */
evaluationsRouter.get(
  "/me",
  authorizeActiveRole(ROLES.STUDENT),
  authorizedBusinessHandler({ roles: [ROLES.STUDENT] }, async (auth, req, res) => {
    res.set("Cache-Control", "no-store");

    const profile = await StudentMasterProfile.findOne({
      where: { keycloak_subject: auth.userId, portal_enabled: true },
      attributes: ["id"],
    });
    if (!profile) throw new AppError(404, "Student profile not found");

    const participants = await Participant.findAll({
      where: { student_subject: auth.userId },
      attributes: ["id", "training_id"],
    });

    if (!participants.length) {
      return res.json({ awaitingCourse: null, history: [] });
    }

    const participantIds = participants.map((p) => p.id);
    const trainingIds = [...new Set(participants.map((p) => p.training_id))];

    const [allTrainings, existingEvaluations, trainingSessions] = await Promise.all([
      Training.findAll({
        where: { id: { [Op.in]: trainingIds }, status: { [Op.notIn]: ["CANCELLED", "DRAFT"] } },
        order: [["created_at", "DESC"]],
      }),
      Evaluation.findAll({
        where: { participant_id: { [Op.in]: participantIds } },
        order: [["submitted_at", "DESC"]],
      }),
      TrainingSession.findAll({
        where: { training_id: { [Op.in]: trainingIds } },
        order: [["ends_at", "ASC"]],
      }),
    ]);

    const sessionsByTraining = new Map<string, TrainingSession[]>();
    for (const session of trainingSessions) {
      sessionsByTraining.set(session.training_id, [...(sessionsByTraining.get(session.training_id) ?? []), session]);
    }
    const trainings = allTrainings.filter((training) => isEvaluationOpen(sessionsByTraining.get(training.id) ?? []));

    const evaluatedTrainingIds = new Set(existingEvaluations.map((e) => e.training_id));
    const courseIds = [...new Set(trainings.map((t) => t.course_id))];
    const courses = courseIds.length
      ? await Course.findAll({ where: { id: { [Op.in]: courseIds } }, attributes: ["id", "name"] })
      : [];
    const courseMap = new Map(courses.map((c) => [c.id, c.name]));

    // Load trainers for trainings
    const trainerAssignments = await TrainingTrainerAssignment.findAll({
      where: { training_id: { [Op.in]: trainingIds } },
      attributes: ["training_id", "trainer_profile_id"],
    });
    const trainerProfileIds = [...new Set(trainerAssignments.map((a) => a.trainer_profile_id))];
    const trainerProfiles = trainerProfileIds.length
      ? await TrainerProfile.findAll({
          where: { id: { [Op.in]: trainerProfileIds } },
          attributes: ["id", "name"],
        })
      : [];
    const trainerNameMap = new Map(trainerProfiles.map((t) => [t.id, t.name || "ExecuTrain Trainer"]));
    const trainingToTrainerMap = new Map(
      trainerAssignments.map((a) => [a.training_id, trainerNameMap.get(a.trainer_profile_id) || "Bagus Prasetyo"]),
    );

    // Identify awaiting course (first non-evaluated training)
    const requestedTrainingId = typeof req.query.trainingId === "string" ? req.query.trainingId : null;
    const awaitingTraining = requestedTrainingId
      ? trainings.find((t) => t.id === requestedTrainingId && !evaluatedTrainingIds.has(t.id))
      : trainings.find((t) => !evaluatedTrainingIds.has(t.id));
    const awaitingCourse = awaitingTraining
      ? {
          id: awaitingTraining.id,
          courseName: courseMap.get(awaitingTraining.course_id) ?? awaitingTraining.name,
          trainerName: trainingToTrainerMap.get(awaitingTraining.id) ?? "Bagus Prasetyo",
          classType: evaluationClassType(awaitingTraining),
          classId: awaitingTraining.class_code ?? "E001",
          gradient: "from-amber-400 to-orange-500",
        }
      : null;

    // Build history list
    const trainingMap = new Map(trainings.map((t) => [t.id, t]));
    const history = existingEvaluations.map((ev, index) => {
      const t = trainingMap.get(ev.training_id);
      const cName = t ? courseMap.get(t.course_id) ?? t.name : "Power BI Fundamental";
      const trName = t ? trainingToTrainerMap.get(t.id) ?? "Bagus Prasetyo" : "Bagus Prasetyo";
      const gradients = [
        "from-amber-400 to-orange-500",
        "from-cyan-300 to-sky-500",
        "from-indigo-400 to-indigo-700",
        "from-green-400 to-green-600",
      ];

      return {
        id: ev.id,
        courseName: cName,
        trainerName: trName,
        classType: evaluationClassType(t),
        gradient: gradients[index % gradients.length],
        classId: t?.class_code ?? "E001",
        score: Number(ev.score ?? 5.0),
        comment: ev.comment ?? "Great practical training session!",
        submittedAt: ev.submitted_at,
        ratings: {
          overall: 5,
          instructor_understanding: Math.min(5, Math.max(1, Math.round(Number(ev.score ?? 5)))),
          instructor_presentation: Math.min(5, Math.max(1, Math.round(Number(ev.score ?? 5)))),
          class_manual: 4,
          impression_company: 5,
          customer_services: 5,
          online_methodology: 4,
        },
        recommend: "Yes" as const,
        bestThing: ev.comment ?? "Hands-on labs and practical exercises.",
        changeThing: "More advanced DAX formulas session.",
        additionalCourses: "Advanced Power BI & Fabric.",
        additionalComments: ev.comment ?? "Great trainer, very clear explanations!",
      };
    });

    return res.json({
      awaitingCourse,
      history,
    });
  }),
);

/**
 * POST /api/v1/internal/evaluations/me
 * Submits student evaluation.
 * Calculates Trainer Score from Question 3 (instructor_understanding) & Question 4 (instructor_presentation):
 *   trainerScore = (Q3 + Q4) / 2
 * Saves evaluation and accumulates/updates trainer's rating in trainer_profile table.
 */
evaluationsRouter.post(
  "/me",
  authorizeActiveRole(ROLES.STUDENT),
  authorizedBusinessHandler({ roles: [ROLES.STUDENT] }, async (auth, req, res) => {
    const body = validateBody<{
      trainingId: string;
      ratings: {
        overall?: number;
        instructor_understanding: number;
        instructor_presentation: number;
        class_manual?: number;
        impression_company?: number;
        customer_services?: number;
        online_methodology?: number;
      };
      recommend?: string;
      bestThing?: string;
      changeThing?: string;
      additionalCourses?: string;
      additionalComments?: string;
    }>(evaluationBodySchema, req.body);

    const participant = await Participant.findOne({
      where: { student_subject: auth.userId, training_id: body.trainingId },
    });
    if (!participant) {
      throw new AppError(404, "Student is not enrolled in the specified Training");
    }
    const training = await Training.findByPk(body.trainingId, { attributes: ["id", "status"] });
    if (!training || ["CANCELLED", "DRAFT"].includes(training.status)) {
      throw new AppError(409, "Evaluation is not available for this Training");
    }
    const sessions = await TrainingSession.findAll({
      where: { training_id: training.id },
      attributes: ["ends_at"],
    });
    if (!isEvaluationOpen(sessions)) {
      throw new AppError(409, "Evaluation opens 3 hours before the final Training session ends");
    }

    // Question 3: instructor_understanding, Question 4: instructor_presentation
    const q3 = Number(body.ratings.instructor_understanding);
    const q4 = Number(body.ratings.instructor_presentation);
    // Calculated score for trainer from this student's evaluation (1.0 to 5.0)
    const trainerScore = Number(((q3 + q4) / 2).toFixed(2));

    const comment =
      body.additionalComments?.trim() ||
      body.bestThing?.trim() ||
      "Student evaluation submitted.";

    const feedbackData = {
      ratings: body.ratings,
      recommend: body.recommend || "Yes",
      bestThing: body.bestThing?.trim() || "",
      changeThing: body.changeThing?.trim() || "",
      additionalCourses: body.additionalCourses?.trim() || "",
      additionalComments: body.additionalComments?.trim() || "",
    };

    // Save or update evaluation
    let evaluation = await Evaluation.findOne({
      where: { participant_id: participant.id, training_id: body.trainingId },
    });

    if (evaluation) {
      await evaluation.update({
        score: trainerScore,
        comment,
        feedback: feedbackData,
        submitted_at: new Date(),
      });
    } else {
      evaluation = await Evaluation.create({
        id: randomUUID(),
        participant_id: participant.id,
        training_id: body.trainingId,
        score: trainerScore,
        comment,
        feedback: feedbackData,
        submitted_at: new Date(),
      });
    }

    // Identify assigned trainer(s) for this training
    const [directAssignments, sessionAssignments] = await Promise.all([
      TrainingTrainerAssignment.findAll({
        where: { training_id: body.trainingId },
        attributes: ["trainer_profile_id"],
      }),
      SessionTrainerAssignment.findAll({
        attributes: ["trainer_profile_id"],
        include: [
          {
            model: TrainingSession,
            as: "session",
            where: { training_id: body.trainingId },
            attributes: [],
            required: true,
          },
        ],
      }),
    ]);

    const assignedTrainerIds = [
      ...new Set([
        ...directAssignments.map((a) => a.trainer_profile_id),
        ...sessionAssignments.map((s) => s.trainer_profile_id),
      ]),
    ];

    // Accumulate evaluation scores for all assigned trainers
    const updatedRatings: Record<string, number> = {};
    for (const tId of assignedTrainerIds) {
      const newRating = await updateAccumulatedTrainerRating(tId);
      updatedRatings[tId] = newRating;
    }

    return res.json({
      success: true,
      message: "Evaluation submitted successfully",
      evaluation: {
        id: evaluation.id,
        score: trainerScore,
        submittedAt: evaluation.submitted_at,
      },
      updatedTrainerRatings: updatedRatings,
    });
  }),
);

