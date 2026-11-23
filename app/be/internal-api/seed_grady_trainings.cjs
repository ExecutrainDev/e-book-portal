const { sequelize } = require("./dist/database/sequelize.js");
const {
  TrainerProfile,
  RequestForm,
  Training,
  TrainingSession,
  BookingRoom,
  TrainingTrainerAssignment,
  Participant,
  Attendance,
  TrainingAssessment,
  TrainingAssessmentSubmission,
  ClassMaterial,
} = require("./dist/database/models/index.js");

const GRADY_KEYCLOAK_SUB = "68d72c5e-78ca-44f2-8803-1e7c9585d82d";
const GRADY_EMAIL = "GradyA@M365x90527621.OnMicrosoft.com";
const GRADY_PROFILE_ID = "20000000-0000-4000-8000-000000000002";

// Course IDs
const CRS_POWER_BI = "c1260000-0000-4000-8000-000000000002"; // Power BI Fundamental
const CRS_CYBER = "c0000000-0000-4000-8000-000000000001"; // Advanced Threat Intelligence & Incident Response

// Account IDs
const ACC_HEXINDO = "10000000-0000-4000-8000-000000000005"; // PT Hexindo Adiperkasa
const ACC_MANDIRI = "b1a2c3d4-0001-4000-8000-000000000001"; // PT Bank Mandiri (Persero) Tbk

// Room IDs
const ROOM_DEMO = "10000000-0000-4000-8000-000000000023"; // Demo Room
const ROOM_PLACARD = "33815cd3-32fc-46b8-a221-3017db44f959"; // Placard

// Syllabus IDs
const SYLLABUS_POWER_BI = "5247cf00-9fc3-4b4d-89f5-26425aed6b0e";
const SYLLABUS_CYBER = "c0000000-0000-4000-8000-000000000002";

