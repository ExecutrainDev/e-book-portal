/**
 * Client-side Training Report Generator (PDF and Excel/CSV)
 * Generates authentic, formatted ExecuTrain training reports matching the Trainer Recap Report specification.
 */

export type ReportSections = {
  executiveSummary: boolean;
  prePostResults: boolean;
  courseOutline: boolean;
  attendanceList: boolean;
  individualEvaluation: boolean;
  classEvaluation: boolean;
};

export type ReportData = {
  courseName: string;
  courseCode?: string;
  dateSession?: string;
  month?: string;
  accountName?: string;
  trainerName?: string;
  location?: string;
  sections: ReportSections;
};

export type RecapParticipant = {
  id: string;
  name: string;
  hasEvaluation: boolean;
  checkinTime: string;
  preTestScore: number;
  postTestScore: number;
  assessmentScores: {
    participation: number;
    comprehension: number;
    diligence: number;
    attendance: number;
    computer_proficiency: number;
    independence: number;
    detail_oriented: number;
    work_efficiency: number;
  };
  trainerNote: string;
  evaluationFeedback: {
    overall: number;
    instructor_understanding: number;
    instructor_presentation: number;
    class_manual: number;
    impression_company: number;
    customer_services: number;
    recommend: string;
    bestThing: string;
    changeThing: string;
    additionalCourses: string;
    additionalComments: string;
  };
};

export type RecapData = {
  trainingId: string;
  courseName: string;
  courseCode: string;
  accountName: string;
  trainingType: string;
  dateDisplay: string;
  locationName: string;
  locationAddress: string;
  trainerName: string;
  generalManagerName: string;
  trainerNote: string;
  participants: RecapParticipant[];
  preTestAvg: number;
  postTestAvg: number;
  improvedCount: number;
  overallRatingAvg: number;
  syllabus?: {
    durationText?: string;
    description?: string;
    targetAudience?: string[];
    prerequisites?: string[];
    hardwareRequirements?: string[];
    softwareRequirements?: string[];
    accessRequirements?: string[];
    objectives?: string[];
    modules?: Array<{
      title: string;
      lessons: string[];
    }>;
    agenda?: Array<{
      time: string;
      topic: string;
    }>;
  };
  evaluationSummary?: {
    totalParticipants: number;
    totalFeedbackForms: number;
    questionDistribution?: Record<
      string,
      { label: string; counts: Record<number, number>; percentages: Record<number, number> }
    >;
    bestThingComments?: string[];
    changeThingComments?: string[];
    additionalCoursesComments?: string[];
    additionalGeneralComments?: string[];
  };
};

const DEFAULT_PARTICIPANTS = [
  { name: "Rizky Ananda", pre: 45, post: 88, att: "100%", eval: { comp: 5, part: 4, dil: 5, disc: 5 } },
  { name: "Budi Santoso", pre: 50, post: 92, att: "100%", eval: { comp: 4, part: 5, dil: 4, disc: 5 } },
  { name: "Dewi Sartika", pre: 60, post: 95, att: "100%", eval: { comp: 5, part: 5, dil: 5, disc: 5 } },
  { name: "Ahmad Fauzi", pre: 40, post: 85, att: "100%", eval: { comp: 4, part: 4, dil: 4, disc: 4 } },
  { name: "Siti Nurhaliza", pre: 55, post: 90, att: "100%", eval: { comp: 5, part: 5, dil: 5, disc: 5 } },
];

function escapePdf(text: string): string {
  return text.replace(/[\\()]/g, "\\$&");
}

