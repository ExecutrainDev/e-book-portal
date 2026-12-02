"use client";

import { useMemo } from "react";
import QRCode from "qrcode";

export function formatPreviewSerial(classPrefix = "50", productType = "A") {
  const now = new Date();
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const mmyy = `${month}${year.slice(-2)}`;
  return `${classPrefix}-${mmyy}-${productType.trim() || "A"}-000001`;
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
  templateName,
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
  templateName: string;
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
  const previewSerial = formatPreviewSerial(classPrefix, productType);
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
