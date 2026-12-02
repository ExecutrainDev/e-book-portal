import { Op } from "sequelize";
import { v2 as cloudinary } from "cloudinary";
import {
  Account,
  Attendance,
  CourseOutline,
  BookingRoom,
  Course,
  Evaluation,
  Participant,
  RequestForm,
  RequestFormCourse,
  Room,
  StudentMasterProfile,
  TrainerParticipantAssessment,
  TrainerProfile,
  Training,
  TrainingAssessment,
  TrainingAssessmentSubmission,
  TrainingSession,
  TrainingTrainerAssignment,
} from "../../../database/models";
import { env } from "../../../config/env";
import { AppError } from "../../../errors/app-error";
import type { RecapData, RecapParticipant } from "./recap-report.types";

const JAKARTA_TZ = "Asia/Jakarta";

export async function getRecapOutlinePdf(trainingId: string): Promise<Buffer> {
  const training = await Training.findByPk(trainingId, { attributes: ["id", "course_id", "book_id"] });
  if (!training) throw new AppError(404, "Training not found");
  const outline = await CourseOutline.findOne({
    where: { course_id: training.course_id, ...(training.book_id ? { book_id: training.book_id } : {}) },
    attributes: ["id", "cloudinary_public_id"],
    order: [["created_at", "DESC"], ["id", "DESC"]],
  });
  if (!outline?.cloudinary_public_id) throw new AppError(409, "Upload a Course Outline to the Book assigned to this Training before generating its report");
  if (!env.cloudinaryConfigured) throw new AppError(503, "Course Outline storage is not configured");

  cloudinary.config({ cloud_name: env.cloudinaryCloudName, api_key: env.cloudinaryApiKey, api_secret: env.cloudinaryApiSecret, secure: true });
  const url = cloudinary.utils.private_download_url(outline.cloudinary_public_id, "pdf", {
    resource_type: "raw",
    type: "authenticated",
    expires_at: Math.floor(Date.now() / 1000) + 300,
  });
  let response: Response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  } catch {
    throw new AppError(502, "Unable to retrieve the Course Outline for this Training Report");
  }
  if (!response.ok) throw new AppError(502, "Unable to retrieve the Course Outline for this Training Report");
  const buffer = Buffer.from(await response.arrayBuffer());
  if (!buffer.subarray(0, 5).equals(Buffer.from("%PDF-"))) throw new AppError(502, "The Course Outline file is not a readable PDF");
  return buffer;
}

function formatDateDisplay(dates: Date[]): string {
  if (!dates.length) return "24, 28 Oct 2026";
  const uniqueDates = Array.from(
    new Set(
      dates.map(
        (d) =>
          new Intl.DateTimeFormat("en-GB", {
            timeZone: JAKARTA_TZ,
            day: "numeric",
            month: "short",
            year: "numeric",
          }).format(d)
      )
    )
  );
  return uniqueDates.join(" & ");
}

