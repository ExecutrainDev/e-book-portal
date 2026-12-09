"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Badge } from "@mis/ui/badge";
import { LordIcon } from "@mis/ui/lord-icon";

type VerificationData = {
  serialNumber: string;
  participantName: string;
  companyName: string;
  courseName: string;
  courseDate: string;
  trainingLocation: string;
};

const DUMMY_CERTIFICATE: VerificationData = {
  serialNumber: "30-0526-A-000550",
  participantName: "Thomas Gustin Alifan",
  companyName: "Allianz Indonesia",
  courseName: "Microsoft Excel 365 Customized for Allianz Indonesia",
  courseDate: "May-20-2026",
  trainingLocation: "Jakarta",
};

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://api.localhost:4000").replace(/\/+$/, "");

function PreviewCertificateVerificationContent() {
  const searchParams = useSearchParams();
  const serialParam = searchParams.get("serial")?.trim() || "";
  const idParam = searchParams.get("id")?.trim() || "";
  const nameParam = searchParams.get("name")?.trim() || "";
  const companyParam = searchParams.get("company")?.trim() || "";
  const courseParam = searchParams.get("course")?.trim() || "";
  const dateParam = searchParams.get("date")?.trim() || "";
  const locationParam = searchParams.get("location")?.trim() || "";
  const isPreIssuancePreview = Boolean(serialParam && (nameParam || courseParam));
  const lookupSerial = isPreIssuancePreview ? "" : serialParam || (idParam && idParam !== "dummy-preview" ? idParam : "");

  const preIssuanceData: VerificationData | null = isPreIssuancePreview
    ? {
        serialNumber: serialParam,
        participantName: nameParam || "Participant",
        companyName: companyParam || "Public Participant",
        courseName: courseParam || "Training Course",
        courseDate: dateParam || "-",
        trainingLocation: locationParam || "-",
      }
    : null;

  const [data, setData] = useState<VerificationData | null>(
    preIssuanceData ?? (lookupSerial ? null : DUMMY_CERTIFICATE),
  );
  const [loading, setLoading] = useState(Boolean(lookupSerial));
  const [error, setError] = useState("");

  useEffect(() => {
    if (isPreIssuancePreview) {
      setData({
        serialNumber: serialParam,
        participantName: nameParam || "Participant",
        companyName: companyParam || "Public Participant",
        courseName: courseParam || "Training Course",
        courseDate: dateParam || "-",
        trainingLocation: locationParam || "-",
      });
      setLoading(false);
      setError("");
      return;
    }
    if (!lookupSerial) {
      setData(DUMMY_CERTIFICATE);
      setLoading(false);
      setError("");
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError("");
    fetch(`${API_BASE_URL}/api/v1/certificates/verify?serial=${encodeURIComponent(lookupSerial)}`)
      .then(async (res) => {
        if (!res.ok) {
          const payload = await res.json().catch(() => null);
          throw new Error(payload?.message || "Certificate not found.");
        }
        return res.json() as Promise<VerificationData>;
      })
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((err) => {
        if (!cancelled) {
          setData(null);
          setError(err instanceof Error ? err.message : "Unable to verify certificate.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [companyParam, courseParam, dateParam, isPreIssuancePreview, locationParam, lookupSerial, nameParam, serialParam]);

  const rows = data
    ? [
        { icon: "certificate", title: "Certificate Code", value: data.serialNumber },
        { icon: "avatar-circle", title: "Full Name", value: data.participantName },
        { icon: "building", title: "Company Name", value: data.companyName },
        { icon: "book", title: "Course Name", value: data.courseName },
        { icon: "calendar-dots", title: "Course Date", value: data.courseDate },
        { icon: "pin", title: "Training Location", value: data.trainingLocation },
      ]
    : [];

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#f7f7f8] px-4 py-8 font-sans md:px-6 md:py-12">
      {/* Decorative Double Red Wave Background (translucent outer wave, solid red inner wave) */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-0 overflow-hidden leading-none">
        <svg
          viewBox="0 0 1440 320"
          preserveAspectRatio="none"
          className="h-44 w-full sm:h-64 md:h-72"
        >
          <path
            fill="#de1641"
            fillOpacity="0.25"
            d="M0,192L60,181.3C120,171,240,149,360,154.7C480,160,600,192,720,202.7C840,213,960,203,1080,181.3C1200,160,1320,128,1380,112L1440,96L1440,320L1380,320C1320,320,1200,320,1080,320C960,320,840,320,720,320C600,320,480,320,360,320C240,320,120,320,60,320L0,320Z"
          />
          <path
            fill="#de1641"
            d="M0,256L80,240C160,224,320,192,480,197.3C640,203,800,245,960,250.7C1120,256,1280,224,1360,208L1440,192L1440,320L1360,320C1280,320,1120,320,960,320C800,320,640,320,480,320C320,320,160,320,80,320L0,320Z"
          />
        </svg>
      </div>

      <div className="relative z-10 mx-auto flex w-full max-w-3xl flex-col gap-6">
        {/* Top Brand Bar */}
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-rose-50 bg-white px-6 py-4 shadow-xs">
          <div className="flex items-center gap-4">
            <img
              src="/brand/ExecuTrain_logo.png"
              alt="ExecuTrain"
              className="h-8 w-auto object-contain"
            />
            <div className="h-6 w-px bg-zinc-200" />
            <img
              src="/brand/microsoft.webp"
              alt="Microsoft"
              className="h-7 w-auto object-contain"
            />
          </div>
          {error ? (
            <Badge variant="danger" showDot>
              Certificate Not Found
            </Badge>
          ) : (
            <Badge variant="success" showDot>
              Verified Certificate
            </Badge>
          )}
        </header>

        {/* Main Verification Card */}
        <section className="relative flex flex-col gap-5 rounded-3xl border border-rose-50 bg-white p-6 shadow-xs md:p-8">
          {/* Floating Verified Pin on the Right */}
          {!error && (
            <img
              src="/brand/verified.png"
              alt="Verified"
              className="pointer-events-none absolute -right-4 -top-10 z-20 size-24 select-none object-contain drop-shadow-md sm:-right-12 sm:top-[calc(50%-200px)] sm:size-32 sm:-translate-y-1/2"
            />
          )}

          {/* Header */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <LordIcon
                src="certificate"
                size={24}
                colors="primary:#de1641,secondary:#de1641"
              />
              <h1 className="text-2xl font-medium text-rose-600 md:text-3xl">
                Certificate Verification
              </h1>
            </div>
            <p className="text-sm leading-relaxed text-zinc-950/70">
              {error
                ? "We could not find a valid certificate matching the provided serial number."
                : "The certificate you have checked is valid and has been issued by Executrain of Jakarta, an official Learning Partner of Microsoft Corporation."}
            </p>
          </div>

          <div className="self-stretch h-px bg-zinc-950/10" />

          {/* Details Container (neutral-100, RF Detail Modal Reference UI) */}
          <div className="self-stretch rounded-2xl border border-[#E9E9E9] bg-neutral-100 p-5">
            {loading ? (
              <div className="py-6 text-center text-sm text-zinc-500">
                Verifying certificate...
              </div>
            ) : error ? (
              <div className="py-6 text-center text-sm font-medium text-rose-600" role="alert">
                {error}
              </div>
            ) : (
              <div className="self-stretch flex flex-col justify-start items-start gap-3 text-sm">
                {rows.map((item) => {
                  const isSingleLine = item.title === "Certificate Code" || item.title === "Course Date";
                  const mobileValueSize = item.title === "Course Date" ? "text-[10px]" : "text-[11px]";
                  return (
                    <div
                      key={item.title}
                      className={`self-stretch flex justify-between items-start ${isSingleLine ? "gap-2 sm:gap-4" : "gap-4"}`}
                    >
                      <div className={`${isSingleLine ? "w-auto sm:w-40" : "w-40"} flex shrink-0 items-center gap-2 text-zinc-950/60`}>
                        <LordIcon
                          src={item.icon}
                          size={17}
                          colors="primary:#de1641,secondary:#de1641"
                          className="shrink-0"
                        />
                        <span className={`font-sans ${isSingleLine ? "whitespace-nowrap text-xs sm:text-sm" : ""}`}>{item.title}</span>
                      </div>
                      <div className={`${isSingleLine ? `flex-none whitespace-nowrap ${mobileValueSize} sm:text-sm` : "flex-1 break-words"} text-gray-700 font-medium font-sans text-right`}>
                        {item.value}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

export default function PreviewCertificateVerificationPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#f7f7f8] p-6 text-sm text-zinc-500">
          Loading certificate verification...
        </main>
      }
    >
      <PreviewCertificateVerificationContent />
    </Suspense>
  );
}
