import fs from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";
import { PDFDocument as PdfLibDocument } from "pdf-lib";
import type { RecapData, RecapParticipant } from "./recap-report.types";

const COLOR_BRAND = "#9E1B32"; // Preserve the original color when a logo image cannot be loaded
const COLOR_PRIMARY = "#111111";
const COLOR_SECONDARY = "#262626";
const COLOR_TEXT = "#333333";
const COLOR_MUTED = "#666666";
const COLOR_BORDER = "#BDBDBD";
const COLOR_BG_LIGHT = "#F2F2F2";
const COLOR_BAR_PRE = "#222222";
const COLOR_BAR_POST = "#888888";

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
  _tag: string,
  title: string,
  courseName: string,
  logoPath: string | null,
  accountName?: string,
  dateStr?: string,
  _lang: "en" | "id" = "en"
) {
  doc.addPage({ size: "A4", layout: "portrait", margins: { top: 40, bottom: 40, left: 40, right: 40 } });

  if (logoPath) {
    try {
      doc.image(logoPath, 50, 50, { width: 110 });
    } catch {
      doc.font("Helvetica-Bold").fontSize(16).fillColor(COLOR_PRIMARY).text("ExecuTrain", 50, 50);
    }
  }

  let y = 260;
  doc.font("Helvetica-Bold").fontSize(20).fillColor(COLOR_PRIMARY).text(title, 50, y, { width: 495, align: "center" });
  y += doc.heightOfString(title, { width: 495 }) + 12;

  doc.font("Helvetica-Bold").fontSize(16).fillColor("#111111").text(courseName, 50, y, { width: 495, align: "center" });
  y += doc.heightOfString(courseName, { width: 495 }) + 10;

  if (accountName) {
    doc.font("Helvetica").fontSize(14).fillColor("#111111").text("for", 50, y, { width: 495, align: "center" });
    y += 22;
    doc.font("Helvetica-Bold").fontSize(16).fillColor("#111111").text(accountName, 50, y, { width: 495, align: "center" });
    y += doc.heightOfString(accountName, { width: 495 }) + 16;
  }

  if (dateStr) {
    doc.font("Helvetica").fontSize(13).fillColor("#111111").text(dateStr, 50, y, { width: 495, align: "center" });
  }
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
  doc
    .roundedRect(cx - 112, cy - radius - 45, 224, 185, 6)
    .strokeColor(COLOR_BORDER)
    .lineWidth(0.8)
    .stroke();

  doc.font("Helvetica-Bold").fontSize(10).fillColor(COLOR_SECONDARY);
  doc.text(title, cx - 104, cy - radius - 35, { width: 208, align: "center" });

  const colors: Record<number, string> = {
    5: "#111111",
    4: "#4D4D4D",
    3: "#888888",
    2: "#C2C2C2",
    1: "#E8E8E8",
  };

  const textColors: Record<number, string> = {
    5: "#FFFFFF",
    4: "#FFFFFF",
    3: "#FFFFFF",
    2: "#111111",
    1: "#111111",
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
    doc.circle(cx, cy, radius).fillAndStroke("#E5E5E5", COLOR_BORDER);
    return;
  }

  if (activeSlices.length === 1) {
    const s = activeSlices[0];
    doc.circle(cx, cy, radius).fillAndStroke(colors[s.score] || "#111111", "#FFFFFF");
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
    doc.fillColor(colors[slice.score] || "#4D4D4D").fill();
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
  sections?: RecapSections,
  outlinePdf?: Buffer,
  coverPhoto?: Buffer,
): Promise<Buffer> {
  const logoPath = findLogoPath();
  const isId = lang === "id";
  const includeCourseOutline = !sections || sections.courseOutline !== false;
  const outlineDoc = includeCourseOutline && outlinePdf?.length ? await PdfLibDocument.load(outlinePdf) : null;
  const outlinePageCount = outlineDoc ? outlineDoc.getPageCount() : 0;
  let attachment2InsertIndex: number | null = null;

  const mainBuffer = await new Promise<Buffer>((resolve, reject) => {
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
    // PAGE 1: COVER PAGE (documentation photo sits behind the existing cover artwork)
    // ==========================================
    if (coverPhoto?.length) {
      try {
        doc.save();
        try {
          // Let the photo extend under the existing right and lower cover artwork.
          // Crop it to fill the whole area so its aspect ratio cannot leave white gaps.
          // The photo fills only the white panel: it follows the gold/red curve
          // on the right and the slate-blue curve along the bottom.
          const coverArea = { x: 0, y: 118, width: 535, height: 382 };
          const image = doc.openImage(coverPhoto);
          const scale = Math.max(coverArea.width / image.width, coverArea.height / image.height);
          const imageWidth = image.width * scale;
          const imageHeight = image.height * scale;
          const imageX = coverArea.x + (coverArea.width - imageWidth) / 2;
          const imageY = coverArea.y + (coverArea.height - imageHeight) / 2;

          doc
            .moveTo(0, 118)
            .lineTo(498, 118)
            .bezierCurveTo(539, 260, 530, 420, 500, 500)
            .bezierCurveTo(380, 468, 180, 465, 0, 495)
            .closePath()
            .clip();
          doc.image(coverPhoto, imageX, imageY, { width: imageWidth, height: imageHeight });
        } finally {
          doc.restore();
        }
      } catch (error) {
        console.warn("Could not render training documentation photo on report cover", error);
      }
    }

    if (logoPath) {
      try {
        doc.image(logoPath, 300, 48, { width: 170 });
      } catch {
        doc.font("Helvetica-Bold").fontSize(22).fillColor(COLOR_BRAND).text("ExecuTrain", 300, 48);
      }
    } else {
      doc.font("Helvetica-Bold").fontSize(22).fillColor(COLOR_BRAND).text("ExecuTrain", 300, 48);
    }

    // Dark slate curved lower cover section
    doc.save();
    doc
      .moveTo(0, 495)
      .bezierCurveTo(180, 465, 380, 468, 520, 505)
      .lineTo(595.28, 525)
      .lineTo(595.28, 841.89)
      .lineTo(0, 841.89)
      .closePath()
      .fill("#2D3741");
    doc.restore();

    // Crimson curved right-edge accent stripe + thin gold line
    doc.save();
    doc
      .moveTo(485, 0)
      .bezierCurveTo(548, 280, 545, 580, 452, 841.89)
      .lineTo(595.28, 841.89)
      .lineTo(595.28, 0)
      .closePath()
      .fill("#9B0C14");
    doc.restore();

    doc.save();
    doc
      .strokeColor("#D4AF37")
      .lineWidth(1.2)
      .moveTo(476, 0)
      .bezierCurveTo(539, 280, 536, 580, 443, 841.89)
      .stroke();
    doc.restore();

    // Cover text only (Training Report:, training_name, place, date_session, For account_name)
    doc.font("Helvetica-Bold").fontSize(22).fillColor("#FFFFFF");
    doc.text("Training Report:", 32, 575, { width: 410 });
    doc.text(data.courseName, 32, 604, { width: 410 });
    doc.text(`Jakarta, ${data.dateDisplay}`, 32, 633, { width: 410 });
    doc.font("Helvetica-Bold").fontSize(18).fillColor("#FFFFFF");
    doc.text(`For ${data.accountName}`, 32, 712, { width: 410 });

    // ==========================================
    // PAGE 2: TRANSITION / TITLE PAGE
    // ==========================================
    doc.addPage({ size: "A4", layout: "portrait" });
    doc.font("Helvetica-Bold").fontSize(21).fillColor(COLOR_PRIMARY);
    doc.text("Training Report", 50, 165, { width: 495, align: "center" });
    doc.fillColor("#111111");
    doc.text(data.courseName, 50, 193, { width: 495, align: "center" });
    doc.text("for", 50, 221, { width: 495, align: "center" });
    doc.text(data.accountName, 50, 249, { width: 495, align: "center" });
    doc.text(`Jakarta, ${data.dateDisplay}`, 50, 305, { width: 495, align: "center" });

    if (logoPath) {
      try {
        doc.image(logoPath, 172, 645, { width: 250 });
      } catch {
        doc.font("Helvetica-Bold").fontSize(24).fillColor(COLOR_BRAND).text("ExecuTrain", 50, 650, { width: 495, align: "center" });
      }
    } else {
      doc.font("Helvetica-Bold").fontSize(24).fillColor(COLOR_BRAND).text("ExecuTrain", 50, 650, { width: 495, align: "center" });
    }

    doc.font("Helvetica").fontSize(11).fillColor("#111111");
    doc.text("Setiabudi Atrium Unit 203", 50, 716, { width: 495, align: "center" });
    doc.text("Jl. HR. Rasuna Said Kav. 62", 50, 734, { width: 495, align: "center" });
    doc.text("Jakarta Selatan - 12920", 50, 752, { width: 495, align: "center" });

    // ==========================================
    // PAGE 3: EXECUTIVE SUMMARY
    // ==========================================
    if (!sections || sections.executiveSummary !== false) {
      doc.addPage({ size: "A4", layout: "portrait" });
      doc.font("Helvetica-Bold").fontSize(14).fillColor("#111111");
      doc.text("Training Report", 45, 70, { width: 505, align: "center" });
      doc.text(data.courseName, 45, 88, { width: 505, align: "center" });
      doc.text("for", 45, 106, { width: 505, align: "center" });
      doc.text(data.accountName, 45, 124, { width: 505, align: "center" });

      let exY = 164;
      doc.font("Helvetica-Bold").fontSize(10).fillColor("#111111").text("Topic:", 70, exY);
      doc.font("Helvetica").fontSize(10).text(`${data.courseName} for ${data.accountName}`, 70, exY + 13, { width: 455 });
      exY += 36;

      doc.font("Helvetica-Bold").fontSize(10).text("Date:", 70, exY);
      doc.font("Helvetica").fontSize(10).text(data.dateDisplay, 70, exY + 13, { width: 455 });
      exY += 36;

      doc.font("Helvetica-Bold").fontSize(10).text("Venue:", 70, exY);
      doc.font("Helvetica").fontSize(10).text(data.locationName, 70, exY + 13, { width: 455 });
      if (data.locationAddress) {
        doc.text(data.locationAddress, 70, exY + 26, { width: 455 });
        exY += 16;
      }
      exY += 38;

      doc.font("Helvetica-Bold").fontSize(10).text("Participants:", 70, exY);
      exY += 15;
      const halfCount = Math.ceil(data.participants.length / 2);
      const colLeft = data.participants.slice(0, halfCount);
      const colRight = data.participants.slice(halfCount);
      const rowHeight = 13;
      const maxRows = Math.max(colLeft.length, colRight.length);
      doc.font("Helvetica").fontSize(9.5).fillColor("#111111");
      for (let idx = 0; idx < maxRows; idx++) {
        const yPos = exY + idx * rowHeight;
        if (yPos > 560) break;
        if (colLeft[idx]) doc.text(`${idx + 1}.  ${colLeft[idx].name}`, 85, yPos, { width: 205, ellipsis: true, lineBreak: false });
        if (colRight[idx]) doc.text(`${halfCount + idx + 1}.  ${colRight[idx].name}`, 315, yPos, { width: 205, ellipsis: true, lineBreak: false });
      }
      exY += Math.min(maxRows, 16) * rowHeight + 18;

      doc.font("Helvetica-Bold").fontSize(10).fillColor("#111111").text("Comments & Suggestions", 70, exY);
      exY += 15;
      doc.font("Helvetica-Bold").fontSize(9.5).text("Comments:", 70, exY);
      exY += 13;
      doc.font("Helvetica").fontSize(9.5).text(`•  ${data.trainerNote || "-"}`, 85, exY, { width: 435 });
      exY += Math.max(18, doc.heightOfString(`•  ${data.trainerNote || "-"}`, { width: 435 }) + 8);

      doc.font("Helvetica-Bold").fontSize(9.5).text("Suggestions:", 70, exY);
      exY += 13;
      doc.font("Helvetica").fontSize(9.5).text(`•  ${data.trainerSuggestions || "-"}`, 85, exY, { width: 435 });

      // Signatures at bottom
      const sigY = 665;
      const todayFormatted = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", day: "numeric", month: "long", year: "numeric" }).format(new Date());
      doc.font("Helvetica").fontSize(10).fillColor("#111111");
      doc.text("Acknowledged by,", 100, sigY);
      doc.text(`Jakarta, ${todayFormatted}`, 375, sigY);

      doc.font("Helvetica-Bold").fontSize(10);
      doc.text("Agus Budiharto", 100, sigY + 62, { underline: true });
      doc.text("General Manager", 100, sigY + 76);

      doc.text(data.trainerName, 375, sigY + 62, { underline: true });
      doc.text("Instructor", 388, sigY + 76);
    }

    // ==========================================
    // PAGE 4: ATTACHMENTS INDEX
    // ==========================================
    doc.addPage({ size: "A4", layout: "portrait" });
    doc.font("Helvetica-Bold").fontSize(10.5).fillColor("#111111").text("Attachments:", 70, 95);
    const attachmentItems = [
      (!sections || sections.prePostResults !== false) ? "Pre-Post Test Results" : null,
      includeCourseOutline ? "ExecuTrain Course Outline and Agenda" : null,
      (!sections || sections.attendanceList !== false) ? "Participant Attendance List" : null,
      (!sections || sections.individualEvaluation !== false) ? "Participant Training Evaluation (for each participant)" : null,
      (!sections || sections.classEvaluation !== false) ? "ExecuTrain of Jakarta Class Evaluation" : null,
    ].filter((item): item is string => Boolean(item));
    attachmentItems.forEach((item, idx) => {
      doc.font("Helvetica-Bold").fontSize(10).fillColor("#111111").text(`${idx + 1}.  ${item}`, 88, 114 + idx * 17);
    });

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
    const colName = 80;
    const colPre = 355;
    const colPost = 455;
    const rowHeight = 22;

    // Header Row
    doc.rect(40, tableTop, printableWidth, rowHeight).fill(COLOR_PRIMARY);

    doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#FFFFFF");
    doc.text("NO", colNo + 5, tableTop + 6, { width: 30, align: "center" });
    doc.text(isId ? "NAMA PESERTA" : "PARTICIPANT NAME", colName + 5, tableTop + 6, { width: 265 });
    doc.text("PRE TEST", colPre, tableTop + 6, { width: 90, align: "center" });
    doc.text("POST TEST", colPost, tableTop + 6, { width: 95, align: "center" });

    let currentY = tableTop + rowHeight;
    data.participants.forEach((p, idx) => {
      const isEven = idx % 2 === 0;
      doc
        .rect(40, currentY, printableWidth, rowHeight)
        .fill(isEven ? "#FFFFFF" : COLOR_BG_LIGHT);

      doc.strokeColor(COLOR_BORDER).lineWidth(0.5).rect(40, currentY, printableWidth, rowHeight).stroke();

      doc.font("Helvetica").fontSize(8.5).fillColor(COLOR_TEXT);
      doc.text(String(idx + 1), colNo + 5, currentY + 6, { width: 30, align: "center" });
      doc.text(p.name, colName + 5, currentY + 6, { width: 265 });
      doc.text(p.preTestScore === null ? "-" : String(p.preTestScore), colPre, currentY + 6, { width: 90, align: "center" });
      doc.text(p.postTestScore === null ? "-" : String(p.postTestScore), colPost, currentY + 6, { width: 95, align: "center" });

      currentY += rowHeight;
    });

    // Summary Row
    doc.rect(40, currentY, printableWidth, rowHeight + 2).fill("#E5E5E5");
    doc.strokeColor(COLOR_BORDER).lineWidth(1).rect(40, currentY, printableWidth, rowHeight + 2).stroke();

    doc.font("Helvetica-Bold").fontSize(9).fillColor(COLOR_SECONDARY);
    doc.text(isId ? "RATA - RATA (AVERAGE)" : "AVERAGE", colName + 5, currentY + 6, { width: 265 });
    doc.text(data.preTestAvg === null ? "-" : String(data.preTestAvg), colPre, currentY + 6, { width: 90, align: "center" });
    doc.text(data.postTestAvg === null ? "-" : String(data.postTestAvg), colPost, currentY + 6, { width: 95, align: "center" });

    currentY += rowHeight + 25;

    // Horizontal Bar Chart
    const chartBoxTop = currentY - 10;
    const chartParticipants = data.participants.slice(0, 9);

    doc
      .font("Helvetica-Bold")
      .fontSize(11)
      .fillColor(COLOR_SECONDARY)
      .text(isId ? "Grafik Perbandingan Nilai Pre-Test dan Post-Test" : "Pre-Test vs Post-Test Score Comparison Chart", 52, currentY);

    // Chart Legend
    doc.rect(350, currentY + 2, 12, 10).fill(COLOR_BAR_PRE);
    doc.font("Helvetica").fontSize(8).fillColor(COLOR_TEXT).text("Pre-Test", 366, currentY + 3);

    doc.rect(430, currentY + 2, 12, 10).fill(COLOR_BAR_POST);
    doc.font("Helvetica").fontSize(8).fillColor(COLOR_TEXT).text("Post-Test", 446, currentY + 3);

    currentY += 22;

    const maxScore = 100;
    const barMaxWidth = 220;

    chartParticipants.forEach((p) => {
      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor(COLOR_TEXT)
        .text(p.name, 52, currentY + 4, { width: 120, ellipsis: true });

      // Pre-test bar
      if (p.preTestScore !== null) {
        const preWidth = Math.max(8, (p.preTestScore / maxScore) * barMaxWidth);
        doc.rect(177, currentY + 2, preWidth, 8).fill(COLOR_BAR_PRE);
        doc.font("Helvetica-Bold").fontSize(7).fillColor(COLOR_BAR_PRE).text(String(p.preTestScore), 182 + preWidth, currentY + 2);
      } else {
        doc.font("Helvetica-Bold").fontSize(7).fillColor(COLOR_MUTED).text("-", 182, currentY + 2);
      }

      // Post-test bar
      if (p.postTestScore !== null) {
        const postWidth = Math.max(8, (p.postTestScore / maxScore) * barMaxWidth);
        doc.rect(177, currentY + 12, postWidth, 8).fill(COLOR_BAR_POST);
        doc.font("Helvetica-Bold").fontSize(7).fillColor(COLOR_BAR_POST).text(String(p.postTestScore), 182 + postWidth, currentY + 12);
      } else {
        doc.font("Helvetica-Bold").fontSize(7).fillColor(COLOR_MUTED).text("-", 182, currentY + 12);
      }

      currentY += 24;
    });

    const chartBoxHeight = Math.max(50, currentY - chartBoxTop + 8);
    doc
      .roundedRect(40, chartBoxTop, printableWidth, chartBoxHeight, 6)
      .strokeColor(COLOR_BORDER)
      .lineWidth(0.8)
      .stroke();
  }

    // ==========================================
    // PAGE 6: ATTACHMENT 2 DIVIDER (Real uploaded Outline PDF inserted right after this page)
    // ==========================================
    if (includeCourseOutline) {
      drawDividerPage(
        doc,
        "Attachment 2",
        "Course Outline & Agenda",
        data.courseName,
        logoPath,
        data.accountName,
        data.dateDisplay,
        lang
      );
      attachment2InsertIndex = doc.bufferedPageRange().count;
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
    const attRowH = 22;
    const drawAttendanceHeader = () => {
      doc.rect(40, attTop, printableWidth, attRowH).fill("#111111");
      doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#FFFFFF");
      doc.text("No", 45, attTop + 6, { width: 28, align: "center" });
      doc.text("Date and Time", 78, attTop + 6, { width: 115 });
      doc.text("Full Name", 198, attTop + 6, { width: 165 });
      doc.text("Email Address", 368, attTop + 6, { width: 182 });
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

      doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#111111");
      doc.text(String(idx + 1), 45, attY + 6, { width: 28, align: "center" });
      doc.font("Helvetica").fillColor(COLOR_TEXT);
      doc.text(`${row.sessionDate}${row.checkinTime ? ` ${row.checkinTime}` : " -"}`, 78, attY + 6, { width: 115, lineBreak: false });
      doc.text(row.participantName, 198, attY + 6, { width: 165, ellipsis: true, lineBreak: false });
      doc.text(row.email || "-", 368, attY + 6, { width: 182, ellipsis: true, lineBreak: false });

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

      // Student Header Info Card
      const sCardY = 95;
      doc.roundedRect(40, sCardY, printableWidth, 84, 5).fillAndStroke(COLOR_BG_LIGHT, COLOR_BORDER);
      doc.rect(40, sCardY, 5, 84).fill(COLOR_PRIMARY);

      doc.font("Helvetica-Bold").fontSize(9).fillColor(COLOR_SECONDARY);
      doc.text(isId ? "Nama Peserta" : "Participant Name", 55, sCardY + 12);
      doc.text(":", 145, sCardY + 12);
      doc.font("Helvetica-Bold").fontSize(10).fillColor(COLOR_PRIMARY).text(student.name, 155, sCardY + 11, { width: 170 });

      doc.font("Helvetica-Bold").fontSize(9).fillColor(COLOR_SECONDARY);
      doc.text(isId ? "Perusahaan" : "Company", 55, sCardY + 34);
      doc.text(":", 145, sCardY + 34);
      doc.font("Helvetica").fontSize(9).fillColor(COLOR_TEXT).text(data.accountName, 155, sCardY + 34, { width: 170 });

      doc.font("Helvetica-Bold").fontSize(9).fillColor(COLOR_SECONDARY);
      doc.text(isId ? "Materi / Kelas" : "Course", 55, sCardY + 56);
      doc.text(":", 145, sCardY + 56);
      doc.font("Helvetica").fontSize(9).fillColor(COLOR_TEXT).text(data.courseName, 155, sCardY + 56, { width: 380 });

      doc.font("Helvetica-Bold").fontSize(9).fillColor(COLOR_SECONDARY);
      doc.text(isId ? "Tanggal Pelatihan" : "Training Date", 330, sCardY + 12);
      doc.text(":", 405, sCardY + 12);
      doc.font("Helvetica").fontSize(9).fillColor(COLOR_TEXT).text(data.dateDisplay, 415, sCardY + 12, { width: 130 });

      doc.font("Helvetica-Bold").fontSize(9).fillColor(COLOR_SECONDARY);
      doc.text(isId ? "Instruktur" : "Instructor", 330, sCardY + 34);
      doc.text(":", 405, sCardY + 34);
      doc.font("Helvetica").fontSize(9).fillColor(COLOR_TEXT).text(data.trainerName, 415, sCardY + 34, { width: 130 });

      // Criteria Table Heading
      doc
        .font("Helvetica-Bold")
        .fontSize(9.5)
        .fillColor(COLOR_SECONDARY)
        .text("I. Evaluation for student during the training:", 40, 192);

      // Criteria Table
      const cTableTop = 208;
      const cRowH = 24;
      const cColW = 42;

      doc.rect(40, cTableTop, printableWidth, cRowH + 2).fill(COLOR_PRIMARY);

      doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#FFFFFF");
      doc.text("NO", 45, cTableTop + 8, { width: 25, align: "center" });
      doc.text(isId ? "KRITERIA PENILAIAN" : "ASSESSMENT CRITERIA", 75, cTableTop + 8, { width: 220 });
      doc.text("1", 300, cTableTop + 8, { width: cColW, align: "center" });
      doc.text("2", 342, cTableTop + 8, { width: cColW, align: "center" });
      doc.text("3", 384, cTableTop + 8, { width: cColW, align: "center" });
      doc.text("4", 426, cTableTop + 8, { width: cColW, align: "center" });
      doc.text("5", 468, cTableTop + 8, { width: cColW + 15, align: "center" });

      let cCurrentY = cTableTop + cRowH + 2;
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
      const sNoteY = cCurrentY + 22;
      doc
        .font("Helvetica-Bold")
        .fontSize(10.5)
        .fillColor(COLOR_PRIMARY)
        .text("II. Remarks and Suggestions:", 40, sNoteY);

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

      doc
        .font("Helvetica")
        .fontSize(7.5)
        .fillColor(COLOR_MUTED)
        .text("Note : 1 = Very Disappointed 2= Disappointed 3=Fair 4=Good 5=Excellent", 40, sNoteY + 104);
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
    // PAGE: BACK COVER (Matches Reference PDF Page 52)
    // ==========================================
    doc.addPage({ size: "A4", layout: "portrait" });

    // Left curved dark slate panel + gold accent line
    doc.save();
    doc
      .moveTo(0, 0)
      .lineTo(125, 0)
      .bezierCurveTo(60, 280, 62, 560, 128, 841.89)
      .lineTo(0, 841.89)
      .closePath()
      .fill("#2D3741");
    doc.restore();

    doc.save();
    doc
      .strokeColor("#D4AF37")
      .lineWidth(1.2)
      .moveTo(132, 0)
      .bezierCurveTo(67, 280, 69, 560, 135, 841.89)
      .stroke();
    doc.restore();

    let bcY = 175;
    doc.font("Helvetica-Bold").fontSize(14).fillColor("#4B5563").text("ExecuTrain of Jakarta", 165, bcY);
    bcY += 28;

    doc.font("Helvetica-Bold").fontSize(10).fillColor("#4B5563").text("Our Mission", 165, bcY);
    bcY += 15;
    doc.font("Helvetica").fontSize(9.5).fillColor("#374151").text(
      "Building people’s skills through quality training to support the success of their business.",
      165,
      bcY,
      { width: 380 },
    );
    bcY += 38;

    doc.font("Helvetica-Bold").fontSize(10).fillColor("#4B5563").text("Our Vision", 165, bcY);
    bcY += 15;
    doc.font("Helvetica").fontSize(9.5).fillColor("#374151").text(
      "To be the world’s most imaginative, resourceful training and productivity company, providing customer focused solutions tailored to individual client needs.",
      165,
      bcY,
      { width: 380 },
    );
    bcY += 52;

    doc.font("Helvetica-Bold").fontSize(10).fillColor("#4B5563").text("Our Values", 165, bcY);
    bcY += 16;
    const values = [
      "Operate with a passion for training excellence, quality, and unrivaled customer service, providing the best learning experience to professional users in partnership with their organizations.",
      "Constantly listen to customers and act as one organization worldwide to design, develop and deliver products and services to meet their needs.",
      "Achieve superior results by leveraging the strengths of our worldwide network of learning centers and the dedication and teamwork of our people.",
      "Make ExecuTrain the best place to work in our industry, focusing on the growth of employees, and the success of our franchise operators and affiliates.",
      "Promote respect for individuals, open communications, and the highest level of integrity through our organization.",
    ];
    doc.font("Helvetica").fontSize(9.5).fillColor("#374151");
    for (const val of values) {
      doc.text(`•  ${val}`, 180, bcY, { width: 365 });
      bcY += doc.heightOfString(`•  ${val}`, { width: 365 }) + 6;
    }

    if (logoPath) {
      try {
        doc.image(logoPath, 400, 615, { width: 155 });
      } catch {
        doc.font("Helvetica-Bold").fontSize(20).fillColor(COLOR_BRAND).text("ExecuTrain", 400, 620);
      }
    } else {
      doc.font("Helvetica-Bold").fontSize(20).fillColor(COLOR_BRAND).text("ExecuTrain", 400, 620);
    }

    doc.font("Helvetica").fontSize(9).fillColor("#111827");
    doc.text("Setiabudi Atrium, 2nd Floor, Suite 203", 400, 668, { width: 165 });
    doc.text("Jalan H.R. Rasuna Said Kav 62", 400, 680, { width: 165 });
    doc.text("Jakarta 12920", 400, 692, { width: 165 });
    doc.text("Phone: 62-21-5210793", 400, 704, { width: 165 });
    doc.text("WA: (0812) 9052-9191", 400, 716, { width: 165 });
    doc.text("www.executrain.co.id", 400, 728, { width: 165 });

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
        const displayPageNum =
          attachment2InsertIndex !== null && i >= attachment2InsertIndex
            ? i + 1 + outlinePageCount
            : i + 1;
        drawPageFooter(doc, displayPageNum, isLandscape, lang);
      }
    }

    doc.end();
  });

  if (outlineDoc && attachment2InsertIndex !== null && outlinePageCount > 0) {
    const mergedDoc = await PdfLibDocument.load(mainBuffer);
    const copiedPages = await mergedDoc.copyPages(outlineDoc, outlineDoc.getPageIndices());
    copiedPages.forEach((page, idx) => {
      mergedDoc.insertPage(attachment2InsertIndex! + idx, page);
    });
    return Buffer.from(await mergedDoc.save());
  }

  return mainBuffer;
}
