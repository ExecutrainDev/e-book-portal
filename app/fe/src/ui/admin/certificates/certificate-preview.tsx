"use client";

import { useMemo } from "react";
import QRCode from "qrcode";

export function formatPreviewSerial(serialFormat: string, classPrefix = "50", productType = "A") {
  const now = new Date();
  const dateParts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit" }).formatToParts(now).map(part => [part.type, part.value]));
  const year = dateParts.year;
  const month = dateParts.month;
  const mmyy = `${month}${year.slice(-2)}`;
  return (serialFormat.trim() || "{CLASS}-{MMYY}-{PRODUCT}-{seq6}")
    .replaceAll("{CLASS}", classPrefix)
    .replaceAll("{MMYY}", mmyy)
    .replaceAll("{PRODUCT}", productType.trim() || "A")
    .replaceAll("{YYYY}", year)
    .replaceAll("{MM}", month)
    .replace(/\{seq([1-9])\}/g, (_, width) => "1".padStart(Number(width), "0"));
}

export function formatTrainingDateRange(values: string[]) {
  const dates = [...new Set(values)].flatMap(value => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return [];
    const [, year, month, day] = match;
    return [{ value, year: Number(year), month: Number(month), day: Number(day), time: Date.UTC(Number(year), Number(month) - 1, Number(day)) }];
  }).sort((a, b) => a.time - b.time);
  if (!dates.length) return "Training dates unavailable";
  const ranges: Array<{ start: typeof dates[number]; end: typeof dates[number] }> = [];
  for (const date of dates) {
    const last = ranges[ranges.length - 1];
    if (last && date.time - last.end.time === 86_400_000) last.end = date;
    else ranges.push({ start: date, end: date });
  }
  const years = new Set(dates.map(date => date.year));
  const monthName = (date: typeof dates[number]) => new Date(date.time).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
  const formatted = ranges.map(({ start, end }, index) => {
    if (years.size > 1) {
      const startLabel = `${monthName(start)} ${start.day}, ${start.year}`;
      const endLabel = `${monthName(end)} ${end.day}, ${end.year}`;
      return start.value === end.value ? startLabel : `${startLabel} - ${endLabel}`;
    }
    const sameMonth = start.month === end.month && start.year === end.year;
    const previous = ranges[index - 1]?.end;
    const showMonth = !previous || previous.month !== start.month || previous.year !== start.year;
    const startLabel = `${showMonth ? `${monthName(start)} ` : ""}${start.day}`;
    const endLabel = sameMonth ? String(end.day) : `${monthName(end)} ${end.day}`;
    return start.value === end.value ? startLabel : `${startLabel} - ${endLabel}`;
  });
  return years.size === 1 ? `${formatted.join(", ")}, ${dates[0].year}` : formatted.join(", ");
}

