import { chromium } from "playwright-core";

export type RequestFormPdfInput = {
  requestFormNumber: string;
  submittedAt: Date | string;
  salesRep: string;
  trainingTitle: string;
  sessionDates: string[];
  studentCount: number;
  companyName: string;
  fieldPicName: string;
  fieldPicPhone: string;
  location: string;
  classFormat: "ONLINE" | "OFFLINE" | "INHOUSE" | "HYBRID";
  serviceType: string;
  language: string;
  trainingHours: string;
  amountObserver: number | null;
  checklistItems: string[];
  requirements: {
    roomRental: boolean;
    roomPc: "WITH" | "WITHOUT" | null;
    roomServices: string[];
    prePostTest: boolean;
    trainingReport: boolean;
  };
  notes: string;
};

const escapeHtml = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[character]!));

const displayDate = (value: Date | string) => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta", day: "numeric", month: "long", year: "numeric",
  }).format(date);
};

const displaySessionDates = (values: string[]) => {
  if (!values.length) return "-";
  const monthYearFormatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC", month: "long", year: "numeric",
  });
  const groups: string[] = [];
  let monthKey = "";
  let monthYear = "";
  let days: string[] = [];
  const finishGroup = () => {
    if (days.length) groups.push(`${days.join(", ")} ${monthYear}`);
    days = [];
  };

  for (const value of values) {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00.000Z`) : null;
    if (!date || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
      finishGroup();
      monthKey = "";
      groups.push(value);
      continue;
    }
    const nextMonthKey = value.slice(0, 7);
    if (nextMonthKey !== monthKey) {
      finishGroup();
      monthKey = nextMonthKey;
      monthYear = monthYearFormatter.format(date);
    }
    days.push(String(date.getUTCDate()));
  }
  finishGroup();
  return groups.join(", ");
};

const check = (selected: boolean) => `<span class="check ${selected ? "checked" : ""}"></span>`;

function buildHtml(input: RequestFormPdfInput) {
  const service = input.serviceType.toUpperCase();
  const classes = ["STANDARD", "CUSTOMIZED", "CEO"];
  const requirements = input.requirements;
  const specialInstructionLines = [
    input.trainingHours.trim() ? `Training Hours: ${input.trainingHours.trim()}` : "",
    input.amountObserver !== null && input.amountObserver > 0 ? `Amount Observer: ${input.amountObserver}` : "",
    ...input.checklistItems,
    ...input.notes.split(/\r?\n/).map((line) => line.trim()).filter(Boolean),
  ].filter(Boolean);
  const specialInstructions = specialInstructionLines.map((line) => `<li>${escapeHtml(line)}</li>`).join("");
  const dateList = displaySessionDates(input.sessionDates);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Request Form ${escapeHtml(input.requestFormNumber)}</title>
  <style>
    /* Dimensions and column boundaries follow Template Request Form.docx (US Letter). */
    @page { size: Letter; margin: 24pt 23pt 36pt 32.4pt; }
    * { box-sizing: border-box; }
    body { margin: 0; color: #000; font-family: Arial, Helvetica, sans-serif; font-size: 11pt; line-height: 1.15; }
    .heading { position: relative; min-height: 86pt; padding-top: 12pt; break-inside: avoid; }
    .document-title { margin: 0 0 18pt 57.6pt; font-size: 16pt; font-weight: 700; }
    .notice { position: absolute; top: 0; right: 0; width: 225pt; margin: 0; padding: 4pt 6pt; border: .5pt solid #000; font-family: "Times New Roman", serif; font-size: 11pt; font-weight: 700; }
    .meta { width: 315pt; padding-bottom: 12pt; font-weight: 700; }
    .meta-line { display: grid; grid-template-columns: 93pt 13pt 1fr; }
    .label { font-weight: 700; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; }
    th, td { border: .5pt solid #000; padding: 2pt 5.4pt; vertical-align: top; overflow-wrap: anywhere; }
    th { text-align: center; background: #c0c0c0; font-weight: 700; vertical-align: middle; }
    .column-headings { height: 44pt; }
    .summary { height: 26pt; font-weight: 700; }
    .pic-heading { height: 32pt; }
    .pic-details { height: 76pt; font-weight: 700; }
    .pic-line { display: grid; grid-template-columns: 62pt 7pt 1fr; }
    .format td, .type-options td { height: 25pt; vertical-align: middle; font-weight: 700; }
    .room-options td { height: 53pt; padding-top: 13pt; font-weight: 700; }
    .room-grid { display: grid; grid-template-columns: 102pt 1fr; align-items: start; }
    .room-group { display: flex; flex-direction: column; gap: 2pt; }
    .assessment-options td { height: 32pt; vertical-align: middle; font-weight: 700; }
    .checks { display: flex; flex-wrap: wrap; gap: 6pt 18pt; align-items: center; }
    .check-item { display: inline-flex; align-items: center; gap: 4pt; white-space: nowrap; }
    .check { display: inline-flex; width: 11pt; height: 11pt; border: .5pt solid #000; align-items: center; justify-content: center; font-size: 10pt; line-height: 1; flex-shrink: 0; }
    .check.checked::after { content: "\\2713"; }
    .notes { min-height: 100pt; border: .5pt solid #000; border-top: 0; padding: 14pt 5.4pt 5pt; overflow-wrap: anywhere; }
    .notes-title { margin: 0; font-weight: 700; break-after: avoid; }
    .notes ul { margin: 0; padding-left: 72pt; }
    .notes li { padding-left: 0; white-space: pre-wrap; orphans: 2; widows: 2; }
    tr { break-inside: avoid; }
  </style>
</head>
<body>
  <div class="heading">
    <div class="document-title">Request Form</div>
    <p class="notice">Judul training, Nama company dan Alamat<br />mohon diisi sesuai dengan<br />yang akan dituliskan di report, sertifikat, dll</p>
    <div class="meta">
      <div class="meta-line"><span>Date Submitted</span><span>:</span><span>${escapeHtml(displayDate(input.submittedAt))}</span></div>
      <div class="meta-line"><span>Sales Rep.</span><span>:</span><span>${escapeHtml(input.salesRep || "-")}</span></div>
    </div>
  </div>
  <table class="main">
    <colgroup>${[1918, 1209, 1829, 61, 1097, 886, 4132].map((width) => `<col style="width: ${width / 11132 * 100}%" />`).join("")}</colgroup>
    <tbody>
      <tr class="column-headings"><th colspan="2">Training Title</th><th colspan="2">Date (s)<br />Confirmed</th><th colspan="2">Number of<br />Students/class</th><th>Company Name</th></tr>
      <tr class="summary"><td colspan="2">${escapeHtml(input.trainingTitle || "-")}</td><td colspan="2">${escapeHtml(dateList)}</td><td colspan="2">${escapeHtml(input.studentCount)} pax</td><td>${escapeHtml(input.companyName || "-")}</td></tr>
      <tr class="pic-heading"><th colspan="7">PIC Info</th></tr>
      <tr class="pic-details">
        <td colspan="2"><div class="pic-line"><span>Name</span><span>:</span><span>${escapeHtml(input.fieldPicName || "-")}</span></div><div class="pic-line"><span>Phone no</span><span>:</span><span>${escapeHtml(input.fieldPicPhone || "-")}</span></div></td>
        <td colspan="5">Location:<br />${escapeHtml(input.location || "-")}</td>
      </tr>
      <tr class="format"><td colspan="7"><div class="checks"><span>Class Type:</span>${["ONLINE", "OFFLINE", "INHOUSE", "HYBRID"].map((name) => `<span class="check-item">${check(input.classFormat === name)} ${name === "INHOUSE" ? "In-house" : name[0] + name.slice(1).toLowerCase()}</span>`).join("")}</div></td></tr>
      <tr class="type-options">
        ${classes.map((name, index) => `<td colspan="${index === 1 ? 1 : 2}"><span class="check-item">${check(service === name)} ${name === "CEO" ? name : name[0] + name.slice(1).toLowerCase()}</span></td>`).join("")}
        <td colspan="2">Language: ${escapeHtml(input.language || "-")}</td>
      </tr>
      <tr class="room-options"><td colspan="7"><div class="room-grid">
        <span class="check-item">${check(requirements.roomRental)} Room Rental :</span>
        <div class="room-group">
          <span class="check-item">${check(requirements.roomRental && requirements.roomPc === "WITH")} With PC</span>
          <span class="check-item">${check(requirements.roomRental && requirements.roomPc === "WITHOUT")} Without PC</span>
        </div>
      </div></td></tr>
      <tr class="assessment-options">
        <td><span class="check-item">${check(requirements.prePostTest)} Pre-Test</span></td>
        <td colspan="3"><span class="check-item">${check(requirements.prePostTest)} Post-Test</span></td>
        <td colspan="3"><span class="check-item">${check(requirements.trainingReport)} Training Report</span></td>
      </tr>
    </tbody>
  </table>
  <div class="notes"><p class="notes-title">Special Instructions/Other Notes:</p>${specialInstructions ? `<ul>${specialInstructions}</ul>` : ""}</div>
</body>
</html>`;
}

export async function generateRequestFormPdf(input: RequestFormPdfInput): Promise<Buffer> {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
  });
  try {
    const page = await browser.newPage({ javaScriptEnabled: false });
    await page.setContent(buildHtml(input), { waitUntil: "domcontentloaded" });
    return Buffer.from(await page.pdf({
      format: "Letter",
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: false,
      margin: { top: 0, right: 0, bottom: 0, left: 0 },
    }));
  } finally {
    await browser.close();
  }
}