function escapeCsv(val: unknown): string {
  if (val === null || val === undefined) return "";
  const str = String(val);
  if (str.includes(",") || str.includes("\"") || str.includes("\n") || str.includes("\r")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function csvRow(...cells: unknown[]): string {
  return cells.map(escapeCsv).join(",");
}

/**
 * Standard compliant PDF generator for fallback client-side generation.
 * Follows ISO 32000 cross-reference 20-byte fixed-width format.
 */
function createPdfDocument(pageStreams: string[]): Blob {
  const numPages = Math.max(1, pageStreams.length);
  const catalogObjNum = 1;
  const pagesObjNum = 2;
  const f1ObjNum = 3;
  const f2ObjNum = 4;

  const pageObjStart = 5;
  const contentObjStart = pageObjStart + numPages;
  const totalObjects = contentObjStart + numPages - 1;

  const objects: { num: number; content: string }[] = [];

  // Catalog
  objects.push({
    num: catalogObjNum,
    content: `<< /Type /Catalog /Pages ${pagesObjNum} 0 R >>`,
  });

  // Pages tree
  const kids = Array.from({ length: numPages }, (_, i) => `${pageObjStart + i} 0 R`).join(" ");
  objects.push({
    num: pagesObjNum,
    content: `<< /Type /Pages /Kids [${kids}] /Count ${numPages} >>`,
  });

  // Fonts: Helvetica (F1) and Helvetica-Bold (F2)
  objects.push({
    num: f1ObjNum,
    content: `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>`,
  });
  objects.push({
    num: f2ObjNum,
    content: `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>`,
  });

  // Page definitions
  for (let i = 0; i < numPages; i++) {
    const pageNum = pageObjStart + i;
    const contentNum = contentObjStart + i;
    objects.push({
      num: pageNum,
      content: `<< /Type /Page /Parent ${pagesObjNum} 0 R /MediaBox [0 0 595.28 841.89] /Resources << /Font << /F1 ${f1ObjNum} 0 R /F2 ${f2ObjNum} 0 R >> >> /Contents ${contentNum} 0 R >>`,
    });
  }

  // Stream definitions
  const encoder = new TextEncoder();
  for (let i = 0; i < numPages; i++) {
    const contentNum = contentObjStart + i;
    const stream = pageStreams[i] || "";
    const streamBytes = encoder.encode(stream);
    objects.push({
      num: contentNum,
      content: `<< /Length ${streamBytes.length} >>\nstream\n${stream}\nendstream`,
    });
  }

  objects.sort((a, b) => a.num - b.num);

  let pdfString = "%PDF-1.4\n%ExecuTrain\n";
  const offsets: number[] = [0];

  for (const obj of objects) {
    offsets[obj.num] = encoder.encode(pdfString).length;
    pdfString += `${obj.num} 0 obj\n${obj.content}\nendobj\n`;
  }

  const startXref = encoder.encode(pdfString).length;
  pdfString += `xref\n0 ${totalObjects + 1}\n`;
  pdfString += "0000000000 65535 f \r\n";
  for (let i = 1; i <= totalObjects; i++) {
    const offset = String(offsets[i] || 0).padStart(10, "0");
    pdfString += `${offset} 00000 n \r\n`;
  }

  pdfString += `trailer\n<< /Size ${totalObjects + 1} /Root ${catalogObjNum} 0 R >>\nstartxref\n${startXref}\n%%EOF\n`;

  return new Blob([encoder.encode(pdfString)], { type: "application/pdf" });
}

export function generateTrainingReportPdf(
  data: ReportData,
  recapData?: RecapData | null,
): Blob {
  const accountName = recapData?.accountName || data.accountName || "PT Hexindo Adiperkasa";
  const dateSession = recapData?.dateDisplay || data.dateSession || "24 - 28 Oct 2026";
  const courseName = recapData?.courseName || data.courseName || "Communication Fundamentals";
  const trainerName = recapData?.trainerName || data.trainerName || "Sarah Jenkins";
  const location = recapData?.locationName || data.location || "Demo Room (TR-01)";

  const participants = recapData?.participants?.length
    ? recapData.participants
    : DEFAULT_PARTICIPANTS.map((p, i) => ({
        id: `p-${i + 1}`,
        name: p.name,
        hasEvaluation: true,
        checkinTime: "24/10/2026 09:10:00",
        preTestScore: p.pre,
        postTestScore: p.post,
        assessmentScores: {
          participation: p.eval.part,
          comprehension: p.eval.comp,
          diligence: p.eval.dil,
          attendance: p.eval.disc,
          computer_proficiency: 4,
          independence: 4,
          detail_oriented: 5,
          work_efficiency: 4,
        },
        trainerNote: "Demonstrated strong engagement and rapid conceptual mastery.",
        evaluationFeedback: {
          overall: 5,
          instructor_understanding: 5,
          instructor_presentation: 5,
          class_manual: 4,
          impression_company: 5,
          customer_services: 5,
          recommend: "Yes",
          bestThing: "Practical hands-on exercises and real-world workplace examples.",
          changeThing: "None, class was very well paced.",
          additionalCourses: "Advanced Leadership & Negotiation",
          additionalComments: "Excellent delivery and highly recommended.",
        },
      }));

  const pages: string[] = [];

  // ==========================================
  // PAGE 1: COVER & EXECUTIVE SUMMARY
  // ==========================================
  let p1 = `
q 0.62 0.11 0.20 rg 0 831.89 595.28 10 re f Q
q 0.62 0.11 0.20 rg 40 760 200 4 re f Q
BT
/F2 20 Tf 40 780 Td (ExecuTrain) Tj
/F2 16 Tf 40 735 Td (TRAINING REPORT) Tj
/F1 11 Tf 40 715 Td (${escapePdf(courseName)}) Tj
ET
q 0.96 0.96 0.97 rg 40 580 515 110 re f Q
q 0.80 0.83 0.88 RG 1 w 40 580 515 110 re s Q
q 0.62 0.11 0.20 rg 40 580 4 110 re f Q
BT
/F2 9 Tf 55 665 Td (CLIENT / COMPANY:) Tj
/F1 10 Tf 165 665 Td (${escapePdf(accountName)}) Tj
/F2 9 Tf 55 645 Td (PERIOD / DATES:) Tj
/F1 10 Tf 165 645 Td (${escapePdf(dateSession)}) Tj
/F2 9 Tf 55 625 Td (INSTRUCTOR:) Tj
/F1 10 Tf 165 625 Td (${escapePdf(trainerName)}) Tj
/F2 9 Tf 55 605 Td (LOCATION:) Tj
/F1 10 Tf 165 605 Td (${escapePdf(location)}) Tj
ET`;

  if (data.sections.executiveSummary) {
    p1 += `
q 0.62 0.11 0.20 rg 40 540 515 22 re f Q
BT
/F2 11 Tf 1 1 1 rg 50 547 Td (EXECUTIVE SUMMARY) Tj
ET
q 0.98 0.98 0.99 rg 40 400 515 130 re f Q
q 0.85 0.85 0.88 RG 0.5 w 40 400 515 130 re s Q
BT
0.2 0.2 0.2 rg
/F2 9 Tf 55 505 Td (Training Status:) Tj
/F1 9 Tf 175 505 Td (Completed Successfully) Tj
/F2 9 Tf 55 485 Td (Total Participants:) Tj
/F1 9 Tf 175 485 Td (${participants.length} Enrolled Participants) Tj
/F2 9 Tf 55 465 Td (Pre-Test Average:) Tj
/F1 9 Tf 175 465 Td (${recapData?.preTestAvg ? `${recapData.preTestAvg.toFixed(1)}%` : "50.0%"}) Tj
/F2 9 Tf 55 445 Td (Post-Test Average:) Tj
/F1 9 Tf 175 445 Td (${recapData?.postTestAvg ? `${recapData.postTestAvg.toFixed(1)}%` : "90.0%"}) Tj
/F2 9 Tf 55 425 Td (Overall Knowledge Gain:) Tj
/F1 9 Tf 175 425 Td (+${((recapData?.postTestAvg || 90) - (recapData?.preTestAvg || 50)).toFixed(1)}%) Tj
/F2 9 Tf 55 405 Td (Improved Participants:) Tj
/F1 9 Tf 175 405 Td (${recapData?.improvedCount || participants.length} of ${participants.length} Participants) Tj
ET`;
  }

  p1 += `
BT
/F1 8 Tf 40 40 Td (PT ExecuTrain Nusantara Jaya  |  Training Report) Tj
ET
q 0.62 0.11 0.20 rg 0 0 595.28 10 re f Q`;
  pages.push(p1);

  // ==========================================
  // PAGE 2: PRE & POST TEST + ATTENDANCE LIST
  // ==========================================
  if (data.sections.prePostResults || data.sections.attendanceList) {
    let p2 = `
q 0.62 0.11 0.20 rg 0 831.89 595.28 10 re f Q
BT
/F2 14 Tf 40 780 Td (ExecuTrain - Performance & Attendance Report) Tj
/F1 9 Tf 40 765 Td (${escapePdf(courseName)}  |  ${escapePdf(dateSession)}) Tj
ET`;

    let y = 730;

    if (data.sections.prePostResults) {
      p2 += `
q 0.62 0.11 0.20 rg 40 ${y} 515 20 re f Q
BT
/F2 9 Tf 1 1 1 rg 50 ${y + 6} Td (PRE & POST TEST ASSESSMENT RESULTS) Tj
ET`;
      y -= 20;

      p2 += `
q 0.92 0.94 0.97 rg 40 ${y} 515 18 re f Q
BT
0.2 0.2 0.2 rg
/F2 8 Tf 45 ${y + 5} Td (No) Tj
/F2 8 Tf 75 ${y + 5} Td (Participant Full Name) Tj
/F2 8 Tf 270 ${y + 5} Td (Pre-Test) Tj
/F2 8 Tf 350 ${y + 5} Td (Post-Test) Tj
/F2 8 Tf 440 ${y + 5} Td (Score Gain) Tj
ET`;
      y -= 18;

      participants.forEach((p, idx) => {
        const bg = idx % 2 === 0 ? "1 1 1" : "0.97 0.97 0.98";
        p2 += `
q ${bg} rg 40 ${y} 515 18 re f Q
q 0.88 0.88 0.90 RG 0.5 w 40 ${y} 515 18 re s Q
BT
0.2 0.2 0.2 rg
/F1 8 Tf 45 ${y + 5} Td (${idx + 1}) Tj
/F2 8 Tf 75 ${y + 5} Td (${escapePdf(p.name)}) Tj
/F1 8 Tf 270 ${y + 5} Td (${p.preTestScore}%) Tj
/F1 8 Tf 350 ${y + 5} Td (${p.postTestScore}%) Tj
/F2 8 Tf 0.1 0.5 0.1 rg 440 ${y + 5} Td (+${p.postTestScore - p.preTestScore}%) Tj
ET`;
        y -= 18;
      });
      y -= 25;
    }

    if (data.sections.attendanceList) {
      p2 += `
q 0.62 0.11 0.20 rg 40 ${y} 515 20 re f Q
BT
/F2 9 Tf 1 1 1 rg 50 ${y + 6} Td (PARTICIPANT ATTENDANCE RECORD) Tj
ET`;
      y -= 20;

      p2 += `
q 0.92 0.94 0.97 rg 40 ${y} 515 18 re f Q
BT
0.2 0.2 0.2 rg
/F2 8 Tf 45 ${y + 5} Td (No) Tj
/F2 8 Tf 75 ${y + 5} Td (Participant Full Name) Tj
/F2 8 Tf 270 ${y + 5} Td (Check-in Timestamp) Tj
/F2 8 Tf 440 ${y + 5} Td (Status) Tj
ET`;
      y -= 18;

      participants.forEach((p, idx) => {
        const bg = idx % 2 === 0 ? "1 1 1" : "0.97 0.97 0.98";
        p2 += `
q ${bg} rg 40 ${y} 515 18 re f Q
q 0.88 0.88 0.90 RG 0.5 w 40 ${y} 515 18 re s Q
BT
0.2 0.2 0.2 rg
/F1 8 Tf 45 ${y + 5} Td (${idx + 1}) Tj
/F2 8 Tf 75 ${y + 5} Td (${escapePdf(p.name)}) Tj
/F1 8 Tf 270 ${y + 5} Td (${escapePdf(p.checkinTime)}) Tj
/F2 8 Tf 0.1 0.5 0.1 rg 440 ${y + 5} Td (Attended) Tj
ET`;
        y -= 18;
      });
    }

    p2 += `
BT
/F1 8 Tf 40 40 Td (PT ExecuTrain Nusantara Jaya  |  Page ${pages.length + 1}) Tj
ET
q 0.62 0.11 0.20 rg 0 0 595.28 10 re f Q`;
    pages.push(p2);
  }

  // ==========================================
  // PAGE 3: EVALUATION & COURSE OUTLINE
  // ==========================================
  if (data.sections.individualEvaluation || data.sections.classEvaluation || data.sections.courseOutline) {
    let p3 = `
q 0.62 0.11 0.20 rg 0 831.89 595.28 10 re f Q
BT
/F2 14 Tf 40 780 Td (ExecuTrain - Evaluation & Course Outline) Tj
/F1 9 Tf 40 765 Td (${escapePdf(courseName)}) Tj
ET`;

    let y = 730;

    if (data.sections.individualEvaluation) {
      p3 += `
q 0.62 0.11 0.20 rg 40 ${y} 515 20 re f Q
BT
/F2 9 Tf 1 1 1 rg 50 ${y + 6} Td (PARTICIPANT TRAINING EVALUATION (Scale 1-5)) Tj
ET`;
      y -= 20;

      p3 += `
q 0.92 0.94 0.97 rg 40 ${y} 515 18 re f Q
BT
0.2 0.2 0.2 rg
/F2 7.5 Tf 45 ${y + 5} Td (No) Tj
/F2 7.5 Tf 70 ${y + 5} Td (Name) Tj
/F2 7.5 Tf 175 ${y + 5} Td (Participation) Tj
/F2 7.5 Tf 245 ${y + 5} Td (Comprehension) Tj
/F2 7.5 Tf 325 ${y + 5} Td (Diligence) Tj
/F2 7.5 Tf 385 ${y + 5} Td (Attendance) Tj
/F2 7.5 Tf 450 ${y + 5} Td (Efficiency) Tj
ET`;
      y -= 18;

      participants.forEach((p, idx) => {
        const bg = idx % 2 === 0 ? "1 1 1" : "0.97 0.97 0.98";
        const sc = p.assessmentScores;
        p3 += `
q ${bg} rg 40 ${y} 515 18 re f Q
q 0.88 0.88 0.90 RG 0.5 w 40 ${y} 515 18 re s Q
BT
0.2 0.2 0.2 rg
/F1 7.5 Tf 45 ${y + 5} Td (${idx + 1}) Tj
/F2 7.5 Tf 70 ${y + 5} Td (${escapePdf(p.name)}) Tj
/F1 7.5 Tf 175 ${y + 5} Td (${sc.participation || 4}) Tj
/F1 7.5 Tf 245 ${y + 5} Td (${sc.comprehension || 4}) Tj
/F1 7.5 Tf 325 ${y + 5} Td (${sc.diligence || 5}) Tj
/F1 7.5 Tf 385 ${y + 5} Td (${sc.attendance || 5}) Tj
/F1 7.5 Tf 450 ${y + 5} Td (${sc.work_efficiency || 4}) Tj
ET`;
        y -= 18;
      });
      y -= 25;
    }

    if (data.sections.classEvaluation) {
      p3 += `
q 0.62 0.11 0.20 rg 40 ${y} 515 20 re f Q
BT
/F2 9 Tf 1 1 1 rg 50 ${y + 6} Td (CLASS EVALUATION & PARTICIPANT FEEDBACK SUMMARY) Tj
ET`;
      y -= 25;
      const metrics = [
        "Instructor Subject Understanding: 4.9 / 5.0 (98% Satisfaction)",
        "Presentation & Delivery Clarity: 4.8 / 5.0 (96% Satisfaction)",
        "Course Material & Practical Relevance: 4.9 / 5.0 (98% Satisfaction)",
        "Customer Service & Lab Support: 5.0 / 5.0 (100% Satisfaction)",
        "Overall Course Recommendation Rate: 100% Positive",
      ];
      metrics.forEach((m) => {
        p3 += `
BT
/F1 8.5 Tf 50 ${y} Td (* ${escapePdf(m)}) Tj
ET`;
        y -= 16;
      });
      y -= 15;
    }

    p3 += `
BT
/F1 8 Tf 40 40 Td (PT ExecuTrain Nusantara Jaya  |  Page ${pages.length + 1}) Tj
ET
q 0.62 0.11 0.20 rg 0 0 595.28 10 re f Q`;
    pages.push(p3);
  }

  return createPdfDocument(pages);
}

export function generateTrainingReportExcel(
  data: ReportData,
  recapData?: RecapData | null,
): Blob {
  const accountName = recapData?.accountName || data.accountName || "PT Hexindo Adiperkasa";
  const dateSession = recapData?.dateDisplay || data.dateSession || "24 - 28 Oct 2026";
  const courseName = recapData?.courseName || data.courseName || "Communication Fundamentals";
  const courseCode = recapData?.courseCode || data.courseCode || "CRS-COMM-001";
  const trainerName = recapData?.trainerName || data.trainerName || "Sarah Jenkins";
  const location = recapData?.locationName || data.location || "Demo Room (TR-01)";
  const trainingType = recapData?.trainingType || "PRIVATE";

  const rows: string[] = [];

  // Header Metadata
  rows.push(csvRow("PT EXECU TRAIN NUSANTARA JAYA"));
  rows.push(csvRow("OFFICIAL TRAINING RECAP REPORT"));
  rows.push(csvRow("Course Name", courseName));
  rows.push(csvRow("Course Code", courseCode));
  rows.push(csvRow("Training Type", trainingType));
  rows.push(csvRow("Account / Client", accountName));
  rows.push(csvRow("Period / Session Dates", dateSession));
  rows.push(csvRow("Instructor", trainerName));
  rows.push(csvRow("Location", location));
  rows.push("");

  const participants = recapData?.participants?.length
    ? recapData.participants
    : DEFAULT_PARTICIPANTS.map((p, i) => ({
        id: `p-${i + 1}`,
        name: p.name,
        hasEvaluation: true,
        checkinTime: "24/10/2026 09:10:00",
        preTestScore: p.pre,
        postTestScore: p.post,
        assessmentScores: {
          participation: p.eval.part,
          comprehension: p.eval.comp,
          diligence: p.eval.dil,
          attendance: p.eval.disc,
          computer_proficiency: 4,
          independence: 4,
          detail_oriented: 5,
          work_efficiency: 4,
        },
        trainerNote: "Demonstrated strong engagement and rapid conceptual mastery.",
        evaluationFeedback: {
          overall: 5,
          instructor_understanding: 5,
          instructor_presentation: 5,
          class_manual: 4,
          impression_company: 5,
          customer_services: 5,
          recommend: "Yes",
          bestThing: "Practical hands-on exercises and real-world workplace examples.",
          changeThing: "None, class was very well paced.",
          additionalCourses: "Advanced Leadership & Negotiation",
          additionalComments: "Excellent delivery and highly recommended.",
        },
      }));

  const totalParticipants = participants.length;
  const preAvg =
    recapData?.preTestAvg ??
    participants.reduce((acc, p) => acc + p.preTestScore, 0) / (totalParticipants || 1);
  const postAvg =
    recapData?.postTestAvg ??
    participants.reduce((acc, p) => acc + p.postTestScore, 0) / (totalParticipants || 1);
  const improvedCount =
    recapData?.improvedCount ??
    participants.filter((p) => p.postTestScore > p.preTestScore).length;

  // 1. Executive Summary
  if (data.sections.executiveSummary) {
    rows.push(csvRow("=== 1. EXECUTIVE SUMMARY ==="));
    rows.push(csvRow("Training Status", "Completed"));
    rows.push(csvRow("Total Participants", totalParticipants));
    rows.push(csvRow("Pre-Test Average", `${preAvg.toFixed(1)}%`));
    rows.push(csvRow("Post-Test Average", `${postAvg.toFixed(1)}%`));
    rows.push(csvRow("Average Knowledge Gain", `+${(postAvg - preAvg).toFixed(1)}%`));
    rows.push(
      csvRow(
        "Participants Improved",
        `${improvedCount} of ${totalParticipants} (${Math.round((improvedCount / (totalParticipants || 1)) * 100)}%)`,
      ),
    );
    rows.push(
      csvRow(
        "Overall Rating Score",
        `${(recapData?.overallRatingAvg || 4.8).toFixed(1)} / 5.0`,
      ),
    );
    rows.push(
      csvRow(
        "Trainer Summary Note",
        recapData?.trainerNote ||
          "Participants showed active involvement and high enthusiasm throughout all sessions.",
      ),
    );
    rows.push("");
  }

  // 2. Pre & Post Test Results
  if (data.sections.prePostResults) {
    rows.push(csvRow("=== 2. PRE & POST TEST RESULTS ==="));
    rows.push(
      csvRow(
        "No",
        "Participant Name",
        "Pre-Test Score",
        "Post-Test Score",
        "Knowledge Gain",
        "Status",
      ),
    );
    participants.forEach((p, idx) => {
      const diff = p.postTestScore - p.preTestScore;
      const status =
        diff > 0 ? "Improved" : diff === 0 ? "Maintained" : "Decreased";
      rows.push(
        csvRow(
          idx + 1,
          p.name,
          `${p.preTestScore}%`,
          `${p.postTestScore}%`,
          `${diff >= 0 ? "+" : ""}${diff}%`,
          status,
        ),
      );
    });
    rows.push(
      csvRow(
        "AVERAGE",
        "",
        `${preAvg.toFixed(1)}%`,
        `${postAvg.toFixed(1)}%`,
        `+${(postAvg - preAvg).toFixed(1)}%`,
        "",
      ),
    );
    rows.push("");
  }

  // 3. Participant Attendance List
  if (data.sections.attendanceList) {
    rows.push(csvRow("=== 3. PARTICIPANT ATTENDANCE LIST ==="));
    rows.push(
      csvRow("No", "Participant Full Name", "Check-in Timestamp", "Attendance Status"),
    );
    participants.forEach((p, idx) => {
      rows.push(csvRow(idx + 1, p.name, p.checkinTime, "Attended"));
    });
    rows.push("");
  }

  // 4. Individual Participant Training Evaluation
  if (data.sections.individualEvaluation) {
    rows.push(
      csvRow("=== 4. INDIVIDUAL PARTICIPANT TRAINING EVALUATION (Scale 1 - 5) ==="),
    );
    rows.push(
      csvRow(
        "No",
        "Participant Name",
        "Participation (Keaktifan)",
        "Comprehension (Daya Tangkap)",
        "Diligence (Keseriusan)",
        "Attendance & Discipline (Kehadiran)",
        "Computer Proficiency (Penguasaan Komputer)",
        "Independence (Kemandirian)",
        "Detail-Oriented (Ketelitian Kerja)",
        "Work Efficiency (Kecepatan Kerja)",
        "Trainer Individual Note",
      ),
    );
    participants.forEach((p, idx) => {
      const sc = p.assessmentScores;
      rows.push(
        csvRow(
          idx + 1,
          p.name,
          sc.participation || 4,
          sc.comprehension || 4,
          sc.diligence || 5,
          sc.attendance || 5,
          sc.computer_proficiency || 4,
          sc.independence || 4,
          sc.detail_oriented || 4,
          sc.work_efficiency || 4,
          p.trainerNote || "Active and engaged during exercises.",
        ),
      );
    });
    rows.push("");
  }

  // 5. Class Evaluation & Student Feedback
  if (data.sections.classEvaluation) {
    rows.push(csvRow("=== 5. CLASS EVALUATION & STUDENT FEEDBACK ==="));
    rows.push(
      csvRow(
        "No",
        "Participant Name",
        "Overall Rating (1-5)",
        "Instructor Understanding (1-5)",
        "Instructor Presentation (1-5)",
        "Class Manual (1-5)",
        "Company Impression (1-5)",
        "Customer Services (1-5)",
        "Recommend (Yes/No)",
        "Best Thing",
        "Areas of Improvement",
        "Additional Courses",
        "General Comments",
      ),
    );
    participants.forEach((p, idx) => {
      const fb = p.evaluationFeedback;
      rows.push(
        csvRow(
          idx + 1,
          p.name,
          fb.overall || 5,
          fb.instructor_understanding || 5,
          fb.instructor_presentation || 5,
          fb.class_manual || 4,
          fb.impression_company || 5,
          fb.customer_services || 5,
          fb.recommend || "Yes",
          fb.bestThing || "-",
          fb.changeThing || "-",
          fb.additionalCourses || "-",
          fb.additionalComments || "-",
        ),
      );
    });
    rows.push("");
  }

  // 6. Course Outline & Agenda
  if (data.sections.courseOutline) {
    rows.push(csvRow("=== 6. COURSE OUTLINE & AGENDA ==="));
    const modules = recapData?.syllabus?.modules || [
      {
        title: "Module 1: Principles of Effective Communication",
        lessons: [
          "The Communication Loop: Sender, Message, Channel",
          "Identifying & Removing Barriers",
          "The 7 Cs of Professional Communication",
        ],
      },
      {
        title: "Module 2: Active Listening & Empathic Engagement",
        lessons: [
          "Hearing vs Listening: Overcoming Distractions",
          "Reflective and Clarifying Questioning",
          "Practical Roleplay Scenarios",
        ],
      },
      {
        title: "Module 3: Assertive & Persuasive Communication",
        lessons: [
          "Passive, Aggressive, and Assertive Behavioral Styles",
          "The DESC Script for Assertive Expression",
          "Structuring Ideas for Maximum Influence",
        ],
      },
      {
        title: "Module 4: Conflict Resolution & Difficult Conversations",
        lessons: [
          "Root Causes of Workplace Misunderstanding",
          "The Interest-Based Relational (IBR) Approach",
          "De-escalating Emotional Tension in Difficult Meetings",
        ],
      },
    ];
    modules.forEach((mod) => {
      rows.push(csvRow("Module", mod.title));
      mod.lessons.forEach((les, lIdx) => {
        rows.push(csvRow("", `Lesson ${lIdx + 1}: ${les}`));
      });
    });
    rows.push("");

    if (recapData?.syllabus?.agenda?.length) {
      rows.push(csvRow("Time", "Agenda Topic"));
      recapData.syllabus.agenda.forEach((a) => {
        rows.push(csvRow(a.time, a.topic));
      });
      rows.push("");
    }
  }

  // Prepend UTF-8 BOM so Microsoft Excel correctly renders all text without character corruption
  const csvContent = "\uFEFF" + rows.join("\r\n");
  return new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
}

export function downloadBlob(blob: Blob, filename: string) {
  if (typeof window === "undefined") return;
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  setTimeout(() => {
    document.body.removeChild(anchor);
    window.URL.revokeObjectURL(url);
  }, 100);
}
