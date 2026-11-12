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
  classFormat: "ONLINE" | "OFFLINE" | "HYBRID";
  serviceType: string;
  language: string;
  roomRental: boolean | null;
  roomPc: string | null;
  roomServices: string[];
  trainingHours: string;
  amountObserver: number | null;
  preTest: boolean;
  postTest: boolean;
  trainingReport: boolean;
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

const check = (selected: boolean) => `<span class="check ${selected ? "checked" : ""}"></span>`;

function buildHtml(input: RequestFormPdfInput) {
  const service = input.serviceType.toUpperCase();
  const roomServices = new Set(input.roomServices.map((item) => item.toUpperCase()));
  const classes = ["STANDARD", "CUSTOMIZED", "CEO"];
  const services = [
    ["With PC", input.roomPc === "WITH"],
    ["With Internet Connection", roomServices.has("INTERNET")],
    ["Snacks", roomServices.has("SNACKS")],
    ["Without PC", input.roomPc === "WITHOUT"],
    ["With LAN", roomServices.has("LAN")],
    ["Lunch", roomServices.has("LUNCH")],
  ];
  const specialInstructions = [
    input.trainingHours.trim() ? `Training Hours: ${input.trainingHours.trim()}` : "",
    input.amountObserver !== null && input.amountObserver > 0 ? `Amount Observer: ${input.amountObserver}` : "",
    input.notes.trim(),
  ].filter(Boolean).join("\n");
  const dateList = input.sessionDates.length ? input.sessionDates.join(", ") : "-";

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <style>
    @page { size: A4; margin: 13mm 12mm; }
    * { box-sizing: border-box; }
    body { margin: 0; color: #171717; font-family: Arial, Helvetica, sans-serif; font-size: 9pt; line-height: 1.35; }
    .notice { margin: 0 0 12px; padding: 8px 10px; border: 1px solid #777; background: #f4f4f4; font-size: 8pt; font-weight: 600; }
    .meta { display: flex; justify-content: space-between; gap: 16px; margin-bottom: 10px; }
    .meta div { flex: 1; }
    .label { color: #444; font-weight: 700; }
    .rf-number { text-align: right; font-weight: 700; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; }
    th, td { border: 1px solid #555; padding: 7px 8px; vertical-align: top; overflow-wrap: anywhere; }
    th { text-align: left; background: #ececec; font-size: 8pt; }
    .main th:nth-child(1) { width: 26%; }
    .main th:nth-child(2) { width: 27%; }
    .main th:nth-child(3) { width: 19%; }
    .main th:nth-child(4) { width: 28%; }
    .main td { min-height: 40px; }
    .section-title { margin: 12px 0 0; padding: 6px 8px; background: #e9e9e9; border: 1px solid #555; border-bottom: 0; font-weight: 700; }
    .info-grid { display: grid; grid-template-columns: 1fr 1fr; border: 1px solid #555; }
    .info-cell { min-height: 31px; padding: 7px 8px; border-right: 1px solid #aaa; border-bottom: 1px solid #aaa; }
    .info-cell:nth-child(2n) { border-right: 0; }
    .info-cell.full { grid-column: 1 / -1; border-right: 0; }
    .checks { display: flex; flex-wrap: wrap; gap: 7px 16px; align-items: center; }
    .check-item { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; }
    .check { display: inline-flex; width: 11px; height: 11px; border: 1px solid #333; align-items: center; justify-content: center; font-size: 9px; line-height: 1; }
    .check.checked::after { content: "\\2713"; }
    .notes { min-height: 80px; border: 1px solid #555; padding: 8px; white-space: pre-wrap; overflow-wrap: anywhere; }
    .subtle { color: #444; }
  </style>
</head>
<body>
  <p class="notice">Judul training, nama perusahaan, dan alamat mohon diisi sesuai data yang akan dicantumkan pada report, sertifikat, dan dokumen lainnya.</p>
  <div class="meta">
    <div><span class="label">Date Submitted:</span> ${escapeHtml(displayDate(input.submittedAt))}<br /><span class="label">Sales Rep.:</span> ${escapeHtml(input.salesRep || "-")}</div>
    <div class="rf-number">${escapeHtml(input.requestFormNumber)}</div>
  </div>
  <table class="main">
    <thead><tr><th>Training Title</th><th>Date(s) Confirmed</th><th>Number of Students/class</th><th>Company Name</th></tr></thead>
    <tbody><tr><td>${escapeHtml(input.trainingTitle || "-")}</td><td>${escapeHtml(dateList)}</td><td>${escapeHtml(input.studentCount)} pax</td><td>${escapeHtml(input.companyName || "-")}</td></tr></tbody>
  </table>
  <div class="section-title">PIC Info</div>
  <div class="info-grid">
    <div class="info-cell"><span class="label">Name:</span> ${escapeHtml(input.fieldPicName || "-")}</div>
    <div class="info-cell"><span class="label">Phone no:</span> ${escapeHtml(input.fieldPicPhone || "-")}</div>
    <div class="info-cell full"><span class="label">Location:</span> ${escapeHtml(input.location || "-")}</div>
  </div>
  <div class="section-title">Training Details</div>
  <div class="info-grid">
    <div class="info-cell full"><span class="label">Class Type:</span>
      <div class="checks"><span class="label">Class Format:</span>${["ONLINE", "OFFLINE", "HYBRID"].map((name) => `<span class="check-item">${check(input.classFormat === name)} ${name[0]}${name.slice(1).toLowerCase()}</span>`).join("")}</div>
      <div class="checks"><span class="label">Class Category:</span>${classes.map((name) => `<span class="check-item">${check(service === name)} ${name[0]}${name.slice(1).toLowerCase()}</span>`).join("")}</div>
    </div>
    <div class="info-cell full"><span class="label">Language:</span> ${escapeHtml(input.language || "-")}</div>
    <div class="info-cell full"><span class="label">Room Rental:</span>
      <span class="checks">${services.map(([name, active]) => `<span class="check-item">${check(Boolean(active))} ${name}</span>`).join("")}</span>
    </div>
    <div class="info-cell full"><span class="label">Assessments / Reports:</span>
      <span class="checks">
        <span class="check-item">${check(input.preTest)} Pre-Test</span>
        <span class="check-item">${check(input.postTest)} Post-Test</span>
        <span class="check-item">${check(input.trainingReport)} Training Report</span>
      </span>
    </div>
  </div>
  <div class="section-title">Special Instructions / Other Notes</div>
  <div class="notes">${escapeHtml(specialInstructions)}</div>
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
      format: "A4",
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: false,
      margin: { top: 0, right: 0, bottom: 0, left: 0 },
    }));
  } finally {
    await browser.close();
  }
}
