const { randomUUID } = require("crypto");
const { sequelize } = require("./dist/database/sequelize.js");
const {
  Training,
  Participant,
  TrainerProfile,
  TrainerParticipantAssessment,
  Evaluation,
} = require("./dist/database/models/index.js");

const TRAINING_ID = "f1a2c3d4-0009-4000-8000-000000000001";
const TRAINER_ID = "20000000-0000-4000-8000-000000000001";

const DUMMY_DATA = [
  {
    participantId: "f1a2c3d4-0009-4000-8000-000000000001", // Budi Santoso
    assessmentScores: {
      participation: 5,
      comprehension: 5,
      diligence: 5,
      attendance: 5,
      computer_proficiency: 4,
      independence: 5,
      detail_oriented: 4,
      work_efficiency: 5,
    },
    trainerNote:
      "Budi menunjukkan keaktifan yang luar biasa dalam diskusi kelompok dan penguasaan teknik komunikasi asertif yang sangat baik.",
    evalRatings: {
      overall: 5,
      instructor_understanding: 5,
      instructor_presentation: 5,
      class_manual: 5,
      impression_company: 5,
      customer_services: 4,
    },
    recommend: "Yes",
    bestThing:
      "Penyampaian materi oleh instruktur sangat jelas, komunikatif, dan banyak contoh kasus nyata di tempat kerja.",
    changeThing:
      "Waktu roleplay interaktif bisa diperpanjang agar setiap peserta punya waktu lebih banyak untuk simulasi.",
    additionalCourses: "Advanced Negotiation and Conflict Resolution",
    additionalComments:
      "Secara keseluruhan pelatihan sangat berbobot dan membuka wawasan baru tentang komunikasi kerja.",
  },
  {
    participantId: "f1a2c3d4-0009-4000-8000-000000000002", // Citra Dewi
    assessmentScores: {
      participation: 4,
      comprehension: 5,
      diligence: 4,
      attendance: 5,
      computer_proficiency: 5,
      independence: 4,
      detail_oriented: 5,
      work_efficiency: 4,
    },
    trainerNote:
      "Citra sangat cermat dalam menyusun materi presentasi dan memiliki empati tinggi saat sesi active listening.",
    evalRatings: {
      overall: 5,
      instructor_understanding: 5,
      instructor_presentation: 5,
      class_manual: 4,
      impression_company: 5,
      customer_services: 4,
    },
    recommend: "Yes",
    bestThing:
      "Sesi active listening dan teknik feedback yang langsung dipraktikkan bersama rekan tim.",
    changeThing:
      "Bisa diberikan handbook saku ringkas sebagai panduan cepat setelah training.",
    additionalCourses: "Public Speaking & Executive Presentation",
    additionalComments:
      "Instruktur sangat ramah dan sabar menjawab pertanyaan-pertanyaan sulit dari peserta.",
  },
  {
    participantId: "f1a2c3d4-0009-4000-8000-000000000003", // Dewi Lestari
    assessmentScores: {
      participation: 4,
      comprehension: 4,
      diligence: 5,
      attendance: 5,
      computer_proficiency: 4,
      independence: 4,
      detail_oriented: 4,
      work_efficiency: 4,
    },
    trainerNote:
      "Dewi konsisten hadir tepat waktu, menunjukkan keseriusan belajar yang tinggi, dan berkontribusi positif dalam kelompok.",
    evalRatings: {
      overall: 4,
      instructor_understanding: 5,
      instructor_presentation: 4,
      class_manual: 4,
      impression_company: 5,
      customer_services: 5,
    },
    recommend: "Yes",
    bestThing:
      "Studi kasus yang relevan dan materi presentasi yang visual serta mudah dipahami.",
    changeThing:
      "Pemberian materi sebelum kelas agar bisa dibaca terlebih dahulu.",
    additionalCourses: "Assertive Communication for Team Leaders",
    additionalComments:
      "Fasilitas kelas dan konsumsi yang disediakan ExecuTrain sangat memuaskan.",
  },
  {
    participantId: "f1a2c3d4-0009-4000-8000-000000000004", // Eko Prasetyo
    assessmentScores: {
      participation: 5,
      comprehension: 5,
      diligence: 5,
      attendance: 5,
      computer_proficiency: 5,
      independence: 5,
      detail_oriented: 5,
      work_efficiency: 5,
    },
    trainerNote:
      "Eko sangat menonjol dalam pemecahan konflik dan kemampuan negosiasi persuasif selama simulasi studi kasus.",
    evalRatings: {
      overall: 5,
      instructor_understanding: 5,
      instructor_presentation: 5,
      class_manual: 5,
      impression_company: 5,
      customer_services: 5,
    },
    recommend: "Yes",
    bestThing:
      "Instruktur menguasai subjek dengan sangat mendalam dan mampu membangun suasana kelas yang hidup.",
    changeThing: "Semuanya sudah sangat baik dan sesuai ekspektasi.",
    additionalCourses: "Strategic Leadership Communication",
    additionalComments:
      "Salah satu pelatihan terbaik yang pernah saya ikuti. Sangat direkomendasikan!",
  },
  {
    participantId: "f1a2c3d4-0009-4000-8000-000000000005", // Fitri Handayani
    assessmentScores: {
      participation: 4,
      comprehension: 4,
      diligence: 5,
      attendance: 5,
      computer_proficiency: 4,
      independence: 4,
      detail_oriented: 4,
      work_efficiency: 4,
    },
    trainerNote:
      "Fitri menunjukkan peningkatan rasa percaya diri yang signifikan saat berbicara di depan forum kelas.",
    evalRatings: {
      overall: 4,
      instructor_understanding: 5,
      instructor_presentation: 4,
      class_manual: 5,
      impression_company: 4,
      customer_services: 5,
    },
    recommend: "Yes",
    bestThing:
      "Metode pengajaran yang menyenangkan dan latihan mengatasi hambatan komunikasi antardepartemen.",
    changeThing: "Ruangan sedikit terlalu dingin pada saat sesi siang.",
    additionalCourses: "Effective Business Writing & Email Etiquette",
    additionalComments: "Tim support ExecuTrain sangat sigap membantu.",
  },
  {
    participantId: "f1a2c3d4-0009-4000-8000-000000000006", // Gunawan Wibowo
    assessmentScores: {
      participation: 5,
      comprehension: 4,
      diligence: 5,
      attendance: 5,
      computer_proficiency: 4,
      independence: 4,
      detail_oriented: 4,
      work_efficiency: 4,
    },
    trainerNote:
      "Gunawan sangat komunikatif dan aktif memberikan feedback konstruktif kepada rekan-rekan peserta lainnya.",
    evalRatings: {
      overall: 5,
      instructor_understanding: 5,
      instructor_presentation: 5,
      class_manual: 5,
      impression_company: 5,
      customer_services: 4,
    },
    recommend: "Yes",
    bestThing:
      "Roleplay simulasi negosiasi dan teknik de-eskalasi emosi saat menghadapi percakapan sulit.",
    changeThing:
      "Tambahan video rekaman praktik agar bisa dievaluasi mandiri.",
    additionalCourses: "Interpersonal Influence & Persuasion",
    additionalComments:
      "Materi langsung bisa saya terapkan dalam rapat tim mingguan.",
  },
  {
    participantId: "f1a2c3d4-0009-4000-8000-000000000007", // Hani Suryani
    assessmentScores: {
      participation: 4,
      comprehension: 4,
      diligence: 4,
      attendance: 5,
      computer_proficiency: 4,
      independence: 4,
      detail_oriented: 5,
      work_efficiency: 4,
    },
    trainerNote:
      "Hani memiliki ketelitian kerja yang baik dan mampu mengaplikasikan framework komunikasi DESC dengan tepat.",
    evalRatings: {
      overall: 4,
      instructor_understanding: 4,
      instructor_presentation: 5,
      class_manual: 4,
      impression_company: 4,
      customer_services: 5,
    },
    recommend: "Yes",
    bestThing:
      "Struktur kurikulum yang sistematis mulai dari dasar hingga penanganan konflik yang kompleks.",
    changeThing:
      "Contoh kasus untuk industri alat berat / pertambangan bisa diperbanyak.",
    additionalCourses:
      "Cross-Cultural Communication in Multinational Companies",
    additionalComments:
      "Instruktur sangat apresiatif terhadap setiap opini yang disampaikan peserta.",
  },
  {
    participantId: "f1a2c3d4-0009-4000-8000-000000000008", // Irfan Hakim
    assessmentScores: {
      participation: 4,
      comprehension: 4,
      diligence: 5,
      attendance: 5,
      computer_proficiency: 4,
      independence: 4,
      detail_oriented: 4,
      work_efficiency: 4,
    },
    trainerNote:
      "Irfan aktif berdiskusi dan menunjukkan pemahaman yang solid terhadap manajemen konflik di lingkungan kerja.",
    evalRatings: {
      overall: 5,
      instructor_understanding: 5,
      instructor_presentation: 4,
      class_manual: 5,
      impression_company: 5,
      customer_services: 4,
    },
    recommend: "Yes",
    bestThing:
      "Diskusi interaktif dan wawasan psikologi komunikasi di balik bahasa tubuh serta intonasi.",
    changeThing: "Tidak ada, sudah memuaskan.",
    additionalCourses: "Emotional Intelligence (EQ) for Managers",
    additionalComments: "Pengalaman belajar yang sangat memuaskan di ExecuTrain.",
  },
  {
    participantId: "227e225d-f9ea-4866-83f0-72dd67d66b0d", // Rizky Ananda
    assessmentScores: {
      participation: 5,
      comprehension: 5,
      diligence: 5,
      attendance: 5,
      computer_proficiency: 5,
      independence: 5,
      detail_oriented: 5,
      work_efficiency: 5,
    },
    trainerNote:
      "Rizky tampil sebagai pemimpin kelompok yang efektif, sangat artikulatif, dan menguasai seluruh materi pelatihan dengan sangat baik.",
    evalRatings: {
      overall: 5,
      instructor_understanding: 5,
      instructor_presentation: 5,
      class_manual: 5,
      impression_company: 5,
      customer_services: 5,
    },
    recommend: "Yes",
    bestThing:
      "Kombinasi teori 7 Cs of Communication dengan simulasi studi kasus nyata yang sangat aplikatif.",
    changeThing:
      "Waktu training bisa dijadikan 3 hari agar eksplorasi studi kasus lebih leluasa.",
    additionalCourses: "High-Impact Leadership & Change Management",
    additionalComments:
      "Pelatihan ini sangat direkomendasikan bagi seluruh PIC dan level supervisor di Hexindo.",
  },
];

