"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@mis/ui/button";
import { Dropdown } from "@mis/ui/dropdown";
import { DatePicker } from "@mis/ui/date-picker";
import { IconButton } from "@mis/ui/icon-button";
import { LordIcon } from "@mis/ui/lord-icon";

export type BatchIssuancePayload = {
  trainingCode: string;
  courseName: string;
  accounts: string;
  template: string;
  generatedDate: string;
};

const TRAINING_OPTIONS = [
  {
    value: "TRN-26109-02",
    label: "TRN-26109-02 — Advanced PowerPoint Techniques",
    course: "Advanced PowerPoint Techniques",
    accounts: "PT ABCD, PT IdeateInti",
  },
  {
    value: "TRN-26110-03",
    label: "TRN-26110-03 — Python for Data Science",
    course: "Python for Data Science",
    accounts: "PT Hexindo A",
  },
  {
    value: "TRN-26111-04",
    label: "TRN-26111-04 — Effective Communication Skills",
    course: "Effective Communication Skills",
    accounts: "PT Hexindo B",
  },
  {
    value: "TRN-26112-05",
    label: "TRN-26112-05 — Project Management Fundamentals",
    course: "Project Management Fundamentals",
    accounts: "PT Hexindo A",
  },
  {
    value: "TRN-26113-06",
    label: "TRN-26113-06 — Creative Graphic Design",
    course: "Creative Graphic Design",
    accounts: "PT Hexindo C",
  },
];

export function BatchIssuanceDialog({
  busy = false,
  onClose,
  onSubmit,
}: {
  busy?: boolean;
  onClose: () => void;
  onSubmit: (payload: BatchIssuancePayload) => void;
}) {
  const [selectedTraining, setSelectedTraining] = useState("TRN-26109-02");
  const [selectedTemplate, setSelectedTemplate] = useState("Executrain Standard 2026");
  const [generatedDate, setGeneratedDate] = useState("2026-08-05");

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [busy, onClose]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const training = TRAINING_OPTIONS.find((t) => t.value === selectedTraining) ?? TRAINING_OPTIONS[0];
    const formattedDate = new Date(generatedDate).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

    onSubmit({
      trainingCode: training.value,
      courseName: training.course,
      accounts: training.accounts,
      template: selectedTemplate,
      generatedDate: formattedDate,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-3xl border border-rose-50 bg-white p-6 shadow-xl"
      >
        <header className="mb-6 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-medium text-gray-600">
              Generate Batch Per Training
            </h2>
            <p className="mt-1 text-sm text-zinc-500">
              Generate certificates for completed training participants
            </p>
          </div>
          <IconButton label="Close" icon="cross" size="sm" onClick={onClose} disabled={busy} />
        </header>

        <div className="mb-4">
          <Dropdown
            label="Select Completed Training"
            value={selectedTraining}
            onChange={(val) => setSelectedTraining(val)}
            options={TRAINING_OPTIONS.map((t) => ({ label: t.label, value: t.value }))}
          />
        </div>

        <div className="mb-4">
          <Dropdown
            label="Certificate Template"
            value={selectedTemplate}
            onChange={(val) => setSelectedTemplate(val)}
            options={[
              { label: "Executrain Standard 2026", value: "Executrain Standard 2026" },
              { label: "Executrain Modern Certificate 2026", value: "Executrain Modern Certificate 2026" },
              { label: "Executive Partnership Certificate", value: "Executive Partnership Certificate" },
            ]}
          />
        </div>

        <div className="mb-5">
          <DatePicker
            label="Generation Date"
            placeholder="Pick issuance date"
            value={generatedDate}
            onChange={(val) => {
              if (typeof val === "string") setGeneratedDate(val);
            }}
          />
        </div>

        <div className="mb-6 rounded-2xl border border-rose-100 bg-[#FFFAFB] p-4">
          <div className="flex items-center gap-3">
            <LordIcon src="badge-check" size={24} colors="primary:#de1641,secondary:#de1641" />
            <div>
              <div className="text-sm font-medium text-gray-700">Eligible Participants</div>
              <div className="text-xs text-zinc-500">
                12 of 12 participants meet the 100% attendance & evaluation requirement.
              </div>
            </div>
          </div>
        </div>

        <footer className="flex justify-end gap-3">
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            leftIcon="badge-check"
            disabled={busy}
          >
            {busy ? "Generating..." : "Generate Batch"}
          </Button>
        </footer>
      </form>
    </div>
  );
}

