"use client";

import { useEffect, useState } from "react";
import { useApi } from "@/hooks/use-api";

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
  trainingLocation,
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
  trainingLocation?: string;
  issuedDateLabel?: string;
}) {
  const api = useApi();
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const previewSerial = formatPreviewSerial(serialFormat, classPrefix, productType);
  const isTrainingPreview = Boolean(participantName?.trim() || courseName?.trim());
  const previewInput = JSON.stringify({
    designKey,
    serialNumber: previewSerial,
    participantName: participantName?.trim() || "Thomas Gustin Alifan",
    companyName: companyName?.trim() || "Public Participant",
    courseName: courseName?.trim() || "Microsoft Excel 365 Customized for Allianz Indonesia",
    trainingDateLabel: issuedDateLabel?.trim() || "May 20, 2026",
    trainingLocation: isTrainingPreview ? trainingLocation?.trim() ?? "" : "Jakarta",
    signee: signee.trim() || "Maja Dewijani",
    signeeRole: signeeRole?.trim() || "Director",
    signatureImage: signatureImage || null,
  });

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setPdfUrl(null);
    setLoading(true);
    setError("");

    api<{ contentBase64: string }>("/api/v1/internal/certificates/preview", {
      method: "POST",
      body: previewInput,
    }).then((document) => {
      if (!active) return;
      const bytes = Uint8Array.from(atob(document.contentBase64), character => character.charCodeAt(0));
      objectUrl = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
      setPdfUrl(objectUrl);
    }).catch((cause) => {
      if (active) setError(cause instanceof Error ? cause.message : "Unable to render certificate preview");
    }).finally(() => {
      if (active) setLoading(false);
    });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [api, previewInput]);

  return (
    <div className="mx-auto w-full max-w-[600px] overflow-hidden rounded-2xl border border-neutral-200 bg-neutral-100 p-3 shadow-inner">
      <div className="relative aspect-[297/210] w-full overflow-hidden bg-white shadow-md">
        {pdfUrl && <iframe title="Certificate PDF preview" src={`${pdfUrl}#toolbar=0&navpanes=0&scrollbar=0`} className="absolute inset-0 h-full w-full border-0" />}
        {loading && <div role="status" className="absolute inset-0 grid place-items-center bg-white text-sm text-zinc-500">Preparing certificate preview...</div>}
        {error && <div role="alert" className="absolute inset-0 grid place-items-center bg-white p-4 text-center text-sm text-rose-600">{error}</div>}
      </div>
    </div>
  );
}
