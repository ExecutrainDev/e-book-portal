"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { IconButton } from "@mis/ui/icon-button";
import { LordIcon } from "@mis/ui/lord-icon";
import { useToast } from "@mis/ui/toast";

export type IssuedCertificateRecord = {
  id: string;
  trainingCode: string;
  courseName: string;
  generatedDate: string;
  accounts: string;
};

type ParticipantCert = {
  name: string;
  account: string;
  serialNumber: string;
};

const SAMPLE_PARTICIPANTS: Record<string, ParticipantCert[]> = {
  "TRN-26109-02": [
    { name: "Rizky Ananda", account: "PT ABCD", serialNumber: "ETJ-2026-08-0517" },
    { name: "Dewi Lestari", account: "PT ABCD", serialNumber: "ETJ-2026-08-0518" },
    { name: "Bambang Pratama", account: "PT IdeateInti", serialNumber: "ETJ-2026-08-0519" },
    { name: "Siti Rahma", account: "PT IdeateInti", serialNumber: "ETJ-2026-08-0520" },
  ],
  "TRN-26110-03": [
    { name: "Ahmad Fauzi", account: "PT Hexindo A", serialNumber: "ETJ-2026-08-0521" },
    { name: "Nadia Utami", account: "PT Hexindo A", serialNumber: "ETJ-2026-08-0522" },
    { name: "Kevin Sanjaya", account: "PT Hexindo A", serialNumber: "ETJ-2026-08-0523" },
  ],
};

const DEFAULT_PARTICIPANTS: ParticipantCert[] = [
  { name: "Rizky Ananda", account: "Target Account", serialNumber: "ETJ-2026-08-0517" },
  { name: "Dewi Lestari", account: "Target Account", serialNumber: "ETJ-2026-08-0518" },
  { name: "Bambang Pratama", account: "Target Account", serialNumber: "ETJ-2026-08-0519" },
];

export function IssuanceDetailsDialog({
  issuance,
  onClose,
}: {
  issuance: IssuedCertificateRecord;
  onClose: () => void;
}) {
  const { showToast } = useToast();
  const [isClosing, setIsClosing] = useState(false);

  const handleClose = useCallback(() => {
    setIsClosing(true);
    setTimeout(() => onClose(), 200);
  }, [onClose]);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [handleClose]);

  const participants = SAMPLE_PARTICIPANTS[issuance.trainingCode] ?? DEFAULT_PARTICIPANTS;

  return (
    <div
      className={`fixed inset-0 z-40 flex justify-end bg-zinc-950/30 backdrop-blur-[1px] ${
        isClosing ? "animate-fade-out" : "animate-fade-in"
      }`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <aside
        aria-label="Issued Certificate details"
        className={`relative z-10 flex h-full w-full max-w-[520px] flex-col justify-between overflow-hidden border-l border-gray-200 bg-white p-6 shadow-xl ${
          isClosing ? "animate-slide-out-right" : "animate-slide-in-right"
        }`}
      >
        <div className="flex min-h-0 flex-col gap-6 overflow-y-auto pr-1">
          {/* Header */}
          <header className="flex shrink-0 items-start gap-3">
            <IconButton label="Close" size="sm" icon="cross" onClick={handleClose} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-xl font-medium text-rose-600">{issuance.trainingCode}</span>
                <Badge variant="success" showDot>
                  Issued
                </Badge>
              </div>
              <p className="mt-1 text-sm text-zinc-600">{issuance.courseName}</p>
            </div>
          </header>

          {/* Details Overview */}
          <div className="grid gap-3 rounded-2xl bg-neutral-50 p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs font-normal uppercase tracking-wider text-zinc-500">
                Generated Date
              </dt>
              <dd className="mt-1 font-medium text-zinc-800">{issuance.generatedDate}</dd>
            </div>
            <div>
              <dt className="text-xs font-normal uppercase tracking-wider text-zinc-500">
                Certificates Issued
              </dt>
              <dd className="mt-1 font-medium text-zinc-800">{participants.length} Participant(s)</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs font-normal uppercase tracking-wider text-zinc-500">
                Company / Accounts
              </dt>
              <dd className="mt-1 font-medium text-zinc-800">{issuance.accounts}</dd>
            </div>
          </div>

          {/* Certificate Miniature Preview */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium uppercase tracking-wider text-zinc-500">
              Certificate Format Preview
            </span>
            <div className="w-full rounded-2xl border border-rose-600 bg-gradient-to-bl from-neutral-50 to-pink-100 p-5 shadow-sm">
              <div className="flex flex-col items-center justify-between gap-3 text-center">
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-semibold uppercase tracking-wider text-gray-600">
                    CERTIFICATE OF ATTENDANCE
                  </span>
                  <span className="text-[11px] text-zinc-500">Diberikan kepada</span>
                  <span className="text-sm font-semibold text-rose-600">
                    {participants[0]?.name ?? "Participant Name"}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-[11px] text-zinc-500">Atas keikutsertaan dalam</span>
                  <span className="text-xs font-medium text-gray-700">{issuance.courseName}</span>
                  <span className="text-[11px] text-zinc-500">{issuance.generatedDate}</span>
                </div>
                <div className="flex items-center gap-2 rounded-full border border-rose-200 bg-white/70 px-3 py-1">
                  <LordIcon
                    src="badge-check"
                    size={16}
                    colors="primary:#de1641,secondary:#de1641"
                  />
                  <span className="font-mono text-xs font-medium text-gray-700">
                    {participants[0]?.serialNumber ?? "ETJ-2026-08-0517"}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Participants Table */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-zinc-500">
                Participants & Serial Numbers
              </span>
              <span className="text-xs text-zinc-500">{participants.length} students</span>
            </div>

            <div className="overflow-hidden rounded-xl border border-rose-50">
              <div className="divide-y divide-rose-50">
                {participants.map((participant) => (
                  <div
                    key={participant.serialNumber}
                    className="flex items-center justify-between gap-3 bg-white p-3.5 transition-colors hover:bg-neutral-50"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-gray-700">
                        {participant.name}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-zinc-500">
                        <span>{participant.account}</span>
                        <span>·</span>
                        <span className="font-mono text-rose-600">{participant.serialNumber}</span>
                      </div>
                    </div>
                    <IconButton
                      size="sm"
                      icon="download"
                      label={`Download certificate for ${participant.name}`}
                      onClick={() =>
                        showToast(`Downloading certificate for ${participant.name}...`)
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <footer className="mt-6 flex shrink-0 items-center justify-end gap-3 border-t border-gray-100 pt-4">
          <Button variant="ghost" onClick={handleClose}>
            Close
          </Button>
          <Button
            variant="primary"
            leftIcon="download"
            onClick={() => showToast(`Downloading all certificates for ${issuance.trainingCode} (ZIP)...`)}
          >
            Download All (ZIP)
          </Button>
        </footer>
      </aside>
    </div>
  );
}