async function seed() {
  console.log("Seeding evaluations and trainer assessments for training:", TRAINING_ID);

  await sequelize.transaction(async (tx) => {
    // 1. Update Training.trainer_report_note
    await Training.update(
      {
        trainer_report_note:
          "Seluruh peserta dari PT Hexindo Adiperkasa menunjukkan antusiasme dan komitmen yang sangat tinggi sepanjang pelatihan Communication Fundamentals. Terjadi peningkatan rata-rata pemahaman konsep sebesar +28.3% dari pre-test ke post-test. Sesi praktik roleplay dan simulasi penanganan konflik berjalan sangat dinamis dan interaktif.",
      },
      { where: { id: TRAINING_ID }, transaction: tx }
    );

    for (const item of DUMMY_DATA) {
      // 2. Upsert TrainerParticipantAssessment
      const existingAss = await TrainerParticipantAssessment.findOne({
        where: { training_id: TRAINING_ID, participant_id: item.participantId },
        transaction: tx,
      });

      if (existingAss) {
        await existingAss.update(
          {
            scores: item.assessmentScores,
            note: item.trainerNote,
            trainer_profile_id: TRAINER_ID,
            assessed_at: new Date("2026-10-28T16:00:00Z"),
          },
          { transaction: tx }
        );
      } else {
        await TrainerParticipantAssessment.create(
          {
            id: randomUUID(),
            training_id: TRAINING_ID,
            participant_id: item.participantId,
            trainer_profile_id: TRAINER_ID,
            scores: item.assessmentScores,
            note: item.trainerNote,
            assessed_at: new Date("2026-10-28T16:00:00Z"),
          },
          { transaction: tx }
        );
      }

      // 3. Upsert Evaluation
      const ratings = item.evalRatings;
      const scoreValues = Object.values(ratings);
      const avgScore =
        Math.round(
          (scoreValues.reduce((a, b) => a + b, 0) / scoreValues.length) * 100
        ) / 100;

      const feedback = {
        ratings,
        recommend: item.recommend,
        bestThing: item.bestThing,
        changeThing: item.changeThing,
        additionalCourses: item.additionalCourses,
        additionalComments: item.additionalComments,
      };

      const existingEval = await Evaluation.findOne({
        where: { training_id: TRAINING_ID, participant_id: item.participantId },
        transaction: tx,
      });

      if (existingEval) {
        await existingEval.update(
          {
            score: avgScore,
            comment: item.bestThing.substring(0, 250),
            feedback,
            submitted_at: new Date("2026-10-28T16:30:00Z"),
          },
          { transaction: tx }
        );
      } else {
        await Evaluation.create(
          {
            id: randomUUID(),
            training_id: TRAINING_ID,
            participant_id: item.participantId,
            score: avgScore,
            comment: item.bestThing.substring(0, 250),
            feedback,
            submitted_at: new Date("2026-10-28T16:30:00Z"),
          },
          { transaction: tx }
        );
      }
    }
  });

  console.log("Seeding complete! Successfully added assessments and evaluations for all 9 participants.");
  process.exit(0);
}

seed().catch((err) => {
  console.error("Seeding failed:", err);
  process.exit(1);
});
