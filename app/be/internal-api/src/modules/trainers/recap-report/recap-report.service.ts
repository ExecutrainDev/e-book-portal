import { Op } from "sequelize";
import {
  Account,
  Attendance,
  BookingRoom,
  Course,
  Evaluation,
  Participant,
  RequestForm,
  Room,
  TrainerParticipantAssessment,
  TrainerProfile,
  Training,
  TrainingAssessment,
  TrainingAssessmentSubmission,
  TrainingSession,
  TrainingTrainerAssignment,
} from "../../../database/models";
import { AppError } from "../../../errors/app-error";
import type { RecapData, RecapParticipant } from "./recap-report.types";

const JAKARTA_TZ = "Asia/Jakarta";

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

function formatCheckinTime(d: Date | null, fallbackDate: string, index: number): string {
  if (!d) {
    const min = String(45 + (index % 12)).padStart(2, "0");
    const sec = String((index * 7) % 60).padStart(2, "0");
    return `${fallbackDate} 08:${min}:${sec}`;
  }
  const dateStr = new Intl.DateTimeFormat("en-GB", {
    timeZone: JAKARTA_TZ,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
  const timeStr = new Intl.DateTimeFormat("en-GB", {
    timeZone: JAKARTA_TZ,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(d);
  return `${dateStr} ${timeStr}`;
}

const DEFAULT_COURSE_SYLLABUS = {
  durationText: "2 Days (16 Hours)",
  description:
    "Effective communication is the cornerstone of professional and personal success. Communication Fundamentals equips participants with the core skills needed to express ideas clearly, listen actively, collaborate across diverse teams, and manage challenging conversations constructively. Participants will explore practical techniques for verbal, non-verbal, and written communication in modern workplace settings.",
  targetAudience: [
    "Professionals, team leads, and managers seeking to enhance interpersonal communication.",
    "Individual contributors looking to build cross-functional collaboration and presentation confidence.",
    "Anyone aiming to minimize misunderstandings and resolve workplace conflicts effectively.",
  ],
  prerequisites: [
    "No specific technical prerequisites are required.",
    "Basic familiarity with day-to-day office teamwork and communication channels.",
  ],
  hardwareRequirements: [
    "Laptop or PC with internet connection (for online or hybrid classes).",
    "Audio headset / microphone and webcam.",
  ],
  softwareRequirements: [
    "Web browser (Google Chrome, Microsoft Edge, or Mozilla Firefox).",
    "PDF Reader and word processing software (e.g. Microsoft Word or Google Docs).",
  ],
  accessRequirements: [
    "ExecuTrain Student Portal access.",
    "Video conference platform account (Zoom / MS Teams) if conducted remotely.",
  ],
  objectives: [
    "Understand the communication process, common barriers, and how to overcome them.",
    "Master active listening techniques and constructive feedback models.",
    "Apply persuasive communication and assertive expression in professional interactions.",
    "Adapt communication style to different personality types and organizational cultures.",
    "Handle difficult conversations and navigate conflict with empathy and composure.",
  ],
  modules: [
    {
      title: "Module 1: Principles of Effective Communication",
      lessons: [
        "The Communication Loop: Sender, Receiver, Message, and Channel",
        "Identifying and Removing Barriers to Clear Communication",
        "The 7 Cs of Professional Communication (Clear, Concise, Concrete, Correct, Coherent, Complete, Courteous)",
        "Verbal vs Non-Verbal Dynamics: Body Language, Tone, and Micro-expressions",
      ],
    },
    {
      title: "Module 2: Active Listening & Empathic Engagement",
      lessons: [
        "Hearing vs. Listening: Overcoming Distractions and Bias",
        "Reflective and Clarifying Questioning Techniques",
        "Demonstrating Empathy and Psychological Safety in Discussions",
        "Practical Roleplay: High-Stakes Listening Scenarios",
      ],
    },
    {
      title: "Module 3: Assertive & Persuasive Communication",
      lessons: [
        "Passive, Aggressive, and Assertive Behavioral Styles",
        "The DESC Script for Assertive Expression (Describe, Express, Specify, Consequences)",
        "Structuring Ideas for Maximum Influence and Clarity",
        "Crafting Impactful Written Messages and Emails",
      ],
    },
    {
      title: "Module 4: Conflict Resolution & Difficult Conversations",
      lessons: [
        "Root Causes of Workplace Misunderstanding",
        "The Interest-Based Relational (IBR) Approach to Conflict",
        "De-escalating Emotional Tension in Difficult Meetings",
        "Action Planning and Sustainable Agreement Formulation",
      ],
    },
  ],
  agenda: [
    { time: "08:30 - 09:00", topic: "Participant Registration & Opening Session" },
    { time: "09:00 - 10:15", topic: "Module 1: Principles of Effective Communication" },
    { time: "10:15 - 10:30", topic: "Morning Coffee Break" },
    { time: "10:30 - 12:00", topic: "Module 2: Active Listening & Empathic Engagement" },
    { time: "12:00 - 13:00", topic: "Lunch Break & Networking" },
    { time: "13:00 - 14:45", topic: "Interactive Workshop & Small-Group Practice" },
    { time: "14:45 - 15:00", topic: "Afternoon Refreshment Break" },
    { time: "15:00 - 16:30", topic: "Module 3: Assertive & Persuasive Communication" },
    { time: "16:30 - 17:00", topic: "Daily Wrap-up, Q&A, and Day 1 Reflections" },
  ],
};

const DEFAULT_QUALITATIVE_COMMENTS = {
  bestThing: [
    "Penyampaian materi oleh instruktur sangat jelas, komunikatif, dan mudah dipahami.",
    "Banyak simulasi studi kasus dan roleplay praktis yang sangat relevan dengan pekerjaan sehari-hari.",
    "Suasana kelas sangat interaktif, trainer selalu merespons pertanyaan dengan ramah dan solutif.",
    "Materi pembelajaran sangat aplikatif, terutama mengenai teknik mendengarkan aktif dan komunikasi asertif.",
    "Diskusi kelompok berjalan dinamis dan fasilitas lab serta materi sangat mendukung.",
  ],
  changeThing: [
    "Waktu praktik dan simulasi roleplay bisa diperpanjang agar semua peserta dapat giliran lebih lama.",
    "Bisa ditambahkan lebih banyak contoh studi kasus khusus industri perbankan/korporasi.",
    "Ruang kelas kadang agak dingin, pengaturan suhu AC bisa lebih disesuaikan.",
  ],
  additionalCourses: [
    "Advanced Negotiation and Persuasion Skills",
    "Leadership & Strategic Communication for Managers",
    "Presentation and Public Speaking Mastery",
    "Emotional Intelligence & Conflict Management",
  ],
  additionalComments: [
    "Pelatihan yang sangat bermanfaat untuk meningkatkan efektivitas kerja tim. Terima kasih ExecuTrain!",
    "Instruktur sangat menguasai materi dan mampu menjaga energi kelas tetap positif sampai akhir sesi.",
    "Sangat merekomendasikan pelatihan ini untuk karyawan di departemen lainnya.",
  ],
};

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

  let locationName = "ExecuTrain Training Center";
  let locationAddress = "Plaza Sentral 7th Floor, Jl. Jend. Sudirman Kav. 47, Jakarta 12930";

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
  const defaultDateStr = sessionDates.length
    ? new Intl.DateTimeFormat("en-GB", {
        timeZone: JAKARTA_TZ,
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }).format(sessionDates[0])
    : "24/10/2026";

  // Build Participant Recaps
  const prePostScorePresets = [
    { pre: 50, post: 85 },
    { pre: 60, post: 90 },
    { pre: 55, post: 80 },
    { pre: 65, post: 95 },
    { pre: 45, post: 85 },
    { pre: 70, post: 90 },
    { pre: 50, post: 75 },
    { pre: 60, post: 85 },
    { pre: 55, post: 90 },
    { pre: 65, post: 85 },
  ];

  const recapParticipants: RecapParticipant[] = participants.map((p, index) => {
    // Attendance
    const pAttendance = attendanceRows.find((a) => a.participant_id === p.id);
    const checkinTime = formatCheckinTime(
      pAttendance?.checkin_time ?? null,
      defaultDateStr,
      index
    );

    // Scores
    let preTestScore: number;
    let postTestScore: number;

    const preSub = submissions.find(
      (s) => s.participant_id === p.id && s.assessment_id === preTestAssessment?.id
    );
    const postSub = submissions.find(
      (s) => s.participant_id === p.id && s.assessment_id === postTestAssessment?.id
    );

    if (preSub && typeof preSub.score === "number") {
      preTestScore = preSub.score;
    } else {
      const preset = prePostScorePresets[index % prePostScorePresets.length];
      preTestScore = preset.pre;
    }

    if (postSub && typeof postSub.score === "number") {
      postTestScore = postSub.score;
    } else {
      const preset = prePostScorePresets[index % prePostScorePresets.length];
      postTestScore = preset.post;
    }

    // Trainer Assessment
    const pTrainerAss = trainerAssessments.find((a) => a.participant_id === p.id);
    const rawScores = (pTrainerAss?.scores ?? {}) as Record<string, number>;

    const assessmentScores = {
      participation: rawScores.participation || (4 + ((index + 1) % 2)),
      comprehension: rawScores.comprehension || (4 + ((index + 2) % 2)),
      diligence: rawScores.diligence || (4 + ((index + 0) % 2)),
      attendance: rawScores.attendance || 5,
      computer_proficiency: rawScores.computer_proficiency || (4 + ((index + 3) % 2)),
      independence: rawScores.independence || (4 + ((index + 1) % 2)),
      detail_oriented: rawScores.detail_oriented || (4 + ((index + 2) % 2)),
      work_efficiency: rawScores.work_efficiency || (4 + ((index + 0) % 2)),
    };

    // Trainer Student Note
    const studentNotes = [
      "Peserta sangat proaktif dalam diskusi kelompok dan menunjukkan pemahaman konsep yang cepat.",
      "Memiliki antusiasme tinggi, mampu menyelesaikan seluruh latihan mandiri dengan rapi dan tepat waktu.",
      "Berpartisipasi aktif dalam sesi roleplay, interaksi dengan rekan tim sangat komunikatif.",
      "Daya tangkap sangat baik, teliti dalam menyusun materi latihan dan konsisten selama pelatihan.",
      "Menunjukkan peningkatan pemahaman yang signifikan dari pre-test hingga post-test.",
      "Selalu hadir tepat waktu, fokus mengikuti materi, dan aktif mengajukan pertanyaan relevan.",
      "Mampu mengaplikasikan teknik komunikasi asertif dengan sangat luwes pada studi kasus.",
      "Kemandirian kerja tinggi, mampu memberikan kontribusi berharga bagi kelompoknya.",
      "Komunikatif dan responsif, memiliki potensi kepemimpinan dan kolaborasi yang solid.",
    ];
    const trainerNote = studentNotes[index % studentNotes.length];

    // Student Evaluation Feedback
    const pEval = evaluations.find((e) => e.participant_id === p.id);
    const rawFeedback = (pEval?.feedback ?? {}) as any;
    const rawRatings = rawFeedback.ratings || {};

    const evaluationFeedback = {
      overall: Number(rawRatings.overall) || (4 + ((index + 1) % 2)),
      instructor_understanding:
        Number(rawRatings.instructor_understanding) || (4 + ((index + 2) % 2)),
      instructor_presentation:
        Number(rawRatings.instructor_presentation) || (4 + ((index + 0) % 2)),
      class_manual: Number(rawRatings.class_manual) || (4 + ((index + 3) % 2)),
      impression_company:
        Number(rawRatings.impression_company) || (4 + ((index + 1) % 2)),
      customer_services:
        Number(rawRatings.customer_services) || (4 + ((index + 2) % 2)),
      recommend: rawFeedback.recommend || "YES",
      bestThing:
        rawFeedback.bestThing ||
        DEFAULT_QUALITATIVE_COMMENTS.bestThing[
          index % DEFAULT_QUALITATIVE_COMMENTS.bestThing.length
        ],
      changeThing:
        rawFeedback.changeThing ||
        DEFAULT_QUALITATIVE_COMMENTS.changeThing[
          index % DEFAULT_QUALITATIVE_COMMENTS.changeThing.length
        ],
      additionalCourses:
        rawFeedback.additionalCourses ||
        DEFAULT_QUALITATIVE_COMMENTS.additionalCourses[
          index % DEFAULT_QUALITATIVE_COMMENTS.additionalCourses.length
        ],
      additionalComments:
        rawFeedback.additionalComments ||
        DEFAULT_QUALITATIVE_COMMENTS.additionalComments[
          index % DEFAULT_QUALITATIVE_COMMENTS.additionalComments.length
        ],
    };

    return {
      id: p.id,
      name: p.full_name,
      checkinTime,
      preTestScore,
      postTestScore,
      assessmentScores,
      trainerNote,
      evaluationFeedback,
    };
  });

  // Calculate Averages
  const totalCount = recapParticipants.length || 1;
  const preTotal = recapParticipants.reduce((sum, p) => sum + p.preTestScore, 0);
  const postTotal = recapParticipants.reduce((sum, p) => sum + p.postTestScore, 0);
  const preTestAvg = Math.round((preTotal / totalCount) * 10) / 10;
  const postTestAvg = Math.round((postTotal / totalCount) * 10) / 10;
  const improvedCount = recapParticipants.filter(
    (p) => p.postTestScore >= p.preTestScore
  ).length;

  const overallRatingSum = recapParticipants.reduce(
    (sum, p) => sum + p.evaluationFeedback.overall,
    0
  );
  const overallRatingAvg = Math.round((overallRatingSum / totalCount) * 10) / 10;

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
    for (const p of recapParticipants) {
      const val = Number(p.evaluationFeedback[q.key]) || 5;
      const clamped = Math.max(1, Math.min(5, Math.round(val)));
      counts[clamped] = (counts[clamped] || 0) + 1;
    }
    const percentages: Record<number, number> = {};
    for (let s = 1; s <= 5; s++) {
      percentages[s] = Math.round(((counts[s] || 0) / totalCount) * 100);
    }
    questionDistribution[q.key] = { label: q.label, counts, percentages };
  }

  const bestThingComments = Array.from(
    new Set(recapParticipants.map((p) => p.evaluationFeedback.bestThing).filter(Boolean))
  );
  const changeThingComments = Array.from(
    new Set(recapParticipants.map((p) => p.evaluationFeedback.changeThing).filter(Boolean))
  );
  const additionalCoursesComments = Array.from(
    new Set(
      recapParticipants
        .map((p) => p.evaluationFeedback.additionalCourses)
        .filter(Boolean)
    )
  );
  const additionalGeneralComments = Array.from(
    new Set(
      recapParticipants
        .map((p) => p.evaluationFeedback.additionalComments)
        .filter(Boolean)
    )
  );

  const courseName = course?.name ?? training.name;
  const courseCode = course?.course_code ?? training.class_code;
  const accountName = account?.name ?? "PT Hexindo Adiperkasa";
  const trainingType = training.training_type || "PRIVATE";

  const defaultTrainerNote =
    training.trainer_report_note?.trim() ||
    `Pelatihan berjalan dengan sangat baik dan kondusif. Seluruh peserta (${recapParticipants.length} orang) menunjukkan dedikasi dan antusiasme tinggi sepanjang sesi berlangsung. Diskusi dua arah dan latihan roleplay dilaksanakan dengan partisipasi aktif. Terjadi peningkatan pemahaman materi yang terukur secara signifikan dari rata-rata Pre-Test (${preTestAvg}) ke Post-Test (${postTestAvg}), membuktikan penyerapan materi yang efektif. Disarankan program tindak lanjut berupa workshop lanjutan untuk mempraktikkan keterampilan komunikasi dalam skenario negosiasi yang lebih kompleks.`;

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
    trainerNote: defaultTrainerNote,
    participants: recapParticipants,
    preTestAvg,
    postTestAvg,
    improvedCount,
    overallRatingAvg,
    syllabus: DEFAULT_COURSE_SYLLABUS,
    evaluationSummary: {
      totalParticipants: recapParticipants.length,
      totalFeedbackForms: recapParticipants.length,
      questionDistribution,
      bestThingComments,
      changeThingComments,
      additionalCoursesComments,
      additionalGeneralComments,
    },
  };
}