function PreviewQrSvg({ url = "https://executrain.co.id" }: { url?: string }) {
  const { size, cells } = useMemo(() => {
    const qr = QRCode.create(url, { errorCorrectionLevel: "M" });
    const n = qr.modules.size;
    const grid: boolean[][] = [];
    for (let r = 0; r < n; r++) {
      const row: boolean[] = [];
      for (let c = 0; c < n; c++) {
        row.push(Boolean(qr.modules.get(r, c)));
      }
      grid.push(row);
    }
    return { size: n, cells: grid };
  }, [url]);

  return (
    <svg viewBox={`-2 -2 ${size + 4} ${size + 4}`} className="h-full w-full bg-white" shapeRendering="crispEdges">
      {cells.map((row, r) =>
        row.map((on, c) => (on ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#111111" /> : null))
      )}
    </svg>
  );
}

function GoldSealSvg() {
  const points = useMemo(() => {
    const spikes = 36;
    const outerR = 48;
    const innerR = 41;
    const pts: string[] = [];
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / spikes;
      pts.push(`${(50 + r * Math.cos(angle)).toFixed(2)},${(50 + r * Math.sin(angle)).toFixed(2)}`);
    }
    return pts.join(" ");
  }, []);

  return (
    <svg viewBox="0 0 100 100" className="h-full w-full drop-shadow-sm">
      <defs>
        <radialGradient id="sealGold" cx="35%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#d4b468" />
          <stop offset="55%" stopColor="#8a6d28" />
          <stop offset="100%" stopColor="#4f3d12" />
        </radialGradient>
        <path id="sealTopArc" d="M 20,50 A 30,30 0 1,1 80,50" />
        <path id="sealBottomArc" d="M 21,54 A 29,29 0 0,0 79,54" />
      </defs>
      <polygon points={points} fill="url(#sealGold)" stroke="#3e2f0c" strokeWidth="0.8" />
      <circle cx="50" cy="50" r="36" fill="none" stroke="#e8d294" strokeWidth="1.2" />
      <circle cx="50" cy="50" r="24" fill="none" stroke="#e8d294" strokeWidth="1" />
      <circle cx="50" cy="50" r="15" fill="none" stroke="#e8d294" strokeWidth="1" />
      <line x1="36" y1="46" x2="64" y2="46" stroke="#e8d294" strokeWidth="1" />
      <line x1="36" y1="54" x2="64" y2="54" stroke="#e8d294" strokeWidth="1" />
      <line x1="46" y1="36" x2="46" y2="64" stroke="#e8d294" strokeWidth="1" />
      <line x1="54" y1="36" x2="54" y2="64" stroke="#e8d294" strokeWidth="1" />
      <text fill="#f4e6be" fontSize="8.5" fontFamily="sans-serif" letterSpacing="0.8">
        <textPath href="#sealTopArc" startOffset="50%" textAnchor="middle">
          ExecuTrain
        </textPath>
      </text>
      <text fill="#f4e6be" fontSize="7.5" fontFamily="sans-serif" letterSpacing="1.6">
        <textPath href="#sealBottomArc" startOffset="50%" textAnchor="middle">
          ★ JAKARTA ★
        </textPath>
      </text>
    </svg>
  );
}

export type PreviewVerificationInput =
  | string
  | {
      serial?: string;
      name?: string;
      company?: string;
      course?: string;
      date?: string;
      location?: string;
    };

export function buildPreviewVerificationPath(input?: PreviewVerificationInput) {
  if (!input) return "/preview-certificate-verification?id=dummy-preview";
  if (typeof input === "string") {
    const serial = input.trim();
    return serial
      ? `/preview-certificate-verification?serial=${encodeURIComponent(serial)}`
      : "/preview-certificate-verification?id=dummy-preview";
  }
  const params = new URLSearchParams();
  if (input.serial?.trim()) params.set("serial", input.serial.trim());
  if (input.name?.trim()) params.set("name", input.name.trim());
  if (input.company?.trim()) params.set("company", input.company.trim());
  if (input.course?.trim()) params.set("course", input.course.trim());
  if (input.date?.trim()) params.set("date", input.date.trim());
  if (input.location?.trim()) params.set("location", input.location.trim());
  const query = params.toString();
  return query ? `/preview-certificate-verification?${query}` : "/preview-certificate-verification?id=dummy-preview";
}

export function CertificatePreview({
  designKey,
  serialFormat,
  classPrefix,
  productType,
  signee,
  signeeRole,
  signatureImage,
  participantName,
  companyName,
  courseName,
  issuedDateLabel,
}: {
  designKey: "EXECUTRAIN" | "MICROSOFT";
  serialFormat: string;
  classPrefix?: "50" | "30";
  productType?: string;
  signee: string;
  signeeRole?: string;
  signatureImage?: string | null;
  participantName?: string;
  companyName?: string;
  courseName?: string;
  issuedDateLabel?: string;
}) {
  const previewSerial = formatPreviewSerial(serialFormat, classPrefix, productType);
  const displaySignee = signee.trim() || "Maja Dewijani";
  const displayRole = signeeRole?.trim() || "Director";
  const displayParticipant = participantName?.trim() || "Thomas Gustin Alifan";
  const displayCourse = courseName?.trim() || "Microsoft Excel 365 Customized for Allianz Indonesia";
  const displayDate = issuedDateLabel?.trim() || "Jakarta, May 20, 2026";
  const isTrainingPreview = Boolean(participantName?.trim() || courseName?.trim());
  const verificationPath = buildPreviewVerificationPath(
    isTrainingPreview
      ? {
          serial: previewSerial,
          name: displayParticipant,
          company: companyName?.trim() || "Public Participant",
          course: displayCourse,
          date: displayDate.replace(/^Jakarta,\s*/i, ""),
          location: "Jakarta",
        }
      : undefined,
  );
  const qrTargetUrl =
    typeof window !== "undefined" ? `${window.location.origin}${verificationPath}` : verificationPath;

  if (designKey === "MICROSOFT") {
    return <div className="mx-auto w-full max-w-[600px] overflow-hidden rounded-2xl border border-neutral-200 bg-neutral-100 p-3 shadow-inner">
      <div className="relative mx-auto aspect-[297/210] w-full select-none overflow-hidden bg-white text-[#172b3b] shadow-md" style={{ fontFamily: "Arial, Helvetica, sans-serif" }}>
        <div className="absolute inset-x-0 top-0 h-[25.8%] overflow-hidden bg-gradient-to-r from-[#85c9c3] via-[#00a98f] to-[#009879]">
          <svg className="absolute inset-0 h-full w-full opacity-40" viewBox="0 0 1000 240" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 180 130 40l90 90 90-115 110 130 90-70 90 90 95-125 95 85 95-95 115 130v80H0Z" fill="#c8f1eb" />
            <path d="m300 0 80 80-65 65-80-80Zm180 0 62 62-53 53-62-62Zm270 10 86 86-70 70-86-86Zm180-10 70 70-58 58-70-70Z" fill="#13b8a0" />
            <path d="M0 210h1000" stroke="#d6ed43" strokeWidth="5" />
          </svg>
          <p className="absolute right-[7%] top-[8%] text-[clamp(6px,0.8vw,10px)] font-semibold tracking-[0.12em] text-white">MICROSOFT CERTIFICATE OF</p>
          <p className="absolute left-[18%] right-[5%] top-[11.5%] text-right text-[clamp(27px,5vw,60px)] font-light leading-none tracking-[-0.05em] text-white">Achievement</p>
        </div>
        <div className="absolute inset-x-0 top-[25.4%] h-[1.4%] bg-[#7fc34e]" />

        <p className="absolute inset-x-[15%] top-[31.5%] text-center text-[clamp(7px,0.95vw,12px)]">This certificate accredits that</p>
        <p className="absolute inset-x-[13%] top-[37%] truncate text-center text-[clamp(16px,2.75vw,33px)] font-light text-[#263948]">{displayParticipant}</p>
        <div className="absolute left-[39%] top-[49%] w-[37%] text-[clamp(6px,0.83vw,10px)] leading-snug">
          <p>has successfully completed the following</p><p className="font-semibold">Microsoft Official Course:</p>
          <p className="mt-[2%] text-[clamp(7px,1vw,12px)] font-medium">{displayCourse}</p>
        </div>
        <div className="absolute left-[6.5%] top-[52%] flex items-center gap-[1%]">
          <span className="grid grid-cols-2 gap-[2px]" aria-hidden="true">
            <i className="h-[clamp(5px,0.8vw,9px)] w-[clamp(5px,0.8vw,9px)] bg-[#f25022]" /><i className="h-[clamp(5px,0.8vw,9px)] w-[clamp(5px,0.8vw,9px)] bg-[#7fba00]" />
            <i className="h-[clamp(5px,0.8vw,9px)] w-[clamp(5px,0.8vw,9px)] bg-[#00a4ef]" /><i className="h-[clamp(5px,0.8vw,9px)] w-[clamp(5px,0.8vw,9px)] bg-[#ffb900]" />
          </span>
          <span className="text-[clamp(8px,1.2vw,15px)] font-semibold tracking-tight">Microsoft Partner</span>
        </div>
        <div className="absolute right-[7%] top-[43%] grid aspect-square w-[15%] place-items-center rounded-full border-[3px] border-[#24539a] bg-[radial-gradient(circle,#fff_0_46%,#d9e8fa_47%_53%,#fff_54%)] text-center text-[#24539a] shadow-sm">
          <div className="grid h-[82%] w-[82%] place-items-center rounded-full border border-[#24539a] px-[7%]">
            <span className="text-[clamp(4px,0.58vw,7px)] font-bold leading-tight tracking-[0.08em]">MICROSOFT<br/><strong className="text-[clamp(8px,1.2vw,15px)]">★</strong><br/>CERTIFICATE OF<br/>ACHIEVEMENT</span>
          </div>
        </div>

        <div className="absolute inset-x-0 bottom-0 h-[10.5%] overflow-hidden bg-gradient-to-r from-[#75c9c0] via-[#10ae9d] to-[#00a988]">
          <svg className="absolute inset-0 h-full w-full opacity-40" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 0h240L90 100H0Zm1000 0H760l140 100h100Z" fill="#bdece6" />
            <path d="M0 30h100v6H0m24-20h90v6H24m-5 43h90v6H19m880-54h90v6h-90m-20 26h90v6h-90m5 26h90v6h-90" stroke="#d4f2ed" strokeWidth="4" />
          </svg>
        </div>
        <p className="absolute bottom-[12.6%] left-[4%] z-10 text-[clamp(4px,0.55vw,7px)] text-[#183e4a]">{displayDate}</p>
        <div className="absolute bottom-[14.5%] right-[7%] z-10 flex items-end gap-[2%] text-[#183e4a]">
          <div className="flex min-w-[150px] flex-col items-center">
            {signatureImage ? <img src={signatureImage} alt="" className="h-[clamp(10px,1.7vw,20px)] max-w-[80%] object-contain" /> : <div className="h-[clamp(10px,1.7vw,20px)]" />}
            <span className="w-full border-t border-[#23444a] pt-[1px] text-center text-[clamp(5px,0.65vw,8px)]">{displaySignee}</span>
            <span className="text-[clamp(4px,0.55vw,7px)]">{displayRole}</span>
          </div>
          <span className="whitespace-nowrap text-[clamp(4px,0.58vw,7px)]">{previewSerial}</span>
        </div>
        <a href={verificationPath} target="_blank" rel="noopener noreferrer" title="Open Certificate Verification Preview" className="absolute bottom-[1.1%] left-[1.2%] z-20 aspect-square w-[5.3%] border border-white bg-white p-[1px]">
          <PreviewQrSvg url={qrTargetUrl} />
        </a>
      </div>
    </div>;
  }

  return (
    <div className="mx-auto w-full max-w-[600px] overflow-hidden rounded-2xl border border-neutral-200 bg-neutral-100 p-3 shadow-inner">
      <div
        className="relative mx-auto aspect-[297/210] w-full select-none overflow-hidden bg-[#FDFBF7] text-[#222222] shadow-md"
        style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
      >
        {/* Outer & Inner Double Maroon Border */}
        <div className="pointer-events-none absolute inset-[3.2%] border-[1.5px] border-[#7D2923]" />
        <div className="pointer-events-none absolute inset-[4.2%] border border-[#7D2923]" />

        {/* Top-Left Scannable & Clickable QR Code -> /preview-certificate-verification */}
        <a
          href={verificationPath}
          target="_blank"
          rel="noopener noreferrer"
          title="Open Certificate Verification Preview"
          className="absolute left-[6.8%] top-[7%] aspect-square w-[10.5%] border border-neutral-200 bg-white transition-opacity hover:opacity-85"
        >
          <PreviewQrSvg url={qrTargetUrl} />
        </a>

        {/* Top-Center Header */}
        <div className="absolute inset-x-[18%] top-[8.5%] text-center">
          <p
            className="text-[clamp(11px,1.45vw,18px)] font-medium tracking-tight text-[#2B2B2B]"
            style={{ fontFamily: "var(--font-dm-sans), sans-serif" }}
          >
            ExecuTrain
          </p>
        </div>

        {/* Center Recipient & Course */}
        <div className="relative z-10 flex h-full flex-col items-center justify-center px-[8%] pb-[6%]">
          <div className="flex flex-col items-center text-center">
            <p className="text-[clamp(7px,0.82vw,10.5px)] italic text-[#333333]">certifies that</p>
            <p className="mt-[2.5%] text-[clamp(13px,1.85vw,22px)] italic text-[#111111]">
              {displayParticipant}
            </p>
            <p className="mt-[2.5%] text-[clamp(7px,0.82vw,10.5px)] italic text-[#333333]">
              has successfully completed the requirements
            </p>
            <p className="mt-[0.8%] text-[clamp(7px,0.82vw,10.5px)] italic text-[#333333]">
              of the training course
            </p>
            <p className="mt-[3%] text-[clamp(8px,0.92vw,11.5px)] font-medium text-[#111111]">
              {displayCourse}
            </p>
            <p className="mt-[2%] text-[clamp(6.5px,0.72vw,9px)] text-[#333333]">
              {displayDate}
            </p>
          </div>
        </div>

        {/* Gold Serrated Seal: Y aligned with student name, right edge aligned with serial number (right-[6.8%]) */}
        <div className="pointer-events-none absolute right-[6.8%] top-[28%] z-20 aspect-square w-[17%]">
          <GoldSealSvg />
        </div>

        {/* Bottom Bar: Aligned symmetrically with QR code (left-[6.8%], right-[6.8%], bottom-[7%]) */}
        <div className="absolute bottom-[7%] left-[6.8%] right-[6.8%] z-10 flex items-end justify-between gap-4">
          <div className="w-[30%] shrink-0">
            <img
              src="/brand/ExecuTrain_logo.png"
              alt="ExecuTrain"
              className="block h-auto w-full object-contain"
            />
          </div>

          <div className="flex items-end justify-end gap-4">
            {/* Signature, Signee, Short Underline & Director */}
            <div className="flex w-[clamp(90px,13vw,160px)] shrink-0 flex-col items-center">
              {signatureImage ? (
                <img
                  src={signatureImage}
                  alt={`${displaySignee} signature`}
                  className="h-[clamp(14px,2.4vw,28px)] w-auto object-contain"
                />
              ) : (
                <svg viewBox="0 0 140 42" className="h-[clamp(14px,2.4vw,28px)] w-auto stroke-[#1e1e1e]" fill="none">
                  <path
                    d="M12 32 C18 12, 22 10, 26 28 C30 14, 34 14, 38 26 C44 18, 48 28, 56 20 C62 15, 65 28, 72 22 C76 8, 78 36, 80 39 C82 26, 95 22, 128 24"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              )}
              <span className="-mt-1 text-[clamp(6.5px,0.8vw,10px)] italic text-[#222222] whitespace-nowrap">
                {displaySignee}
              </span>
              <div className="mt-0.5 h-px w-full bg-[#333333]" />
              <span className="mt-1 text-[clamp(6px,0.68vw,8.5px)] italic text-[#222222]">
                {displayRole}
              </span>
            </div>

            {/* Serial Number (single-line, never stacks, right edge aligned with right-[6.8%]) */}
            <span
              className="shrink-0 whitespace-nowrap text-[clamp(6px,0.68vw,8.5px)] text-[#333333]"
              style={{ fontFamily: "var(--font-dm-sans), sans-serif" }}
            >
              {previewSerial}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