async function main() {
  console.log("=== Seeding Grady Archie Trainer Profile & Dummy Trainings ===");

  await sequelize.transaction(async (tx) => {
    // -------------------------------------------------------------
    // 1. Trainer Profile for Grady Archie
    // -------------------------------------------------------------
    console.log("Upserting Trainer Profile for Grady Archie...");
    let trainer = await TrainerProfile.findOne({
      where: { keycloak_subject: GRADY_KEYCLOAK_SUB },
      transaction: tx,
    });

    const trainerData = {
      id: GRADY_PROFILE_ID,
      keycloak_subject: GRADY_KEYCLOAK_SUB,
      trainer_code: "TR-GA01",
      name: "Grady Archie",
      email: GRADY_EMAIL,
      specialization: "Cloud & Full Stack Architecture",
      certification_expired: new Date("2027-12-31"),
      rating: 5.0,
      status: "ACTIVE",
      first_login_at: new Date("2026-11-01T08:00:00Z"),
      activation_expires_at: new Date("2027-12-31T23:59:59Z"),
    };

    if (trainer) {
      await trainer.update(trainerData, { transaction: tx });
    } else {
      trainer = await TrainerProfile.create(trainerData, { transaction: tx });
    }
    console.log("Trainer Profile ready:", trainer.id, trainer.name);

    // -------------------------------------------------------------
    // 2. RUNNING TRAINING (TODAY: 2026-11-23)
    // -------------------------------------------------------------
    console.log("\n--- Creating Running Training (Today: 2026-11-23) ---");
    const RF_RUNNING_ID = "f1a2c3d4-0010-4000-8000-000000000010";
    const TR_RUNNING_ID = "f1a2c3d4-0010-4000-8000-000000000001";

    let rfRunning = await RequestForm.findByPk(RF_RUNNING_ID, { transaction: tx });
    if (!rfRunning) {
      rfRunning = await RequestForm.create(
        {
          id: RF_RUNNING_ID,
          request_form_number: "RF-2026-0010",
          form_type: "REQUEST",
          training_title: "Power BI Fundamental - Hexindo Batch 2",
          account_id: ACC_HEXINDO,
          training_type: "PRIVATE",
          number_student: 5,
          status: "APPROVED",
          approved_at: new Date("2026-11-15T09:00:00Z"),
          request_date: new Date("2026-11-10T09:00:00Z"),
        },
        { transaction: tx }
      );
    }

    let trRunning = await Training.findByPk(TR_RUNNING_ID, { transaction: tx });
    const trRunningData = {
      id: TR_RUNNING_ID,
      account_id: ACC_HEXINDO,
      name: "Power BI Fundamental - Hexindo Batch 2",
      course_id: CRS_POWER_BI,
      syllabus_id: SYLLABUS_POWER_BI,
      request_form_id: RF_RUNNING_ID,
      class_code: "E010",
      class_code_year: 2026,
      expected_students: 5,
      training_type: "PRIVATE",
      status: "ONGOING",
      trainer_report_note: "Sesi berjalan lancar. Peserta sangat antusias mengikuti praktik pembuatan dashboard.",
    };

    if (trRunning) {
      await trRunning.update(trRunningData, { transaction: tx });
    } else {
      trRunning = await Training.create(trRunningData, { transaction: tx });
    }

    // Training Trainer Assignment
    const TTA_RUNNING_ID = "f1a2c3d4-0010-4000-8000-000000000020";
    let ttaRunning = await TrainingTrainerAssignment.findByPk(TTA_RUNNING_ID, { transaction: tx });
    if (!ttaRunning) {
      ttaRunning = await TrainingTrainerAssignment.create(
        {
          id: TTA_RUNNING_ID,
          training_id: TR_RUNNING_ID,
          trainer_profile_id: GRADY_PROFILE_ID,
          assignment_type: "PRIMARY",
          assigned_at: new Date("2026-11-18T08:00:00Z"),
          ended_at: null,
        },
        { transaction: tx }
      );
    }

    // Sessions (Session 1 today Nov 23, Session 2 tomorrow Nov 24)
    const SESS1_RUNNING_ID = "f1a2c3d4-0010-4000-8000-000000000031";
    const SESS2_RUNNING_ID = "f1a2c3d4-0010-4000-8000-000000000032";

    const sessionsRunning = [
      {
        id: SESS1_RUNNING_ID,
        training_id: TR_RUNNING_ID,
        session_number: 1,
        starts_at: new Date("2026-11-23T02:00:00.000Z"), // 09:00 WIB
        ends_at: new Date("2026-11-23T10:00:00.000Z"), // 17:00 WIB
        class_location: "OFFLINE",
        agenda: "Introduction to Power BI Desktop, Power Query & Data Modeling",
      },
      {
        id: SESS2_RUNNING_ID,
        training_id: TR_RUNNING_ID,
        session_number: 2,
        starts_at: new Date("2026-11-24T02:00:00.000Z"), // 09:00 WIB
        ends_at: new Date("2026-11-24T10:00:00.000Z"), // 17:00 WIB
        class_location: "OFFLINE",
        agenda: "Advanced DAX Calculations, Visualizations & Publishing",
      },
    ];

    for (const s of sessionsRunning) {
      const existing = await TrainingSession.findByPk(s.id, { transaction: tx });
      if (existing) {
        await existing.update(s, { transaction: tx });
      } else {
        await TrainingSession.create(s, { transaction: tx });
      }
    }

    // Room Bookings
    const RB1_RUNNING_ID = "f1a2c3d4-0010-4000-8000-000000000041";
    const RB2_RUNNING_ID = "f1a2c3d4-0010-4000-8000-000000000042";

    const bookingsRunning = [
      {
        id: RB1_RUNNING_ID,
        session_id: SESS1_RUNNING_ID,
        room_id: ROOM_DEMO,
        booking_name: "Power BI Fundamental - Hexindo Batch 2",
        detail_booking: "Session 1 - Demo Room",
        start_time: "09:00:00",
        end_time: "17:00:00",
      },
      {
        id: RB2_RUNNING_ID,
        session_id: SESS2_RUNNING_ID,
        room_id: ROOM_DEMO,
        booking_name: "Power BI Fundamental - Hexindo Batch 2",
        detail_booking: "Session 2 - Demo Room",
        start_time: "09:00:00",
        end_time: "17:00:00",
      },
    ];

    for (const b of bookingsRunning) {
      const existing = await BookingRoom.findByPk(b.id, { transaction: tx });
      if (existing) {
        await existing.update(b, { transaction: tx });
      } else {
        await BookingRoom.create(b, { transaction: tx });
      }
    }

    // Participants
    const participantsRunning = [
      {
        id: "f1a2c3d4-0010-4000-8000-000000000051",
        training_id: TR_RUNNING_ID,
        full_name: "Kartika Putri",
        student_subject: "fe6f69c3-65c0-4e9c-9492-9c2c8992139f",
      },
      {
        id: "f1a2c3d4-0010-4000-8000-000000000052",
        training_id: TR_RUNNING_ID,
        full_name: "Lukman Hakim",
        student_subject: "737cf226-63d0-4c1a-a1a5-c33316b74e6d",
      },
      {
        id: "f1a2c3d4-0010-4000-8000-000000000053",
        training_id: TR_RUNNING_ID,
        full_name: "Rizky Ananda",
        student_subject: "d76697d3-2db9-4740-8fac-1c374d22f066",
      },
      {
        id: "f1a2c3d4-0010-4000-8000-000000000054",
        training_id: TR_RUNNING_ID,
        full_name: "Budi Santoso",
        student_subject: "71d8ac07-e3d0-41d2-9d90-1e8b0a932419",
      },
      {
        id: "f1a2c3d4-0010-4000-8000-000000000055",
        training_id: TR_RUNNING_ID,
        full_name: "Citra Dewi",
        student_subject: "subj-f1a2c3d4-0009-5000-8000-000000000002",
      },
    ];

    for (const p of participantsRunning) {
      const existing = await Participant.findByPk(p.id, { transaction: tx });
      if (existing) {
        await existing.update(p, { transaction: tx });
      } else {
        await Participant.create(p, { transaction: tx });
      }
    }

    // Attendances for Session 1 (Today)
    const attendancesRunning = [
      {
        id: "f1a2c3d4-0010-4000-8000-000000000061",
        participant_id: "f1a2c3d4-0010-4000-8000-000000000051",
        session_id: SESS1_RUNNING_ID,
        status: "PRESENT",
        checkin_time: new Date("2026-11-23T01:55:00.000Z"),
      },
      {
        id: "f1a2c3d4-0010-4000-8000-000000000062",
        participant_id: "f1a2c3d4-0010-4000-8000-000000000052",
        session_id: SESS1_RUNNING_ID,
        status: "PRESENT",
        checkin_time: new Date("2026-11-23T01:58:00.000Z"),
      },
      {
        id: "f1a2c3d4-0010-4000-8000-000000000063",
        participant_id: "f1a2c3d4-0010-4000-8000-000000000053",
        session_id: SESS1_RUNNING_ID,
        status: "LATE",
        checkin_time: new Date("2026-11-23T02:25:00.000Z"),
      },
      {
        id: "f1a2c3d4-0010-4000-8000-000000000064",
        participant_id: "f1a2c3d4-0010-4000-8000-000000000054",
        session_id: SESS1_RUNNING_ID,
        status: "PRESENT",
        checkin_time: new Date("2026-11-23T02:01:00.000Z"),
      },
      {
        id: "f1a2c3d4-0010-4000-8000-000000000065",
        participant_id: "f1a2c3d4-0010-4000-8000-000000000055",
        session_id: SESS1_RUNNING_ID,
        status: "ABSENT",
        checkin_time: null,
      },
    ];

    for (const a of attendancesRunning) {
      const existing = await Attendance.findByPk(a.id, { transaction: tx });
      if (existing) {
        await existing.update(a, { transaction: tx });
      } else {
        await Attendance.create(a, { transaction: tx });
      }
    }

    // Pre-test & Post-test
    const ASS_PRE_RUNNING_ID = "f1a2c3d4-0010-4000-8000-000000000071";
    const ASS_POST_RUNNING_ID = "f1a2c3d4-0010-4000-8000-000000000072";

    const assessmentsRunning = [
      {
        id: ASS_PRE_RUNNING_ID,
        training_id: TR_RUNNING_ID,
        session_id: SESS1_RUNNING_ID,
        kind: "PRE_TEST",
        title: "Power BI Fundamental Pre-Assessment",
        questions: [
          { id: "q1", prompt: "What is Power Query used for?", choices: ["Data Transformation", "Game Design", "Operating System"], correctChoiceIndex: 0 },
          { id: "q2", prompt: "What language does DAX stand for?", choices: ["Data Analysis Expressions", "Direct Access XML", "Database Array Extension"], correctChoiceIndex: 0 },
        ],
        status: "PUBLISHED",
        opens_at: new Date("2026-11-23T01:00:00.000Z"),
        closes_at: new Date("2026-11-23T04:00:00.000Z"),
        published_at: new Date("2026-11-23T01:00:00.000Z"),
      },
      {
        id: ASS_POST_RUNNING_ID,
        training_id: TR_RUNNING_ID,
        session_id: SESS2_RUNNING_ID,
        kind: "POST_TEST",
        title: "Power BI Fundamental Post-Assessment",
        questions: [
          { id: "q1", prompt: "Which function calculates running totals?", choices: ["CALCULATE & FILTER", "SUMX ONLY", "NOW()"], correctChoiceIndex: 0 },
          { id: "q2", prompt: "What is a Star Schema?", choices: ["Fact & Dimension tables", "A graph database", "Celestial mapping"], correctChoiceIndex: 0 },
        ],
        status: "PUBLISHED",
        opens_at: new Date("2026-11-24T08:00:00.000Z"),
        closes_at: new Date("2026-11-24T12:00:00.000Z"),
        published_at: new Date("2026-11-23T01:00:00.000Z"),
      },
    ];

    for (const ass of assessmentsRunning) {
      const existing = await TrainingAssessment.findByPk(ass.id, { transaction: tx });
      if (existing) {
        await existing.update(ass, { transaction: tx });
      } else {
        await TrainingAssessment.create(ass, { transaction: tx });
      }
    }

    // Submissions for Pre-test
    const submissionsRunning = [
      {
        id: "f1a2c3d4-0010-4000-8000-000000000081",
        assessment_id: ASS_PRE_RUNNING_ID,
        participant_id: "f1a2c3d4-0010-4000-8000-000000000051",
        submitted_at: new Date("2026-11-23T02:10:00.000Z"),
        answers: { q1: "0", q2: "0" },
        score: 100,
      },
      {
        id: "f1a2c3d4-0010-4000-8000-000000000082",
        assessment_id: ASS_PRE_RUNNING_ID,
        participant_id: "f1a2c3d4-0010-4000-8000-000000000052",
        submitted_at: new Date("2026-11-23T02:15:00.000Z"),
        answers: { q1: "0", q2: "1" },
        score: 50,
      },
      {
        id: "f1a2c3d4-0010-4000-8000-000000000083",
        assessment_id: ASS_PRE_RUNNING_ID,
        participant_id: "f1a2c3d4-0010-4000-8000-000000000053",
        submitted_at: new Date("2026-11-23T02:30:00.000Z"),
        answers: { q1: "0", q2: "0" },
        score: 100,
      },
      {
        id: "f1a2c3d4-0010-4000-8000-000000000084",
        assessment_id: ASS_PRE_RUNNING_ID,
        participant_id: "f1a2c3d4-0010-4000-8000-000000000054",
        submitted_at: new Date("2026-11-23T02:12:00.000Z"),
        answers: { q1: "1", q2: "0" },
        score: 50,
      },
    ];

    for (const sub of submissionsRunning) {
      const existing = await TrainingAssessmentSubmission.findByPk(sub.id, { transaction: tx });
      if (existing) {
        await existing.update(sub, { transaction: tx });
      } else {
        await TrainingAssessmentSubmission.create(sub, { transaction: tx });
      }
    }

    // ClassMaterial
    const MAT_RUNNING_ID = "f1a2c3d4-0010-4000-8000-000000000091";
    let matRunning = await ClassMaterial.findByPk(MAT_RUNNING_ID, { transaction: tx });
    if (!matRunning) {
      await ClassMaterial.create(
        {
          id: MAT_RUNNING_ID,
          training_id: TR_RUNNING_ID,
          file_name: "[User Stories] PRJ-2026-010 Manulife Exit Form.pdf",
          material_url: "https://res.cloudinary.com/moswslil/image/authenticated/s--KHdTpYsQ--/v1794215350/course-practice-files/practice-2abe3b47-ec47-474d-bbca-43313ea918d9.pdf",
          uploaded_by_subject: GRADY_KEYCLOAK_SUB,
          shared_at: new Date("2026-11-23T01:30:00.000Z"),
        },
        { transaction: tx }
      );
    }

    console.log("Running training created successfully:", TR_RUNNING_ID);

    // -------------------------------------------------------------
    // 3. H-1 TRAINING (STARTING TOMORROW: 2026-11-24)
    // -------------------------------------------------------------
    console.log("\n--- Creating H-1 Training (Starting Tomorrow: 2026-11-24) ---");
    const RF_H1_ID = "f1a2c3d4-0011-4000-8000-000000000010";
    const TR_H1_ID = "f1a2c3d4-0011-4000-8000-000000000001";

    let rfH1 = await RequestForm.findByPk(RF_H1_ID, { transaction: tx });
    if (!rfH1) {
      rfH1 = await RequestForm.create(
        {
          id: RF_H1_ID,
          request_form_number: "RF-2026-0011",
          form_type: "REQUEST",
          training_title: "Advanced Threat Intelligence - Mandiri Batch 2",
          account_id: ACC_MANDIRI,
          training_type: "PRIVATE",
          number_student: 4,
          status: "APPROVED",
          approved_at: new Date("2026-11-16T09:00:00Z"),
          request_date: new Date("2026-11-12T09:00:00Z"),
        },
        { transaction: tx }
      );
    }

    let trH1 = await Training.findByPk(TR_H1_ID, { transaction: tx });
    const trH1Data = {
      id: TR_H1_ID,
      account_id: ACC_MANDIRI,
      name: "Advanced Threat Intelligence - Mandiri Batch 2",
      course_id: CRS_CYBER,
      syllabus_id: SYLLABUS_CYBER,
      request_form_id: RF_H1_ID,
      class_code: "E011",
      class_code_year: 2026,
      expected_students: 4,
      training_type: "PRIVATE",
      status: "SCHEDULED",
      trainer_report_note: null,
    };

    if (trH1) {
      await trH1.update(trH1Data, { transaction: tx });
    } else {
      trH1 = await Training.create(trH1Data, { transaction: tx });
    }

    // Training Trainer Assignment
    const TTA_H1_ID = "f1a2c3d4-0011-4000-8000-000000000020";
    let ttaH1 = await TrainingTrainerAssignment.findByPk(TTA_H1_ID, { transaction: tx });
    if (!ttaH1) {
      ttaH1 = await TrainingTrainerAssignment.create(
        {
          id: TTA_H1_ID,
          training_id: TR_H1_ID,
          trainer_profile_id: GRADY_PROFILE_ID,
          assignment_type: "PRIMARY",
          assigned_at: new Date("2026-11-19T08:00:00Z"),
          ended_at: null,
        },
        { transaction: tx }
      );
    }

    // Sessions (Session 1 tomorrow Nov 24, Session 2 Wednesday Nov 25)
    const SESS1_H1_ID = "f1a2c3d4-0011-4000-8000-000000000031";
    const SESS2_H1_ID = "f1a2c3d4-0011-4000-8000-000000000032";

    const sessionsH1 = [
      {
        id: SESS1_H1_ID,
        training_id: TR_H1_ID,
        session_number: 1,
        starts_at: new Date("2026-11-24T02:00:00.000Z"), // 09:00 WIB
        ends_at: new Date("2026-11-24T10:00:00.000Z"), // 17:00 WIB
        class_location: "OFFLINE",
        agenda: "Threat Intelligence Foundations, MITRE ATT&CK Mapping & Threat Modeling",
      },
      {
        id: SESS2_H1_ID,
        training_id: TR_H1_ID,
        session_number: 2,
        starts_at: new Date("2026-11-25T02:00:00.000Z"), // 09:00 WIB
        ends_at: new Date("2026-11-25T10:00:00.000Z"), // 17:00 WIB
        class_location: "OFFLINE",
        agenda: "Incident Response Simulation, Memory Forensics & Containment Strategies",
      },
    ];

    for (const s of sessionsH1) {
      const existing = await TrainingSession.findByPk(s.id, { transaction: tx });
      if (existing) {
        await existing.update(s, { transaction: tx });
      } else {
        await TrainingSession.create(s, { transaction: tx });
      }
    }

    // Room Bookings
    const RB1_H1_ID = "f1a2c3d4-0011-4000-8000-000000000041";
    const RB2_H1_ID = "f1a2c3d4-0011-4000-8000-000000000042";

    const bookingsH1 = [
      {
        id: RB1_H1_ID,
        session_id: SESS1_H1_ID,
        room_id: ROOM_PLACARD,
        booking_name: "Advanced Threat Intelligence - Mandiri Batch 2",
        detail_booking: "Session 1 - Placard Room",
        start_time: "09:00:00",
        end_time: "17:00:00",
      },
      {
        id: RB2_H1_ID,
        session_id: SESS2_H1_ID,
        room_id: ROOM_PLACARD,
        booking_name: "Advanced Threat Intelligence - Mandiri Batch 2",
        detail_booking: "Session 2 - Placard Room",
        start_time: "09:00:00",
        end_time: "17:00:00",
      },
    ];

    for (const b of bookingsH1) {
      const existing = await BookingRoom.findByPk(b.id, { transaction: tx });
      if (existing) {
        await existing.update(b, { transaction: tx });
      } else {
        await BookingRoom.create(b, { transaction: tx });
      }
    }

    // Participants
    const participantsH1 = [
      {
        id: "f1a2c3d4-0011-4000-8000-000000000051",
        training_id: TR_H1_ID,
        full_name: "Aditya Pratama",
        student_subject: "431c984a-9d6b-4790-a149-c2ab87490cd4",
      },
      {
        id: "f1a2c3d4-0011-4000-8000-000000000052",
        training_id: TR_H1_ID,
        full_name: "Budi Santoso",
        student_subject: "cdeaaa5b-6be6-4413-80f5-fdbb8dd8b7f3",
      },
      {
        id: "f1a2c3d4-0011-4000-8000-000000000053",
        training_id: TR_H1_ID,
        full_name: "Citra Dewi",
        student_subject: "25fc400d-bd23-4cd1-bcd0-b07e10a6613e",
      },
      {
        id: "f1a2c3d4-0011-4000-8000-000000000054",
        training_id: TR_H1_ID,
        full_name: "Dedi Gunawan",
        student_subject: "59816b23-717a-4b80-86ec-d3977deb8153",
      },
    ];

    for (const p of participantsH1) {
      const existing = await Participant.findByPk(p.id, { transaction: tx });
      if (existing) {
        await existing.update(p, { transaction: tx });
      } else {
        await Participant.create(p, { transaction: tx });
      }
    }

    // Assessments (Pre-test and Post-test ready)
    const ASS_PRE_H1_ID = "f1a2c3d4-0011-4000-8000-000000000071";
    const ASS_POST_H1_ID = "f1a2c3d4-0011-4000-8000-000000000072";

    const assessmentsH1 = [
      {
        id: ASS_PRE_H1_ID,
        training_id: TR_H1_ID,
        session_id: SESS1_H1_ID,
        kind: "PRE_TEST",
        title: "Threat Intelligence Pre-Assessment",
        questions: [
          { id: "q1", prompt: "What is an IOC?", choices: ["Indicator of Compromise", "Internal Operating Condition", "Index of Cyber"], correctChoiceIndex: 0 },
        ],
        status: "PUBLISHED",
        opens_at: new Date("2026-11-24T01:00:00.000Z"),
        closes_at: new Date("2026-11-24T04:00:00.000Z"),
        published_at: new Date("2026-11-20T08:00:00.000Z"),
      },
      {
        id: ASS_POST_H1_ID,
        training_id: TR_H1_ID,
        session_id: SESS2_H1_ID,
        kind: "POST_TEST",
        title: "Threat Intelligence Final Assessment",
        questions: [
          { id: "q1", prompt: "Which MITRE tactic covers persistence?", choices: ["Persistence (TA0003)", "Reconnaissance (TA0043)", "Execution (TA0002)"], correctChoiceIndex: 0 },
        ],
        status: "PUBLISHED",
        opens_at: new Date("2026-11-25T08:00:00.000Z"),
        closes_at: new Date("2026-11-25T12:00:00.000Z"),
        published_at: new Date("2026-11-20T08:00:00.000Z"),
      },
    ];

    for (const ass of assessmentsH1) {
      const existing = await TrainingAssessment.findByPk(ass.id, { transaction: tx });
      if (existing) {
        await existing.update(ass, { transaction: tx });
      } else {
        await TrainingAssessment.create(ass, { transaction: tx });
      }
    }

    // ClassMaterial
    const MAT_H1_ID = "f1a2c3d4-0011-4000-8000-000000000091";
    let matH1 = await ClassMaterial.findByPk(MAT_H1_ID, { transaction: tx });
    if (!matH1) {
      await ClassMaterial.create(
        {
          id: MAT_H1_ID,
          training_id: TR_H1_ID,
          file_name: "Mandiri_CyberSec_Lab_Practice.pdf",
          material_url: "https://res.cloudinary.com/moswslil/raw/upload/v1731211200/Mandiri_CyberSec_Lab_Practice.pdf",
          uploaded_by_subject: GRADY_KEYCLOAK_SUB,
          shared_at: new Date("2026-11-23T01:30:00.000Z"),
        },
        { transaction: tx }
      );
    }

    console.log("H-1 training created successfully:", TR_H1_ID);
  });

  console.log("\n=== ALL SEEDING COMPLETED SUCCESSFULLY! ===");
  process.exit(0);
}

main().catch((err) => {
  console.error("Seeding failed:", err);
  process.exit(1);
});