function formatAttendanceDate(d: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: JAKARTA_TZ,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

function formatCheckinTime(d: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: JAKARTA_TZ,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(d);
}

export async function getRecapData(trainingId: string): Promise<RecapData> {
  const training = await Training.findByPk(trainingId);
  if (!training) {
    throw new AppError(404, "Training not found");
  }

  const [
    course,
    account,
    requestForm,
    sessions,
    participants,
    trainerAssignment,
  ] = await Promise.all([
    Course.findByPk(training.course_id),
    training.account_id ? Account.findByPk(training.account_id) : null,
    training.request_form_id ? RequestForm.findByPk(training.request_form_id) : null,
    TrainingSession.findAll({
      where: { training_id: trainingId },
      order: [["starts_at", "ASC"]],
    }),
    Participant.findAll({
      where: { training_id: trainingId },
      order: [["full_name", "ASC"]],
    }),
    TrainingTrainerAssignment.findOne({
      where: { training_id: trainingId },
    }),
  ]);

  let trainerName = "Certified Instructor";
  if (trainerAssignment) {
    const profile = await TrainerProfile.findByPk(trainerAssignment.trainer_profile_id);
    if (profile && profile.name) trainerName = profile.name;
  }

  const sessionIds = sessions.map((s) => s.id);
  const participantIds = participants.map((p) => p.id);

  let locationName = "ExecuTrain of Jakarta";
  let locationAddress = "Setiabudi Atrium Unit 203, Jl. HR. Rasuna Said Kav. 62, Jakarta Selatan - 12920";

  if (training.request_form_id) {
    const rfCourse = await RequestFormCourse.findOne({
      where: { request_form_id: training.request_form_id, course_id: training.course_id },
    });
    if (rfCourse?.location_name) locationName = rfCourse.location_name;
    if (rfCourse?.location_address) locationAddress = rfCourse.location_address;
  }

  if (sessionIds.length > 0) {
    const booking = await BookingRoom.findOne({
      where: { session_id: { [Op.in]: sessionIds } },
    });
    if (booking) {
      const room = await Room.findByPk(booking.room_id);
      if (room) {
        locationName = `${room.name} (${room.room_code})`;
      }
    }
  }

  const subjects = participants.map((p) => p.student_subject).filter((v): v is string => Boolean(v));
  const studentIds = participants.map((p) => p.student_id).filter((v): v is string => Boolean(v));
  const participantNames = [...new Set(participants.map((p) => p.full_name.trim()).filter(Boolean))];
  const studentProfiles =
    subjects.length || studentIds.length || participantNames.length
      ? await StudentMasterProfile.findAll({
          where: {
            [Op.or]: [
              ...(subjects.length ? [{ keycloak_subject: { [Op.in]: subjects } }] : []),
              ...(studentIds.length ? [{ student_id: { [Op.in]: studentIds } }] : []),
              ...(participantNames.length ? [{ name: { [Op.in]: participantNames } }] : []),
            ],
          },
          attributes: ["keycloak_subject", "student_id", "name", "email"],
        })
      : [];
  const emailBySubject = new Map(studentProfiles.filter((s) => s.keycloak_subject).map((s) => [s.keycloak_subject!, s.email]));
  const emailByStudentId = new Map(studentProfiles.filter((s) => s.student_id).map((s) => [s.student_id!, s.email]));
  const emailByName = new Map(studentProfiles.filter((s) => s.name).map((s) => [s.name.trim().toLowerCase(), s.email]));

  // Fetch Attendance
  const attendanceRows = participantIds.length
    ? await Attendance.findAll({
        where: { participant_id: { [Op.in]: participantIds } },
      })
    : [];

  // Fetch Pre/Post Test Assessments & Submissions
  const assessments = await TrainingAssessment.findAll({
    where: { training_id: trainingId },
  });
  const assessmentIds = assessments.map((a) => a.id);
  const submissions = assessmentIds.length
    ? await TrainingAssessmentSubmission.findAll({
        where: { assessment_id: { [Op.in]: assessmentIds } },
      })
    : [];

  const preTestAssessment = assessments.find((a) => a.kind === "PRE_TEST");
  const postTestAssessment = assessments.find((a) => a.kind === "POST_TEST");

  // Fetch Trainer Assessments
  const trainerAssessments = await TrainerParticipantAssessment.findAll({
    where: { training_id: trainingId },
  });

  // Fetch Evaluations
  const evaluations = await Evaluation.findAll({
    where: { training_id: trainingId },
  });

  // Calculate Dates
  const sessionDates = sessions.map((s) => new Date(s.starts_at));
  const dateDisplay = formatDateDisplay(sessionDates);
  const attendanceByParticipantSession = new Map(attendanceRows.map(row => [`${row.participant_id}:${row.session_id}`, row]));
  const recapAttendanceRows = sessions.flatMap(session => participants.map(participant => {
    const attendance = attendanceByParticipantSession.get(`${participant.id}:${session.id}`);
    const email =
      (participant.student_subject ? emailBySubject.get(participant.student_subject) : undefined) ??
      (participant.student_id ? emailByStudentId.get(participant.student_id) : undefined) ??
      emailByName.get(participant.full_name.trim().toLowerCase()) ??
      "-";
    return {
      participantId: participant.id,
      participantName: participant.full_name,
      email,
      sessionDate: formatAttendanceDate(new Date(session.starts_at)),
      checkinTime: attendance?.checkin_time ? formatCheckinTime(new Date(attendance.checkin_time)) : null,
      status: attendance?.status ?? "-" as const,
    };
  }));

  // Build Participant Recaps
  const recapParticipants: RecapParticipant[] = participants.map((p) => {

    // Scores
    const preSub = submissions.find(
      (s) => s.participant_id === p.id && s.assessment_id === preTestAssessment?.id
    );
    const postSub = submissions.find(
      (s) => s.participant_id === p.id && s.assessment_id === postTestAssessment?.id
    );

    const preTestScore = typeof preSub?.score === "number" ? preSub.score : null;
    const postTestScore = typeof postSub?.score === "number" ? postSub.score : null;

    // Trainer Assessment
    const pTrainerAss = trainerAssessments.find((a) => a.participant_id === p.id);
    const rawScores = (pTrainerAss?.scores ?? {}) as Record<string, number>;

    const score = (key: string) => {
      const value = Number(rawScores[key]);
      return Number.isInteger(value) && value >= 1 && value <= 5 ? value : 0;
    };
    const assessmentScores = {
      participation: score("participation"),
      comprehension: score("comprehension"),
      diligence: score("diligence"),
      attendance: score("attendance"),
      computer_proficiency: score("computer_proficiency"),
      independence: score("independence"),
      detail_oriented: score("detail_oriented"),
      work_efficiency: score("work_efficiency"),
    };
    const trainerNote = pTrainerAss?.note?.trim() ?? "";

    // Student Evaluation Feedback
    const pEval = evaluations.find((e) => e.participant_id === p.id);
    const rawFeedback = (pEval?.feedback ?? {}) as any;
    const rawRatings = rawFeedback.ratings || {};

    const rating = (key: string) => {
      const value = Number(rawRatings[key]);
      return Number.isFinite(value) && value >= 1 && value <= 5 ? value : 0;
    };
    const evaluationFeedback = {
      overall: rating("overall"),
      instructor_understanding: rating("instructor_understanding"),
      instructor_presentation: rating("instructor_presentation"),
      class_manual: rating("class_manual"),
      impression_company: rating("impression_company"),
      customer_services: rating("customer_services"),
      recommend: pEval ? String(rawFeedback.recommend ?? "") : "",
      bestThing: pEval ? String(rawFeedback.bestThing ?? "") : "",
      changeThing: pEval ? String(rawFeedback.changeThing ?? "") : "",
      additionalCourses: pEval ? String(rawFeedback.additionalCourses ?? "") : "",
      additionalComments: pEval ? String(rawFeedback.additionalComments ?? "") : "",
    };

    return {
      id: p.id,
      name: p.full_name,
      hasEvaluation: Boolean(pEval),
      preTestScore,
      postTestScore,
      assessmentScores,
      trainerNote,
      evaluationFeedback,
    };
  });

  // Calculate Averages
  const preScores = recapParticipants.map(participant => participant.preTestScore).filter((score): score is number => score !== null);
  const postScores = recapParticipants.map(participant => participant.postTestScore).filter((score): score is number => score !== null);
  const preTestAvg = preScores.length ? Math.round((preScores.reduce((sum, score) => sum + score, 0) / preScores.length) * 10) / 10 : null;
  const postTestAvg = postScores.length ? Math.round((postScores.reduce((sum, score) => sum + score, 0) / postScores.length) * 10) / 10 : null;
  const improvedCount = recapParticipants.filter(
    (participant) => participant.preTestScore !== null && participant.postTestScore !== null && participant.postTestScore >= participant.preTestScore
  ).length;

  const evaluatedParticipants = recapParticipants.filter((p) => p.hasEvaluation);
  const overallRatings = evaluatedParticipants.map((p) => p.evaluationFeedback.overall).filter((score) => score > 0);
  const overallRatingAvg = overallRatings.length
    ? Math.round((overallRatings.reduce((sum, score) => sum + score, 0) / overallRatings.length) * 10) / 10
    : 0;

  // Evaluation Question Distribution
  const questionsMeta: Array<{ key: keyof RecapParticipant["evaluationFeedback"]; label: string }> = [
    { key: "overall", label: "Overall rating of this training" },
    { key: "instructor_understanding", label: "Instructor's understanding of subject" },
    { key: "instructor_presentation", label: "Instructor's presentation" },
    { key: "class_manual", label: "Class manual" },
    { key: "impression_company", label: "Overall impression of ExceLEARN/ExecuTrain as a Company" },
    { key: "customer_services", label: "Customer Service and Technical Support" },
  ];

  const questionDistribution: Record<
    string,
    { label: string; counts: Record<number, number>; percentages: Record<number, number> }
  > = {};

  for (const q of questionsMeta) {
    const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let answeredCount = 0;
    for (const p of evaluatedParticipants) {
      const val = Number(p.evaluationFeedback[q.key]);
      if (!Number.isFinite(val) || val < 1 || val > 5) continue;
      answeredCount += 1;
      const clamped = Math.max(1, Math.min(5, Math.round(val)));
      counts[clamped] = (counts[clamped] || 0) + 1;
    }
    const percentages: Record<number, number> = {};
    for (let s = 1; s <= 5; s++) {
      percentages[s] = answeredCount ? Math.round(((counts[s] || 0) / answeredCount) * 100) : 0;
    }
    questionDistribution[q.key] = { label: q.label, counts, percentages };
  }

  const bestThingComments = Array.from(
    new Set(evaluatedParticipants.map((p) => p.evaluationFeedback.bestThing).filter(Boolean))
  );
  const changeThingComments = Array.from(
    new Set(evaluatedParticipants.map((p) => p.evaluationFeedback.changeThing).filter(Boolean))
  );
  const additionalCoursesComments = Array.from(
    new Set(
      evaluatedParticipants
        .map((p) => p.evaluationFeedback.additionalCourses)
        .filter(Boolean)
    )
  );
  const additionalGeneralComments = Array.from(
    new Set(
      evaluatedParticipants
        .map((p) => p.evaluationFeedback.additionalComments)
        .filter(Boolean)
    )
  );

  const courseName = course?.name ?? training.name;
  const courseCode = course?.course_code ?? training.class_code;
  const accountName = account?.name ?? "PT Hexindo Adiperkasa";
  const trainingType = training.training_type || "PRIVATE";

  const trainerNote = training.trainer_report_note?.trim() ?? "";
  const trainerSuggestions = training.trainer_report_suggestions?.trim() ?? "";

  return {
    trainingId,
    courseName,
    courseCode,
    accountName,
    trainingType,
    dateDisplay,
    locationName,
    locationAddress,
    trainerName,
    generalManagerName: "General Manager",
    trainerNote,
    trainerSuggestions,
    participants: recapParticipants,
    attendanceRows: recapAttendanceRows,
    preTestAvg,
    postTestAvg,
    improvedCount,
    overallRatingAvg,
    book: {
      durationText: "",
      description: "",
      targetAudience: [],
      prerequisites: [],
      hardwareRequirements: [],
      softwareRequirements: [],
      accessRequirements: [],
      objectives: [],
      modules: [],
      agenda: [],
    },
    evaluationSummary: {
      totalParticipants: recapParticipants.length,
      totalFeedbackForms: evaluatedParticipants.length,
      questionDistribution,
      bestThingComments,
      changeThingComments,
      additionalCoursesComments,
      additionalGeneralComments,
    },
  };
}
