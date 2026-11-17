import fs from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";
import type { RecapData, RecapParticipant } from "./recap-report.types";

const COLOR_PRIMARY = "#9E1B32"; // ExecuTrain Crimson Red
const COLOR_SECONDARY = "#1E293B"; // Dark Slate
const COLOR_TEXT = "#334155"; // Slate Body Text
const COLOR_MUTED = "#64748B"; // Muted Gray
const COLOR_BORDER = "#CBD5E1"; // Table Border Gray
const COLOR_BG_LIGHT = "#F8FAFC"; // Subtle Table Row
const COLOR_BAR_PRE = "#3B82F6"; // Blue for Pre-test
const COLOR_BAR_POST = "#DC2626"; // Red for Post-test

function findLogoPath(): string | null {
  const candidates = [
    path.join(__dirname, "../../../../../../fe/public/brand/ExecuTrain_logo.png"),
    path.join(process.cwd(), "app/fe/public/brand/ExecuTrain_logo.png"),
    path.join(process.cwd(), "../fe/public/brand/ExecuTrain_logo.png"),
    "/workspace/app/fe/public/brand/ExecuTrain_logo.png",
    path.join(__dirname, "ExecuTrain_logo.png"),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

function drawPageHeader(
  doc: PDFKit.PDFDocument,
  title: string,
  logoPath: string | null,
  isLandscape = false
) {
  const width = isLandscape ? 841.89 : 595.28;
  const left = 40;
  const right = width - 40;
  const y = 30;

  if (logoPath) {
    try {
      doc.image(logoPath, left, y - 5, { width: 90 });
    } catch {
      doc.font("Helvetica-Bold").fontSize(13).fillColor(COLOR_PRIMARY).text("ExecuTrain", left, y);
    }
  } else {
    doc.font("Helvetica-Bold").fontSize(13).fillColor(COLOR_PRIMARY).text("ExecuTrain", left, y);
  }

  doc
    .font("Helvetica-Bold")
    .fontSize(10)
    .fillColor(COLOR_PRIMARY)
    .text("TRAINING REPORT", right - 200, y, { width: 200, align: "right" });

  doc
    .font("Helvetica")
    .fontSize(8)
    .fillColor(COLOR_MUTED)
    .text(title, right - 250, y + 13, { width: 250, align: "right" });

  doc.strokeColor(COLOR_PRIMARY).lineWidth(1).moveTo(left, y + 26).lineTo(right, y + 26).stroke();
}

function drawPageFooter(
  doc: PDFKit.PDFDocument,
  pageNum: number,
  isLandscape = false,
  lang: "en" | "id" = "en"
) {
  const width = isLandscape ? 841.89 : 595.28;
  const height = isLandscape ? 595.28 : 841.89;
  const left = 40;
  const right = width - 40;
  const y = height - 25;

  const oldBottom = doc.page.margins.bottom;
  doc.page.margins.bottom = 0;

  doc.strokeColor(COLOR_BORDER).lineWidth(0.5).moveTo(left, y).lineTo(right, y).stroke();

  doc
    .font("Helvetica")
    .fontSize(8)
    .fillColor(COLOR_MUTED)
    .text("PT ExecuTrain Nusantara Jaya  •  www.executrain.co.id", left, y + 6, { lineBreak: false });

  const pageLabel = lang === "id" ? "Halaman" : "Page";
  doc
    .font("Helvetica")
    .fontSize(8)
    .fillColor(COLOR_MUTED)
    .text(`${pageLabel} ${pageNum}`, right - 100, y + 6, { width: 100, align: "right", lineBreak: false });

  doc.page.margins.bottom = oldBottom;
}

function drawDividerPage(
  doc: PDFKit.PDFDocument,
  tag: string,
  title: string,
  courseName: string,
  logoPath: string | null,
  accountName?: string,
  dateStr?: string,
  lang: "en" | "id" = "en"
) {
  doc.addPage({ size: "A4", layout: "portrait", margins: { top: 40, bottom: 40, left: 40, right: 40 } });

  // Top header banner
  doc.rect(0, 0, 595.28, 8).fill(COLOR_PRIMARY);

  if (logoPath) {
    try {
      doc.image(logoPath, 50, 50, { width: 110 });
    } catch {
      doc.font("Helvetica-Bold").fontSize(16).fillColor(COLOR_PRIMARY).text("ExecuTrain", 50, 50);
    }
  }

  // Centered divider card
  const boxY = 270;
  const boxHeight = 220;
  doc
    .roundedRect(60, boxY, 475.28, boxHeight, 8)
    .fillAndStroke(COLOR_BG_LIGHT, COLOR_BORDER);

  doc.rect(60, boxY, 6, boxHeight).fill(COLOR_PRIMARY);

  doc
    .font("Helvetica-Bold")
    .fontSize(14)
    .fillColor(COLOR_PRIMARY)
    .text(tag.toUpperCase(), 85, boxY + 30, { width: 430, align: "center" });

  doc
    .strokeColor(COLOR_PRIMARY)
    .lineWidth(2)
    .moveTo(247, boxY + 54)
    .lineTo(347, boxY + 54)
    .stroke();

  doc
    .font("Helvetica-Bold")
    .fontSize(18)
    .fillColor(COLOR_SECONDARY)
    .text(title, 85, boxY + 68, { width: 430, align: "center" });

  // Course name prominently displayed
  doc
    .font("Helvetica-Bold")
    .fontSize(14)
    .fillColor(COLOR_PRIMARY)
    .text(courseName, 85, boxY + 115, { width: 430, align: "center" });

  if (accountName || dateStr) {
    const sub = [accountName, dateStr].filter(Boolean).join("  •  ");
    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor(COLOR_MUTED)
      .text(sub, 85, boxY + 150, { width: 430, align: "center" });
  }

  doc.rect(0, 841.89 - 8, 595.28, 8).fill(COLOR_PRIMARY);
}

function drawPieChart(
  doc: PDFKit.PDFDocument,
  cx: number,
  cy: number,
  radius: number,
  title: string,
  counts: Record<number, number>,
  total: number
) {
  doc.font("Helvetica-Bold").fontSize(10.5).fillColor(COLOR_SECONDARY);
  doc.text(title, cx - 110, cy - radius - 35, { width: 220, align: "center", lineBreak: false });

  const colors: Record<number, string> = {
    5: "#104862", // Deep Navy Blue
    4: "#46B1E1", // Sky Blue
    3: "#C1E5F5", // Light Pastel Blue
    2: "#F59E0B", // Amber
    1: "#EF4444", // Coral Red
  };

  const textColors: Record<number, string> = {
    5: "#FFFFFF",
    4: "#FFFFFF",
    3: "#104862",
    2: "#FFFFFF",
    1: "#FFFFFF",
  };

  const activeSlices: Array<{ score: number; count: number; pct: number }> = [];
  for (let s = 1; s <= 5; s++) {
    const c = counts[s] || 0;
    if (c > 0) {
      const pct = Math.round((c / total) * 100);
      activeSlices.push({ score: s, count: c, pct });
    }
  }

  if (activeSlices.length === 0) {
    doc.circle(cx, cy, radius).fillAndStroke("#E2E8F0", COLOR_BORDER);
    return;
  }

  if (activeSlices.length === 1) {
    const s = activeSlices[0];
    doc.circle(cx, cy, radius).fillAndStroke(colors[s.score] || "#104862", "#FFFFFF");
    doc.font("Helvetica-Bold").fontSize(8.5).fillColor(textColors[s.score] || "#FFFFFF");
    doc.text(`${s.score}; 100%`, cx - 30, cy - 5, { width: 60, align: "center", lineBreak: false });
    return;
  }

  let currentAngle = -Math.PI / 2;

  for (const slice of activeSlices) {
    const sliceAngle = (slice.count / total) * (2 * Math.PI);
    const endAngle = currentAngle + sliceAngle;

    doc.save();
    (doc as any).arc(cx, cy, radius, currentAngle, endAngle);
    doc.lineTo(cx, cy);
    doc.closePath();
    doc.fillColor(colors[slice.score] || "#46B1E1").fill();
    doc.strokeColor("#FFFFFF").lineWidth(1.5).stroke();
    doc.restore();

    // Calculate midpoint angle for label
    const midAngle = currentAngle + sliceAngle / 2;
    const labelDist = radius * 0.65;
    const lx = cx + Math.cos(midAngle) * labelDist;
    const ly = cy + Math.sin(midAngle) * labelDist;

    doc.font("Helvetica-Bold").fontSize(8.5).fillColor(textColors[slice.score] || "#FFFFFF");
    doc.text(`${slice.score}; ${slice.pct}%`, lx - 25, ly - 5, {
      width: 50,
      align: "center",
      lineBreak: false,
    });

    currentAngle = endAngle;
  }
}

export type RecapSections = {
  executiveSummary?: boolean;
  prePostResults?: boolean;
  courseOutline?: boolean;
  attendanceList?: boolean;
  individualEvaluation?: boolean;
  classEvaluation?: boolean;
};

export async function generateRecapPdf(
  data: RecapData,
  lang: "en" | "id" = "en",
  sections?: RecapSections
): Promise<Buffer> {
  const logoPath = findLogoPath();
  const isId = lang === "id";

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      layout: "portrait",
      bufferPages: true,
      margins: { top: 40, bottom: 40, left: 40, right: 40 },
      info: {
        Title: `Training Report - ${data.courseName}`,
        Author: "PT ExecuTrain Nusantara Jaya",
        Subject: `Training Recap for ${data.accountName}`,
      },
    });

    const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const printableWidth = 515.28; // 595.28 - 80

    // ==========================================
    // PAGE 1: COVER PAGE
    // ==========================================
    doc.rect(0, 0, 595.28, 12).fill(COLOR_PRIMARY);

    if (logoPath) {
      try {
        doc.image(logoPath, 50, 70, { width: 140 });
      } catch {
        doc.font("Helvetica-Bold").fontSize(22).fillColor(COLOR_PRIMARY).text("ExecuTrain", 50, 70);
      }
    } else {
      doc.font("Helvetica-Bold").fontSize(22).fillColor(COLOR_PRIMARY).text("ExecuTrain", 50, 70);
    }

    doc
      .font("Helvetica-Bold")
      .fontSize(28)
      .fillColor(COLOR_PRIMARY)
      .text("TRAINING REPORT", 50, 240);

    doc
      .strokeColor(COLOR_PRIMARY)
      .lineWidth(3)
      .moveTo(50, 280)
      .lineTo(200, 280)
      .stroke();

    doc
      .font("Helvetica-Bold")
      .fontSize(22)
      .fillColor(COLOR_SECONDARY)
      .text(data.courseName, 50, 305, { width: 495 });

    // Client box
    const clientBoxY = 430;
    doc
      .roundedRect(50, clientBoxY, 495, 175, 6)
      .fillAndStroke(COLOR_BG_LIGHT, COLOR_BORDER);

    doc.rect(50, clientBoxY, 5, 175).fill(COLOR_PRIMARY);

    doc
      .font("Helvetica-Bold")
      .fontSize(9)
      .fillColor(COLOR_PRIMARY)
      .text(isId ? "DIPERSIAPKAN UNTUK :" : "PREPARED FOR :", 75, clientBoxY + 20);

    doc
      .font("Helvetica-Bold")
      .fontSize(16)
      .fillColor(COLOR_SECONDARY)
      .text(data.accountName, 75, clientBoxY + 36);

    doc
      .font("Helvetica-Bold")
      .fontSize(9)
      .fillColor(COLOR_MUTED)
      .text(isId ? "TANGGAL :" : "DATE :", 75, clientBoxY + 70);

    doc
      .font("Helvetica")
      .fontSize(11)
      .fillColor(COLOR_TEXT)
      .text(data.dateDisplay, 150, clientBoxY + 69);

    doc
      .font("Helvetica-Bold")
      .fontSize(9)
      .fillColor(COLOR_MUTED)
      .text(isId ? "LOKASI :" : "LOCATION :", 75, clientBoxY + 95);

    doc
      .font("Helvetica")
      .fontSize(11)
      .fillColor(COLOR_TEXT)
      .text(data.locationName, 150, clientBoxY + 94);

    doc
      .font("Helvetica-Bold")
      .fontSize(9)
      .fillColor(COLOR_MUTED)
      .text(isId ? "INSTRUKTUR :" : "INSTRUCTOR :", 75, clientBoxY + 120);

    doc
      .font("Helvetica")
      .fontSize(11)
      .fillColor(COLOR_TEXT)
      .text(data.trainerName, 150, clientBoxY + 119);

    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor(COLOR_MUTED)
      .text("Jakarta, Indonesia", 50, 720);

    doc
      .font("Helvetica-Bold")
      .fontSize(9)
      .fillColor(COLOR_PRIMARY)
      .text("PT EXECU TRAIN NUSANTARA JAYA", 50, 735);

    doc
      .font("Helvetica")
      .fontSize(8)
      .fillColor(COLOR_MUTED)
      .text("Plaza Sentral 7th Floor, Jl. Jend. Sudirman Kav. 47, Jakarta 12930", 50, 750);

    doc.rect(0, 841.89 - 12, 595.28, 12).fill(COLOR_PRIMARY);

    // ==========================================
    // PAGE 2: TITLE / SEPARATOR PAGE
    // ==========================================
    doc.addPage({ size: "A4", layout: "portrait" });
    doc.rect(0, 0, 595.28, 8).fill(COLOR_PRIMARY);

    if (logoPath) {
      try {
        doc.image(logoPath, 50, 50, { width: 110 });
      } catch {
        // fallback
      }
    }

    const p2CardY = 320;
    doc
      .roundedRect(60, p2CardY, 475.28, 170, 8)
      .fillAndStroke(COLOR_BG_LIGHT, COLOR_BORDER);

    doc.rect(60, p2CardY, 6, 170).fill(COLOR_PRIMARY);

    doc
      .font("Helvetica-Bold")
      .fontSize(16)
      .fillColor(COLOR_PRIMARY)
      .text("TRAINING REPORT", 85, p2CardY + 30, { width: 430, align: "center" });

    doc
      .strokeColor(COLOR_PRIMARY)
      .lineWidth(2)
      .moveTo(247, p2CardY + 55)
      .lineTo(347, p2CardY + 55)
      .stroke();

    doc
      .font("Helvetica-Bold")
      .fontSize(20)
      .fillColor(COLOR_SECONDARY)
      .text(data.courseName, 85, p2CardY + 70, { width: 430, align: "center" });

    doc
      .font("Helvetica")
      .fontSize(12)
      .fillColor(COLOR_MUTED)
      .text(data.accountName, 85, p2CardY + 115, { width: 430, align: "center" });

    doc.rect(0, 841.89 - 8, 595.28, 8).fill(COLOR_PRIMARY);

    // ==========================================
    // PAGE 3: EXECUTIVE SUMMARY
    // ==========================================
    if (!sections || sections.executiveSummary !== false) {
      doc.addPage({ size: "A4", layout: "portrait" });
      drawPageHeader(doc, isId ? "Ringkasan Eksekutif" : "Executive Summary", logoPath);

    doc
      .font("Helvetica-Bold")
      .fontSize(15)
      .fillColor(COLOR_PRIMARY)
      .text(isId ? "RINGKASAN EKSEKUTIF" : "EXECUTIVE SUMMARY", 40, 75);

    // Metadata Box
    const metaBoxY = 100;
    doc
      .roundedRect(40, metaBoxY, printableWidth, 115, 6)
      .fillAndStroke(COLOR_BG_LIGHT, COLOR_BORDER);

    const labels = [
      { label: isId ? "Topik" : "Topic", val: data.courseName },
      { label: isId ? "Tanggal" : "Date", val: data.dateDisplay },
      { label: isId ? "Lokasi" : "Location", val: `${data.locationName} - ${data.locationAddress}` },
      {
        label: isId ? "Partisipan" : "Participants",
        val: data.participants.map((p) => p.name).join(", "),
      },
    ];

    let currentMetaY = metaBoxY + 10;
    for (const item of labels) {
      doc
        .font("Helvetica-Bold")
        .fontSize(9)
        .fillColor(COLOR_SECONDARY)
        .text(item.label, 52, currentMetaY, { width: 80 });

      doc
        .font("Helvetica-Bold")
        .fontSize(9)
        .fillColor(COLOR_MUTED)
        .text(":", 135, currentMetaY);

      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor(COLOR_TEXT)
        .text(item.val, 145, currentMetaY, { width: 395 });

      currentMetaY += item.label.includes("Partisipan") || item.label.includes("Participants") ? 28 : 20;
    }

    // Comments & Suggestions
    const commentsY = 230;
    doc
      .font("Helvetica-Bold")
      .fontSize(12)
      .fillColor(COLOR_PRIMARY)
      .text(isId ? "Komentar & Saran" : "Comments & Suggestions", 40, commentsY);

    doc
      .roundedRect(40, commentsY + 20, printableWidth, 140, 6)
      .fillAndStroke("#FFFFFF", COLOR_BORDER);

    doc
      .font("Helvetica")
      .fontSize(9.5)
      .fillColor(COLOR_TEXT)
      .text(data.trainerNote || "-", 52, commentsY + 32, {
        width: printableWidth - 24,
        align: "justify",
        lineGap: 4,
      });

    // Signatures
    const sigY = 410;
    const halfWidth = printableWidth / 2;

    doc
      .font("Helvetica")
      .fontSize(9.5)
      .fillColor(COLOR_TEXT)
      .text("Jakarta, " + data.dateDisplay.split("&").pop()?.trim(), 40, sigY);

    // Left Signature
    doc
      .font("Helvetica-Bold")
      .fontSize(10)
      .fillColor(COLOR_SECONDARY)
      .text("General Manager", 40, sigY + 25);

    doc
      .strokeColor(COLOR_BORDER)
      .lineWidth(1)
      .moveTo(40, sigY + 100)
      .lineTo(40 + 170, sigY + 100)
      .stroke();

    doc
      .font("Helvetica-Bold")
      .fontSize(9.5)
      .fillColor(COLOR_TEXT)
      .text(data.generalManagerName, 40, sigY + 105);

    // Right Signature
    doc
      .font("Helvetica-Bold")
      .fontSize(10)
      .fillColor(COLOR_SECONDARY)
      .text(isId ? "Instruktur" : "Instructor", 40 + halfWidth, sigY + 25);

    doc
      .strokeColor(COLOR_BORDER)
      .lineWidth(1)
      .moveTo(40 + halfWidth, sigY + 100)
      .lineTo(40 + halfWidth + 170, sigY + 100)
      .stroke();

    doc
      .font("Helvetica-Bold")
      .fontSize(9.5)
      .fillColor(COLOR_TEXT)
      .text(data.trainerName, 40 + halfWidth, sigY + 105);

    // Attachments Index
    const attachBoxY = 560;
    doc
      .roundedRect(40, attachBoxY, printableWidth, 165, 6)
      .fillAndStroke(COLOR_BG_LIGHT, COLOR_BORDER);

    doc
      .font("Helvetica-Bold")
      .fontSize(11)
      .fillColor(COLOR_PRIMARY)
      .text(isId ? "DAFTAR LAMPIRAN (ATTACHMENTS INDEX)" : "ATTACHMENTS INDEX", 55, attachBoxY + 14);

    const attachmentsList = [
      { code: "Attachment 1", name: isId ? "Hasil Pre dan Post Test" : "Pre and Post Test Results" },
      { code: "Attachment 2", name: isId ? "Course Outline dan Agenda" : "Course Outline and Agenda" },
      { code: "Attachment 3", name: isId ? "Daftar Kehadiran Partisipan" : "Participant Attendance List" },
      { code: "Attachment 4", name: isId ? "Evaluasi Pelatihan Partisipan" : "Participant Training Evaluation" },
      { code: "Attachment 5", name: isId ? "Evaluasi Kelas" : "Class Evaluation" },
    ];

    let attachRowY = attachBoxY + 38;
    for (const att of attachmentsList) {
      doc
        .font("Helvetica-Bold")
        .fontSize(9)
        .fillColor(COLOR_SECONDARY)
        .text(att.code, 55, attachRowY, { width: 110 });

      doc
        .font("Helvetica-Bold")
        .fontSize(9)
        .fillColor(COLOR_MUTED)
        .text(":", 170, attachRowY);

      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor(COLOR_TEXT)
        .text(att.name, 185, attachRowY);

      attachRowY += 22;
    }
  }

    // ==========================================
    // PAGE 4: ATTACHMENT 1 DIVIDER
    // ==========================================
    if (!sections || sections.prePostResults !== false) {
      drawDividerPage(
        doc,
        "Attachment 1",
      isId ? "Hasil Pre dan Post Test" : "Pre and Post Test Results",
      data.courseName,
      logoPath,
      data.accountName,
      data.dateDisplay,
      lang
    );

    // ==========================================
    // PAGE 5: ATTACHMENT 1 - HASIL PRE & POST TEST
    // ==========================================
    doc.addPage({ size: "A4", layout: "portrait" });
    drawPageHeader(doc, `Attachment 1: ${isId ? "Hasil Pre dan Post Test" : "Pre and Post Test Results"}`, logoPath);

    doc
      .font("Helvetica-Bold")
      .fontSize(14)
      .fillColor(COLOR_PRIMARY)
      .text(isId ? "HASIL PRE DAN POST TEST" : "PRE AND POST TEST RESULTS", 40, 75);

    // Table
    const tableTop = 100;
    const colNo = 40;
    const colName = 75;
    const colPre = 260;
    const colPost = 340;
    const colDiff = 420;
    const rowHeight = 22;

    // Header Row
    doc.rect(40, tableTop, printableWidth, rowHeight).fill(COLOR_PRIMARY);

    doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#FFFFFF");
    doc.text("NO", colNo + 5, tableTop + 6, { width: 25, align: "center" });
    doc.text(isId ? "NAMA PESERTA" : "PARTICIPANT NAME", colName + 5, tableTop + 6, { width: 175 });
    doc.text("PRE TEST", colPre, tableTop + 6, { width: 70, align: "center" });
    doc.text("POST TEST", colPost, tableTop + 6, { width: 70, align: "center" });
    doc.text(isId ? "KETERANGAN" : "REMARKS", colDiff, tableTop + 6, { width: 85, align: "center" });

    let currentY = tableTop + rowHeight;
    data.participants.forEach((p, idx) => {
      const isEven = idx % 2 === 0;
      doc
        .rect(40, currentY, printableWidth, rowHeight)
        .fill(isEven ? "#FFFFFF" : COLOR_BG_LIGHT);

      doc.strokeColor(COLOR_BORDER).lineWidth(0.5).rect(40, currentY, printableWidth, rowHeight).stroke();

      doc.font("Helvetica").fontSize(8.5).fillColor(COLOR_TEXT);
      doc.text(String(idx + 1), colNo + 5, currentY + 6, { width: 25, align: "center" });
      doc.text(p.name, colName + 5, currentY + 6, { width: 175 });
      doc.text(p.preTestScore === null ? "-" : String(p.preTestScore), colPre, currentY + 6, { width: 70, align: "center" });
      doc.text(p.postTestScore === null ? "-" : String(p.postTestScore), colPost, currentY + 6, { width: 70, align: "center" });

      const diff = p.preTestScore === null || p.postTestScore === null ? null : p.postTestScore - p.preTestScore;
      const diffText = diff === null ? "-" : diff > 0 ? `+${diff}%` : diff === 0 ? "0%" : `${diff}%`;
      doc.font("Helvetica-Bold").fillColor(diff === null ? COLOR_MUTED : diff >= 0 ? "#16A34A" : "#DC2626");
      doc.text(diffText, colDiff, currentY + 6, { width: 85, align: "center" });

      currentY += rowHeight;
    });

    // Summary Row
    doc.rect(40, currentY, printableWidth, rowHeight + 2).fill("#E2E8F0");
    doc.strokeColor(COLOR_BORDER).lineWidth(1).rect(40, currentY, printableWidth, rowHeight + 2).stroke();

    doc.font("Helvetica-Bold").fontSize(9).fillColor(COLOR_SECONDARY);
    doc.text(isId ? "RATA - RATA (AVERAGE)" : "AVERAGE", colName + 5, currentY + 6, { width: 175 });
    doc.text(data.preTestAvg === null ? "-" : String(data.preTestAvg), colPre, currentY + 6, { width: 70, align: "center" });
    doc.text(data.postTestAvg === null ? "-" : String(data.postTestAvg), colPost, currentY + 6, { width: 70, align: "center" });

    const avgDiff = data.preTestAvg === null || data.postTestAvg === null ? null : Math.round((data.postTestAvg - data.preTestAvg) * 10) / 10;
    doc.fillColor(avgDiff === null ? COLOR_MUTED : avgDiff >= 0 ? "#16A34A" : "#DC2626").text(avgDiff === null ? "-" : `${avgDiff > 0 ? "+" : ""}${avgDiff}%`, colDiff, currentY + 6, { width: 85, align: "center" });

    currentY += rowHeight + 25;

    // Horizontal Bar Chart
    doc
      .font("Helvetica-Bold")
      .fontSize(11)
      .fillColor(COLOR_SECONDARY)
      .text(isId ? "Grafik Perbandingan Nilai Pre-Test dan Post-Test" : "Pre-Test vs Post-Test Score Comparison Chart", 40, currentY);

    // Chart Legend
    doc.rect(340, currentY + 2, 12, 10).fill(COLOR_BAR_PRE);
    doc.font("Helvetica").fontSize(8).fillColor(COLOR_TEXT).text("Pre-Test", 356, currentY + 3);

    doc.rect(420, currentY + 2, 12, 10).fill(COLOR_BAR_POST);
    doc.font("Helvetica").fontSize(8).fillColor(COLOR_TEXT).text("Post-Test", 436, currentY + 3);

    currentY += 22;

    const chartBoxY = currentY;
    const maxScore = 100;
    const barMaxWidth = 230;

    data.participants.slice(0, 9).forEach((p) => {
      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor(COLOR_TEXT)
        .text(p.name, 40, currentY + 4, { width: 120, ellipsis: true });

      // Pre-test bar
      if (p.preTestScore !== null) {
        const preWidth = Math.max(8, (p.preTestScore / maxScore) * barMaxWidth);
        doc.rect(165, currentY + 2, preWidth, 8).fill(COLOR_BAR_PRE);
        doc.font("Helvetica-Bold").fontSize(7).fillColor(COLOR_BAR_PRE).text(String(p.preTestScore), 170 + preWidth, currentY + 2);
      } else {
        doc.font("Helvetica-Bold").fontSize(7).fillColor(COLOR_MUTED).text("-", 170, currentY + 2);
      }

      // Post-test bar
      if (p.postTestScore !== null) {
        const postWidth = Math.max(8, (p.postTestScore / maxScore) * barMaxWidth);
        doc.rect(165, currentY + 12, postWidth, 8).fill(COLOR_BAR_POST);
        doc.font("Helvetica-Bold").fontSize(7).fillColor(COLOR_BAR_POST).text(String(p.postTestScore), 170 + postWidth, currentY + 12);
      } else {
        doc.font("Helvetica-Bold").fontSize(7).fillColor(COLOR_MUTED).text("-", 170, currentY + 12);
      }

      currentY += 24;
    });
  }

    // ==========================================
    // PAGE 6: ATTACHMENT 2 DIVIDER
    // ==========================================
    if (!sections || sections.courseOutline !== false) {
      drawDividerPage(
        doc,
        "Attachment 2",
      isId ? "Course Outline dan Agenda" : "Course Outline and Agenda",
      data.courseName,
      logoPath,
      data.accountName,
      data.dateDisplay,
      lang
    );

    // ==========================================
    // PAGE 7: ATTACHMENT 2 - COURSE OUTLINE (PART 1)
    // ==========================================
    doc.addPage({ size: "A4", layout: "portrait" });
    drawPageHeader(doc, "Attachment 2: Course Outline", logoPath);

    doc
      .font("Helvetica-Bold")
      .fontSize(14)
      .fillColor(COLOR_PRIMARY)
      .text(data.courseName.toUpperCase(), 40, 75);

    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor(COLOR_MUTED)
      .text(`Durasi: ${data.syllabus.durationText}  •  Course Code: ${data.courseCode}`, 40, 95);

    let outlineY = 120;

    // 1. Description
    doc
      .font("Helvetica-Bold")
      .fontSize(11)
      .fillColor(COLOR_SECONDARY)
      .text("1. Deskripsi Pelatihan (Course Description)", 40, outlineY);

    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor(COLOR_TEXT)
      .text(data.syllabus.description, 40, outlineY + 18, {
        width: printableWidth,
        align: "justify",
        lineGap: 3,
      });

    outlineY += 100;

    // 2. Target Audience
    doc
      .font("Helvetica-Bold")
      .fontSize(11)
      .fillColor(COLOR_SECONDARY)
      .text("2. Target Peserta (Target Audience)", 40, outlineY);

    outlineY += 18;
    for (const aud of data.syllabus.targetAudience) {
      doc.circle(46, outlineY + 5, 2).fill(COLOR_PRIMARY);
      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor(COLOR_TEXT)
        .text(aud, 56, outlineY, { width: printableWidth - 20 });
      outlineY += 20;
    }

    outlineY += 10;

    // 3. Prerequisites
    doc
      .font("Helvetica-Bold")
      .fontSize(11)
      .fillColor(COLOR_SECONDARY)
      .text("3. Prasyarat Peserta (Prerequisites)", 40, outlineY);

    outlineY += 18;
    for (const pre of data.syllabus.prerequisites) {
      doc.circle(46, outlineY + 5, 2).fill(COLOR_PRIMARY);
      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor(COLOR_TEXT)
        .text(pre, 56, outlineY, { width: printableWidth - 20 });
      outlineY += 20;
    }

    outlineY += 10;

    // 4. Requirements
    doc
      .font("Helvetica-Bold")
      .fontSize(11)
      .fillColor(COLOR_SECONDARY)
      .text("4. Kebutuhan Perangkat (Requirements)", 40, outlineY);

    outlineY += 18;
    const allReqs = [
      ...data.syllabus.hardwareRequirements,
      ...data.syllabus.softwareRequirements,
      ...data.syllabus.accessRequirements,
    ];
    for (const req of allReqs) {
      doc.circle(46, outlineY + 5, 2).fill(COLOR_PRIMARY);
      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor(COLOR_TEXT)
        .text(req, 56, outlineY, { width: printableWidth - 20 });
      outlineY += 20;
    }

    // ==========================================
    // PAGE 8: ATTACHMENT 2 - COURSE OUTLINE (PART 2)
    // ==========================================
    doc.addPage({ size: "A4", layout: "portrait" });
    drawPageHeader(doc, "Attachment 2: Course Objectives & Modules", logoPath);

    let p8Y = 75;

    // 5. Course Objectives
    doc
      .font("Helvetica-Bold")
      .fontSize(12)
      .fillColor(COLOR_PRIMARY)
      .text("5. Tujuan Pelatihan (Course Objectives)", 40, p8Y);

    p8Y += 20;
    for (const obj of data.syllabus.objectives) {
      doc.circle(46, p8Y + 5, 2).fill(COLOR_PRIMARY);
      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor(COLOR_TEXT)
        .text(obj, 56, p8Y, { width: printableWidth - 20 });
      p8Y += 22;
    }

    p8Y += 15;

    // 6. Detailed Modules (Modules 1 & 2)
    doc
      .font("Helvetica-Bold")
      .fontSize(12)
      .fillColor(COLOR_PRIMARY)
      .text("6. Rincian Modul Pembelajaran (Course Modules)", 40, p8Y);

    p8Y += 20;

    for (let m = 0; m < Math.min(2, data.syllabus.modules.length); m++) {
      const mod = data.syllabus.modules[m];

      doc
        .roundedRect(40, p8Y, printableWidth, 24, 4)
        .fillAndStroke(COLOR_BG_LIGHT, COLOR_BORDER);

      doc
        .font("Helvetica-Bold")
        .fontSize(10)
        .fillColor(COLOR_PRIMARY)
        .text(mod.title, 50, p8Y + 6);

      p8Y += 32;

      for (const lesson of mod.lessons) {
        doc.circle(52, p8Y + 5, 2).fill(COLOR_MUTED);
        doc
          .font("Helvetica")
          .fontSize(9)
          .fillColor(COLOR_TEXT)
          .text(lesson, 62, p8Y, { width: printableWidth - 30 });
        p8Y += 18;
      }
      p8Y += 10;
    }

    // ==========================================
    // PAGE 9: ATTACHMENT 2 - COURSE OUTLINE (PART 3)
    // ==========================================
    doc.addPage({ size: "A4", layout: "portrait" });
    drawPageHeader(doc, "Attachment 2: Course Modules (Cont.)", logoPath);

    let p9Y = 75;

    for (let m = 2; m < data.syllabus.modules.length; m++) {
      const mod = data.syllabus.modules[m];

      doc
        .roundedRect(40, p9Y, printableWidth, 24, 4)
        .fillAndStroke(COLOR_BG_LIGHT, COLOR_BORDER);

      doc
        .font("Helvetica-Bold")
        .fontSize(10)
        .fillColor(COLOR_PRIMARY)
        .text(mod.title, 50, p9Y + 6);

      p9Y += 32;

      for (const lesson of mod.lessons) {
        doc.circle(52, p9Y + 5, 2).fill(COLOR_MUTED);
        doc
          .font("Helvetica")
          .fontSize(9)
          .fillColor(COLOR_TEXT)
          .text(lesson, 62, p9Y, { width: printableWidth - 30 });
        p9Y += 18;
      }
      p9Y += 15;
    }

    // Methodology Box
    p9Y += 10;
    doc
      .roundedRect(40, p9Y, printableWidth, 120, 6)
      .fillAndStroke(COLOR_BG_LIGHT, COLOR_BORDER);

    doc
      .font("Helvetica-Bold")
      .fontSize(11)
      .fillColor(COLOR_PRIMARY)
      .text("Metodologi Pelatihan (Training Methodology)", 55, p9Y + 15);

    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor(COLOR_TEXT)
      .text(
        "Pelatihan disampaikan menggunakan pendekatan pembelajaran orang dewasa (adult learning) yang memadukan 30% paparan konsep teoritis dan 70% simulasi praktis, roleplay interaktif, analisis studi kasus nyata di tempat kerja, serta diskusi interaktif terarah. Instruktur memberikan umpan balik langsung (constructive direct feedback) terhadap latihan setiap peserta untuk memastikan materi dapat langsung diterapkan dalam pekerjaan sehari-hari.",
        55,
        p9Y + 35,
        { width: printableWidth - 30, align: "justify", lineGap: 3 }
      );

    // ==========================================
    // PAGE 10: ATTACHMENT 2 - TRAINING AGENDA
    // ==========================================
    doc.addPage({ size: "A4", layout: "portrait" });
    drawPageHeader(doc, "Attachment 2: Training Agenda", logoPath);

    doc
      .font("Helvetica-Bold")
      .fontSize(14)
      .fillColor(COLOR_PRIMARY)
      .text("AGENDA & JADWAL PELATIHAN", 40, 75);

    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor(COLOR_MUTED)
      .text(`Training Schedule  •  ${data.dateDisplay}`, 40, 95);

    const agendaTop = 120;
    const aRowH = 26;
    doc.rect(40, agendaTop, printableWidth, aRowH).fill(COLOR_PRIMARY);

    doc.font("Helvetica-Bold").fontSize(9).fillColor("#FFFFFF");
    doc.text("WAKTU (TIME)", 50, agendaTop + 8, { width: 120 });
    doc.text("SESI / MATERI PELATIHAN (TOPIC & ACTIVITY)", 180, agendaTop + 8, { width: 320 });

    let aCurrentY = agendaTop + aRowH;
    data.syllabus.agenda.forEach((item, idx) => {
      const isBreak = item.topic.toLowerCase().includes("break") || item.topic.toLowerCase().includes("lunch");
      const isEven = idx % 2 === 0;

      doc
        .rect(40, aCurrentY, printableWidth, aRowH)
        .fill(isBreak ? "#FEF3C7" : isEven ? "#FFFFFF" : COLOR_BG_LIGHT);

      doc.strokeColor(COLOR_BORDER).lineWidth(0.5).rect(40, aCurrentY, printableWidth, aRowH).stroke();

      doc
        .font(isBreak ? "Helvetica-Bold" : "Helvetica")
        .fontSize(9)
        .fillColor(isBreak ? "#B45309" : COLOR_TEXT);

      doc.text(item.time, 50, aCurrentY + 8, { width: 120 });
      doc.text(item.topic, 180, aCurrentY + 8, { width: 320 });

      aCurrentY += aRowH;
    });
  }

    // ==========================================
    // PAGE 11: ATTACHMENT 3 DIVIDER
    // ==========================================
    if (!sections || sections.attendanceList !== false) {
      drawDividerPage(
        doc,
        "Attachment 3",
      isId ? "Daftar Kehadiran Partisipan" : "Participant Attendance List",
      data.courseName,
      logoPath,
      data.accountName,
      data.dateDisplay,
      lang
    );

    // ==========================================
    // PAGE 12: ATTACHMENT 3 - DAFTAR KEHADIRAN
    // ==========================================
    doc.addPage({ size: "A4", layout: "portrait" });
    drawPageHeader(doc, `Attachment 3: ${isId ? "Daftar Kehadiran Partisipan" : "Participant Attendance List"}`, logoPath);

    doc
      .font("Helvetica-Bold")
      .fontSize(14)
      .fillColor(COLOR_PRIMARY)
      .text(isId ? "DAFTAR KEHADIRAN PARTISIPAN" : "PARTICIPANT ATTENDANCE LIST", 40, 75);

    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor(COLOR_MUTED)
      .text(
        `Course: ${data.courseName}  •  Class Code: ${data.courseCode}  •  Total: ${data.participants.length} ${isId ? "Peserta" : "Participants"}`,
        40,
        95
      );

    const attTop = 120;
    const attRowH = 24;
    const drawAttendanceHeader = () => {
      doc.rect(40, attTop, printableWidth, attRowH).fill(COLOR_PRIMARY);
      doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#FFFFFF");
      doc.text("NO", 45, attTop + 7, { width: 30, align: "center" });
      doc.text(isId ? "TANGGAL / CHECK-IN" : "SESSION DATE / CHECK-IN", 85, attTop + 7, { width: 170 });
      doc.text(isId ? "NAMA LENGKAP (FULL NAME)" : "PARTICIPANT FULL NAME", 265, attTop + 7, { width: 200 });
      doc.text("STATUS", 475, attTop + 7, { width: 70, align: "center" });
    };
    drawAttendanceHeader();

    let attY = attTop + attRowH;
    data.attendanceRows.forEach((row, idx) => {
      if (attY + attRowH > 785) {
        doc.addPage({ size: "A4", layout: "portrait" });
        drawPageHeader(doc, `Attachment 3: ${isId ? "Daftar Kehadiran Partisipan" : "Participant Attendance List"}`, logoPath);
        attY = attTop + attRowH;
        drawAttendanceHeader();
      }
      const isEven = idx % 2 === 0;
      doc
        .rect(40, attY, printableWidth, attRowH)
        .fill(isEven ? "#FFFFFF" : COLOR_BG_LIGHT);

      doc.strokeColor(COLOR_BORDER).lineWidth(0.5).rect(40, attY, printableWidth, attRowH).stroke();

      doc.font("Helvetica").fontSize(8.5).fillColor(COLOR_TEXT);
      doc.text(String(idx + 1), 45, attY + 7, { width: 30, align: "center" });
      doc.text(`${row.sessionDate}${row.checkinTime ? ` ${row.checkinTime}` : " -"}`, 85, attY + 7, { width: 170 });
      doc.font("Helvetica-Bold").text(row.participantName, 265, attY + 7, { width: 200 });

      const statusLabel = row.status === "PRESENT" ? (isId ? "Hadir" : "Present")
        : row.status === "LATE" ? (isId ? "Terlambat" : "Late")
        : row.status === "ABSENT" ? (isId ? "Absen" : "Absent")
        : row.status === "EXCUSED" ? (isId ? "Izin" : "Excused") : "-";
      const isPresent = row.status === "PRESENT";
      doc.roundedRect(480, attY + 4, 60, 16, 4).fill(isPresent ? "#DCFCE7" : "#F3F4F6");
      doc.font("Helvetica-Bold").fontSize(7.5).fillColor(isPresent ? "#15803D" : COLOR_TEXT).text(statusLabel, 480, attY + 7, {
        width: 60,
        align: "center",
      });

      attY += attRowH;
    });
  }

    // ==========================================
    // PAGE 13: ATTACHMENT 4 DIVIDER
    // ==========================================
    if (!sections || sections.individualEvaluation !== false) {
      drawDividerPage(
        doc,
        "Attachment 4",
      isId ? "Evaluasi Pelatihan Partisipan" : "Participant Training Evaluation",
      data.courseName,
      logoPath,
      data.accountName,
      data.dateDisplay,
      lang
    );

    // ==========================================
    // PAGES 14+: INDIVIDUAL STUDENT EVALUATION (1 PAGE PER PARTICIPANT)
    // ==========================================
    const criteriaLabels = [
      { key: "participation", label: "Keaktifan (Active participation in class)" },
      { key: "comprehension", label: "Daya Tangkap (Concept comprehension)" },
      { key: "diligence", label: "Keseriusan (Diligence & dedication)" },
      { key: "attendance", label: "Kehadiran (Discipline & punctuality)" },
      { key: "computer_proficiency", label: "Penguasaan Dasar Komputer (Computer proficiency)" },
      { key: "independence", label: "Kemandirian (Ability to work independently)" },
      { key: "detail_oriented", label: "Ketelitian Kerja (Detail-oriented accuracy)" },
      { key: "work_efficiency", label: "Kecepatan Kerja (Work speed & efficiency)" },
    ];

    data.participants.forEach((student, sIdx) => {
      doc.addPage({ size: "A4", layout: "portrait" });
      drawPageHeader(
        doc,
        `Attachment 4: ${isId ? "Evaluasi Partisipan" : "Participant Evaluation"} (${sIdx + 1}/${data.participants.length})`,
        logoPath
      );

      doc
        .font("Helvetica-Bold")
        .fontSize(14)
        .fillColor(COLOR_PRIMARY)
        .text(isId ? "EVALUASI PELATIHAN PARTISIPAN" : "PARTICIPANT TRAINING EVALUATION", 40, 75);

      // Student Card
      const sCardY = 100;
      doc
        .roundedRect(40, sCardY, printableWidth, 80, 6)
        .fillAndStroke(COLOR_BG_LIGHT, COLOR_BORDER);

      doc.rect(40, sCardY, 5, 80).fill(COLOR_PRIMARY);

      const sInfo = [
        { l: isId ? "Nama Peserta" : "Participant Name", v: student.name },
        { l: isId ? "Materi / Kelas" : "Course", v: data.courseName },
        { l: isId ? "Tanggal Pelatihan" : "Training Date", v: data.dateDisplay },
        { l: isId ? "Instruktur" : "Instructor", v: data.trainerName },
      ];

      doc.font("Helvetica-Bold").fontSize(9).fillColor(COLOR_SECONDARY);
      doc.text(sInfo[0].l, 55, sCardY + 14);
      doc.text(":", 145, sCardY + 14);
      doc.font("Helvetica-Bold").fontSize(10).fillColor(COLOR_PRIMARY).text(sInfo[0].v, 155, sCardY + 13);

      doc.font("Helvetica-Bold").fontSize(9).fillColor(COLOR_SECONDARY);
      doc.text(sInfo[1].l, 55, sCardY + 34);
      doc.text(":", 145, sCardY + 34);
      doc.font("Helvetica").fontSize(9).fillColor(COLOR_TEXT).text(sInfo[1].v, 155, sCardY + 34);

      doc.font("Helvetica-Bold").fontSize(9).fillColor(COLOR_SECONDARY);
      doc.text(sInfo[2].l, 55, sCardY + 54);
      doc.text(":", 145, sCardY + 54);
      doc.font("Helvetica").fontSize(9).fillColor(COLOR_TEXT).text(sInfo[2].v, 155, sCardY + 54);

      doc.font("Helvetica-Bold").fontSize(9).fillColor(COLOR_SECONDARY);
      doc.text(sInfo[3].l, 330, sCardY + 54);
      doc.text(":", 395, sCardY + 54);
      doc.font("Helvetica").fontSize(9).fillColor(COLOR_TEXT).text(sInfo[3].v, 405, sCardY + 54);

      // Criteria Table
      const cTableTop = 195;
      const cRowH = 24;
      const cColW = 42;

      doc.rect(40, cTableTop, printableWidth, cRowH + 6).fill(COLOR_PRIMARY);

      doc.font("Helvetica-Bold").fontSize(8).fillColor("#FFFFFF");
      doc.text("NO", 45, cTableTop + 8, { width: 25, align: "center" });
      doc.text(isId ? "KRITERIA PENILAIAN" : "ASSESSMENT CRITERIA", 75, cTableTop + 8, { width: 220 });
      doc.text(isId ? "KURANG\n(1)" : "POOR\n(1)", 300, cTableTop + 4, { width: cColW, align: "center" });
      doc.text(isId ? "CUKUP\n(2)" : "FAIR\n(2)", 342, cTableTop + 4, { width: cColW, align: "center" });
      doc.text(isId ? "BAIK\n(3)" : "GOOD\n(3)", 384, cTableTop + 4, { width: cColW, align: "center" });
      doc.text(isId ? "S. BAIK\n(4)" : "V. GOOD\n(4)", 426, cTableTop + 4, { width: cColW, align: "center" });
      doc.text(isId ? "ISTIMEWA\n(5)" : "EXCELLENT\n(5)", 468, cTableTop + 4, { width: cColW + 15, align: "center" });

      let cCurrentY = cTableTop + cRowH + 6;
      criteriaLabels.forEach((cr, cIdx) => {
        const isEven = cIdx % 2 === 0;
        doc
          .rect(40, cCurrentY, printableWidth, cRowH)
          .fill(isEven ? "#FFFFFF" : COLOR_BG_LIGHT);

        doc.strokeColor(COLOR_BORDER).lineWidth(0.5).rect(40, cCurrentY, printableWidth, cRowH).stroke();

        doc.font("Helvetica").fontSize(8.5).fillColor(COLOR_TEXT);
        doc.text(String(cIdx + 1), 45, cCurrentY + 7, { width: 25, align: "center" });
        doc.text(cr.label, 75, cCurrentY + 7, { width: 220 });

        const score = (student.assessmentScores as any)[cr.key] as number | undefined;

        // Draw checkmark "X" in appropriate score column
        const scoreColMap: Record<number, number> = {
          1: 300,
          2: 342,
          3: 384,
          4: 426,
          5: 468,
        };
        if (score && scoreColMap[score]) {
          const checkX = scoreColMap[score];
          const checkW = score === 5 ? cColW + 15 : cColW;
          doc
            .font("Helvetica-Bold")
            .fontSize(10)
            .fillColor(COLOR_PRIMARY)
            .text("X", checkX, cCurrentY + 6, { width: checkW, align: "center" });
        } else {
          doc.font("Helvetica-Bold").fontSize(9).fillColor(COLOR_MUTED).text("-", 300, cCurrentY + 6, { width: 225, align: "center" });
        }

        cCurrentY += cRowH;
      });

      // Student Note Box
      const sNoteY = cCurrentY + 25;
      doc
        .font("Helvetica-Bold")
        .fontSize(10.5)
        .fillColor(COLOR_PRIMARY)
        .text(isId ? "Catatan & Masukan Instruktur untuk Peserta :" : "Instructor's Notes & Recommendations for Participant :", 40, sNoteY);

      doc
        .roundedRect(40, sNoteY + 16, printableWidth, 80, 6)
        .fillAndStroke("#FFFFFF", COLOR_BORDER);

      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor(COLOR_TEXT)
        .text(student.trainerNote || "-", 52, sNoteY + 26, {
          width: printableWidth - 24,
          align: "justify",
          lineGap: 3,
        });

      // Signature
      const sSigY = sNoteY + 115;
      doc
        .font("Helvetica")
        .fontSize(8.5)
        .fillColor(COLOR_MUTED)
        .text(isId ? "Instruktur Pengajar," : "Course Instructor,", 380, sSigY);

      doc
        .strokeColor(COLOR_BORDER)
        .lineWidth(1)
        .moveTo(380, sSigY + 55)
        .lineTo(540, sSigY + 55)
        .stroke();

      doc
        .font("Helvetica-Bold")
        .fontSize(9)
        .fillColor(COLOR_TEXT)
        .text(data.trainerName, 380, sSigY + 60);
    });
  }

    // ==========================================
    // PAGE: ATTACHMENT 5 DIVIDER
    // ==========================================
    if (!sections || sections.classEvaluation !== false) {
      drawDividerPage(
        doc,
        "Attachment 5",
      isId ? "Evaluasi Kelas" : "Class Evaluation",
      data.courseName,
      logoPath,
      data.accountName,
      data.dateDisplay,
      lang
    );

    // ==========================================
    // PAGE: ATTACHMENT 5 - EVALUASI KELAS SUMMARY
    // ==========================================
    doc.addPage({ size: "A4", layout: "portrait" });
    drawPageHeader(doc, `Attachment 5: ${isId ? "Evaluasi Kelas" : "Class Evaluation"}`, logoPath);

    doc
      .font("Helvetica-Bold")
      .fontSize(16)
      .fillColor(COLOR_PRIMARY)
      .text(isId ? "Evaluasi Kelas ExecuTrain" : "ExecuTrain Class Evaluation", 40, 75);

    // Metadata lines
    const evalMeta = [
      { l: isId ? "Judul Training" : "Course Title", v: data.courseName },
      { l: isId ? "Lembaga Training" : "Training Provider", v: "PT. ExecuTrain Nusantara Jaya" },
      { l: isId ? "Tanggal" : "Date", v: data.dateDisplay },
      { l: isId ? "Perusahaan" : "Company", v: data.accountName },
      { l: isId ? "Total Partisipan" : "Total Participants", v: String(data.participants.length) },
      { l: isId ? "Total Feedback Form" : "Total Feedback Forms", v: String(data.evaluationSummary.totalFeedbackForms) },
    ];

    let emY = 100;
    for (const item of evalMeta) {
      doc.font("Helvetica-Bold").fontSize(9).fillColor(COLOR_SECONDARY).text(item.l, 40, emY, { width: 110, lineBreak: false });
      doc.font("Helvetica-Bold").fontSize(9).fillColor(COLOR_MUTED).text(":", 155, emY, { lineBreak: false });
      doc.font("Helvetica").fontSize(9).fillColor(COLOR_TEXT).text(item.v, 165, emY, { width: 350, lineBreak: false });
      emY += 14;
    }

    // Right-aligned note above table
    doc
      .font("Helvetica-Oblique")
      .fontSize(8.5)
      .fillColor(COLOR_MUTED)
      .text(
        isId ? "Note : 1 = Sangat Mengecewakan; 5 = Sangat Memuaskan" : "Note : 1 = Very Disappointing; 5 = Satisfying",
        220,
        emY + 3,
        { width: 295, align: "right", lineBreak: false }
      );

    // Table of Questions & Ratings (1 to 5 counts)
    const eTableTop = emY + 16;
    const eRowH = 20;

    doc.rect(40, eTableTop, printableWidth, eRowH).fill(COLOR_PRIMARY);

    doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#FFFFFF");
    doc.text("No", 45, eTableTop + 6, { width: 25, align: "center", lineBreak: false });
    doc.text(isId ? "Pertanyaan" : "Questions", 75, eTableTop + 6, { width: 275, lineBreak: false });
    doc.text("1", 355, eTableTop + 6, { width: 30, align: "center", lineBreak: false });
    doc.text("2", 387, eTableTop + 6, { width: 30, align: "center", lineBreak: false });
    doc.text("3", 419, eTableTop + 6, { width: 30, align: "center", lineBreak: false });
    doc.text("4", 451, eTableTop + 6, { width: 30, align: "center", lineBreak: false });
    doc.text("5", 483, eTableTop + 6, { width: 30, align: "center", lineBreak: false });

    const qKeys = [
      { key: "overall", label: "Overall rating of this training" },
      { key: "instructor_understanding", label: "Instructor’s understanding of subject" },
      { key: "instructor_presentation", label: "Instructor’s presentation" },
      { key: "class_manual", label: "Class manual" },
      { key: "impression_company", label: "Overall impression of ExecuTrain as a Company" },
      { key: "customer_services", label: "Customer Service and Technical Support" },
    ];

    let eCurrentY = eTableTop + eRowH;
    qKeys.forEach((q, idx) => {
      const isEven = idx % 2 === 0;
      doc
        .rect(40, eCurrentY, printableWidth, eRowH)
        .fill(isEven ? "#FFFFFF" : COLOR_BG_LIGHT);

      doc.strokeColor(COLOR_BORDER).lineWidth(0.5).rect(40, eCurrentY, printableWidth, eRowH).stroke();

      const qDist = data.evaluationSummary.questionDistribution[q.key];

      doc.font("Helvetica").fontSize(8.5).fillColor(COLOR_TEXT);
      doc.text(String(idx + 1), 45, eCurrentY + 5, { width: 25, align: "center", lineBreak: false });
      doc.text(q.label, 75, eCurrentY + 5, { width: 275, lineBreak: false });

      [1, 2, 3, 4, 5].forEach((scoreVal, sIdx) => {
        const count = qDist?.counts[scoreVal] || 0;
        const cellX = 355 + sIdx * 32;
        if (count > 0) {
          doc.font("Helvetica-Bold").fontSize(8.5).fillColor(COLOR_SECONDARY);
          doc.text(String(count), cellX, eCurrentY + 5, { width: 30, align: "center", lineBreak: false });
        }
      });

      eCurrentY += eRowH;
    });

    // Note below table
    let qFY = eCurrentY + 10;
    doc
      .font("Helvetica-Oblique")
      .fontSize(8)
      .fillColor(COLOR_MUTED)
      .text(
        isId
          ? "Note: Semua komentar yang tercantum di bawah ini adalah Komentar asli dari formulir evaluasi Partisipan"
          : "Note: All comments listed below are original comments from Participants' evaluation forms.",
        40,
        qFY,
        { width: printableWidth, lineBreak: false }
      );

    qFY += 15;

    const feedbackSections = isId
      ? [
          {
            title: "Hal terbaik dari pelatihan ini:",
            items: data.evaluationSummary.bestThingComments,
          },
          {
            title: "Jika ada satu hal yang dapat diubah dari pelatihan ini, saya akan...",
            items: data.evaluationSummary.changeThingComments,
          },
          {
            title: "Pelatihan atau topik tambahan apa yang ingin diikuti di masa mendatang?",
            items: data.evaluationSummary.additionalCoursesComments,
          },
          {
            title: "Komentar tambahan:",
            items: data.evaluationSummary.additionalGeneralComments,
          },
        ]
      : [
          {
            title: "The best thing about this course was:",
            items: data.evaluationSummary.bestThingComments,
          },
          {
            title: "If I could change one thing about this course, I would...",
            items: data.evaluationSummary.changeThingComments,
          },
          {
            title: "What additional courses or what type of trainings would you like to have available in the future?",
            items: data.evaluationSummary.additionalCoursesComments,
          },
          {
            title: "Additional comments:",
            items: data.evaluationSummary.additionalGeneralComments,
          },
        ];

    for (const sec of feedbackSections) {
      doc
        .font("Helvetica-Bold")
        .fontSize(9)
        .fillColor(COLOR_PRIMARY)
        .text(sec.title, 40, qFY, { lineBreak: false });

      qFY += 13;

      for (const item of sec.items.slice(0, 5)) {
        doc.circle(46, qFY + 4, 1.8).fill(COLOR_MUTED);
        doc
          .font("Helvetica")
          .fontSize(8)
          .fillColor(COLOR_TEXT)
          .text(item, 54, qFY, { width: printableWidth - 20, lineBreak: false });
        qFY += 13;
      }
      qFY += 5;
    }

    // ==========================================
    // PAGE: CHARTS (QUESTIONS 1, 2, 3, 4) - PIE CHARTS
    // ==========================================
    doc.addPage({ size: "A4", layout: "portrait" });
    drawPageHeader(doc, "Attachment 5: Score Evaluation Chart (1)", logoPath);

    doc
      .font("Helvetica-Bold")
      .fontSize(14)
      .fillColor(COLOR_PRIMARY)
      .text("Score Evaluation Chart", 40, 75, { width: printableWidth, align: "center", lineBreak: false });

    doc
      .font("Helvetica")
      .fontSize(9.5)
      .fillColor(COLOR_MUTED)
      .text(
        isId ? "5 = Sangat Puas; 1 = Sangat Mengecewakan" : "5 = Very Satisfied; 1 = Very Disappointing",
        40,
        93,
        { width: printableWidth, align: "center", lineBreak: false }
      );

    const totalParticipants = data.evaluationSummary.totalFeedbackForms || 1;

    // Row 1
    const q1Dist = data.evaluationSummary.questionDistribution["overall"]?.counts ?? {};
    drawPieChart(doc, 160, 225, 55, "Overall rating of this training", q1Dist, totalParticipants);

    const q2Dist = data.evaluationSummary.questionDistribution["instructor_understanding"]?.counts ?? {};
    drawPieChart(doc, 395, 225, 55, "Instructor’s understanding of subject", q2Dist, totalParticipants);

    // Row 2
    const q3Dist = data.evaluationSummary.questionDistribution["instructor_presentation"]?.counts ?? {};
    drawPieChart(doc, 160, 445, 55, "Instructor’s presentation", q3Dist, totalParticipants);

    const q4Dist = data.evaluationSummary.questionDistribution["class_manual"]?.counts ?? {};
    drawPieChart(doc, 395, 445, 55, "Class manual", q4Dist, totalParticipants);

    // ==========================================
    // PAGE: CHARTS (QUESTIONS 5, 6) - PIE CHARTS
    // ==========================================
    doc.addPage({ size: "A4", layout: "portrait" });
    drawPageHeader(doc, "Attachment 5: Score Evaluation Chart (2)", logoPath);

    doc
      .font("Helvetica-Bold")
      .fontSize(14)
      .fillColor(COLOR_PRIMARY)
      .text("Score Evaluation Chart", 40, 75, { width: printableWidth, align: "center", lineBreak: false });

    doc
      .font("Helvetica")
      .fontSize(9.5)
      .fillColor(COLOR_MUTED)
      .text(
        isId ? "5 = Sangat Puas; 1 = Sangat Mengecewakan" : "5 = Very Satisfied; 1 = Very Disappointing",
        40,
        93,
        { width: printableWidth, align: "center", lineBreak: false }
      );

    // Top row with 2 Pie Charts
    const q5Dist = data.evaluationSummary.questionDistribution["impression_company"]?.counts ?? {};
    drawPieChart(doc, 160, 225, 55, "Overall impression of ExecuTrain as a Company", q5Dist, totalParticipants);

    const q6Dist = data.evaluationSummary.questionDistribution["customer_services"]?.counts ?? {};
    drawPieChart(doc, 395, 225, 55, "Customer Service and Technical Support", q6Dist, totalParticipants);

    // ==========================================
    // PAGE: RAW FEEDBACK MATRIX (LANDSCAPE A4)
    // ==========================================
    doc.addPage({ size: "A4", layout: "landscape", margins: { top: 30, bottom: 30, left: 30, right: 30 } });
    drawPageHeader(doc, "Attachment 5: Raw Feedback Data Matrix", logoPath, true);

    const lWidth = 841.89 - 60; // 781.89

    doc
      .font("Helvetica-Bold")
      .fontSize(13)
      .fillColor(COLOR_PRIMARY)
      .text(
        isId
          ? "TABEL EVALUASI KELAS KESELURUHAN (RAW FEEDBACK DATA MATRIX)"
          : "OVERALL CLASS EVALUATION TABLE (RAW FEEDBACK DATA MATRIX)",
        30,
        65,
        { lineBreak: false }
      );

    const mTop = 85;
    const mRowH = 34;

    // Table Header (13 columns matching reference document)
    doc.rect(30, mTop, lWidth, 24).fill(COLOR_PRIMARY);

    doc.font("Helvetica-Bold").fontSize(7).fillColor("#FFFFFF");
    doc.text("NO", 31, mTop + 8, { width: 18, align: "center", lineBreak: false });
    doc.text(isId ? "NAMA PESERTA" : "PARTICIPANT NAME", 50, mTop + 8, { width: 70, lineBreak: false });
    doc.text("Q1", 121, mTop + 8, { width: 22, align: "center", lineBreak: false });
    doc.text("Q2", 143, mTop + 8, { width: 22, align: "center", lineBreak: false });
    doc.text("Q3", 165, mTop + 8, { width: 22, align: "center", lineBreak: false });
    doc.text("Q4", 187, mTop + 8, { width: 22, align: "center", lineBreak: false });
    doc.text("Q5", 209, mTop + 8, { width: 22, align: "center", lineBreak: false });
    doc.text("Q6", 231, mTop + 8, { width: 22, align: "center", lineBreak: false });
    doc.text(isId ? "REKOMENDASI" : "RECOMMEND", 254, mTop + 8, { width: 34, align: "center", lineBreak: false });
    doc.text(isId ? "HAL TERBAIK" : "THE BEST THING", 290, mTop + 8, { width: 140, lineBreak: false });
    doc.text(isId ? "JIKA BISA DIUBAH" : "IF I COULD CHANGE", 432, mTop + 8, { width: 125, lineBreak: false });
    doc.text(isId ? "PELATIHAN TAMBAHAN" : "ADDITIONAL COURSES", 559, mTop + 8, { width: 125, lineBreak: false });
    doc.text(isId ? "KOMENTAR TAMBAHAN" : "ADDITIONAL COMMENTS", 686, mTop + 8, { width: 122, lineBreak: false });

    let mY = mTop + 24;
    data.participants.forEach((p, idx) => {
      const isEven = idx % 2 === 0;
      doc
        .rect(30, mY, lWidth, mRowH)
        .fill(isEven ? "#FFFFFF" : COLOR_BG_LIGHT);

      doc.strokeColor(COLOR_BORDER).lineWidth(0.5).rect(30, mY, lWidth, mRowH).stroke();

      doc.font("Helvetica").fontSize(7.5).fillColor(COLOR_TEXT);
      doc.text(String(idx + 1), 31, mY + 6, { width: 18, align: "center", lineBreak: false });
      doc.font("Helvetica-Bold").text(p.name, 50, mY + 6, { width: 70, ellipsis: true, lineBreak: false });

      doc.font("Helvetica").fontSize(7.5);
      const scoreText = (score: number) => p.hasEvaluation && score > 0 ? String(score) : "-";
      doc.text(scoreText(p.evaluationFeedback.overall), 121, mY + 6, { width: 22, align: "center", lineBreak: false });
      doc.text(scoreText(p.evaluationFeedback.instructor_understanding), 143, mY + 6, { width: 22, align: "center", lineBreak: false });
      doc.text(scoreText(p.evaluationFeedback.instructor_presentation), 165, mY + 6, { width: 22, align: "center", lineBreak: false });
      doc.text(scoreText(p.evaluationFeedback.class_manual), 187, mY + 6, { width: 22, align: "center", lineBreak: false });
      doc.text(scoreText(p.evaluationFeedback.impression_company), 209, mY + 6, { width: 22, align: "center", lineBreak: false });
      doc.text(scoreText(p.evaluationFeedback.customer_services), 231, mY + 6, { width: 22, align: "center", lineBreak: false });

      // Recommend (Yes)
      doc.text(p.evaluationFeedback.recommend || "-", 254, mY + 6, { width: 34, align: "center", lineBreak: false });

      doc.text(p.evaluationFeedback.bestThing || "-", 290, mY + 4, { width: 140, height: 26, ellipsis: true });
      doc.text(p.evaluationFeedback.changeThing || "-", 432, mY + 4, { width: 125, height: 26, ellipsis: true });
      doc.text(p.evaluationFeedback.additionalCourses || "-", 559, mY + 4, { width: 125, height: 26, ellipsis: true });
      doc.text(p.evaluationFeedback.additionalComments || "-", 686, mY + 4, { width: 122, height: 26, ellipsis: true });

      mY += mRowH;
    });
  }

    // ==========================================
    // PAGE: BACK COVER
    // ==========================================
    doc.addPage({ size: "A4", layout: "portrait" });
    doc.rect(0, 0, 595.28, 12).fill(COLOR_PRIMARY);

    if (logoPath) {
      try {
        doc.image(logoPath, 207, 280, { width: 180 });
      } catch {
        doc.font("Helvetica-Bold").fontSize(26).fillColor(COLOR_PRIMARY).text("ExecuTrain", 50, 280, {
          width: 495,
          align: "center",
        });
      }
    } else {
      doc.font("Helvetica-Bold").fontSize(26).fillColor(COLOR_PRIMARY).text("ExecuTrain", 50, 280, {
        width: 495,
        align: "center",
      });
    }

    doc
      .font("Helvetica-Bold")
      .fontSize(16)
      .fillColor(COLOR_SECONDARY)
      .text("Thank you for choosing ExecuTrain", 50, 420, { width: 495, align: "center" });

    doc
      .strokeColor(COLOR_PRIMARY)
      .lineWidth(2)
      .moveTo(247, 450)
      .lineTo(347, 450)
      .stroke();

    doc
      .font("Helvetica-Bold")
      .fontSize(10)
      .fillColor(COLOR_PRIMARY)
      .text("PT EXECU TRAIN NUSANTARA JAYA", 50, 475, { width: 495, align: "center" });

    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor(COLOR_MUTED)
      .text("Plaza Sentral 7th Floor, Jl. Jend. Sudirman Kav. 47, Jakarta 12930, Indonesia", 50, 495, {
        width: 495,
        align: "center",
      });

    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor(COLOR_MUTED)
      .text("Phone: +62 21 5790 6000  •  Email: info@executrain.co.id", 50, 515, {
        width: 495,
        align: "center",
      });

    doc
      .font("Helvetica-Bold")
      .fontSize(10)
      .fillColor(COLOR_PRIMARY)
      .text("www.executrain.co.id", 50, 540, { width: 495, align: "center" });

    doc.rect(0, 841.89 - 12, 595.28, 12).fill(COLOR_PRIMARY);

    // ==========================================
    // ADD PAGE NUMBERS & FOOTERS ACROSS PAGES
    // ==========================================
    const range = doc.bufferedPageRange();
    const totalPages = range.count;

    // Pages that shouldn't have normal footers: Cover (0), Title divider (1), Back cover (totalPages - 1)
    for (let i = 0; i < totalPages; i++) {
      doc.switchToPage(i);
      const isLandscape = doc.page.layout === "landscape";
      if (i !== 0 && i !== 1 && i !== totalPages - 1) {
        drawPageFooter(doc, i + 1, isLandscape, lang);
      }
    }

    doc.end();
  });
}
