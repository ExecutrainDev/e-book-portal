"use client";

import { useState } from "react";
import { Button } from "@mis/ui/button";
import { DatePicker } from "@mis/ui/date-picker";
import { IconButton } from "@mis/ui/icon-button";
import { LordIcon } from "@mis/ui/lord-icon";
import { Modal } from "@mis/ui/modal";
import { Textarea } from "@mis/ui/textarea";

type MarkNotAvailableModalProps = {
  open: boolean;
  onClose: () => void;
  onSubmit: (date: string, reason: string) => Promise<void> | void;
  busy?: boolean;
};

export function MarkNotAvailableModal({
  open,
  onClose,
  onSubmit,
  busy = false,
}: MarkNotAvailableModalProps) {
  const [date, setDate] = useState<string>("");
  const [reason, setReason] = useState<string>("");
  const [error, setError] = useState<string>("");

  const handleSubmit = async () => {
    if (!date) {
      setError("Please select a date.");
      return;
    }
    if (!reason.trim()) {
      setError("Please provide a reason.");
      return;
    }
    setError("");
    await onSubmit(date, reason.trim());
    setDate("");
    setReason("");
  };

  const handleClose = () => {
    if (busy) return;
    setError("");
    onClose();
  };

  return (
    <Modal open={open} onClose={handleClose} className="max-w-[420px] w-full p-5">
      <div className="flex flex-col gap-6 font-sans">
        {/* Header */}
        <div className="flex items-start justify-between">
          <h2 className="text-2xl font-medium text-gray-600 font-sans">
            Mark Not Available Date
          </h2>
          <IconButton label="Close" icon="close" size="sm" disabled={busy} onClick={handleClose} />
        </div>

        {/* Date Picker using component */}
        <div className="flex flex-col gap-1">
          <DatePicker
            label={<span>Date <span className="text-red-500">*</span></span>}
            required
            placeholder="Pick a Date"
            value={date}
            onChange={(val) => {
              setDate(typeof val === "string" ? val : val[0] || "");
              setError("");
            }}
          />
        </div>

        {/* Reason Textarea using component */}
        <div className="flex flex-col gap-1">
          <Textarea
            label="Reason *"
            required
            placeholder="Write your reason.."
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setError("");
            }}
            rows={3}
          />
        </div>

        {/* Info Notice Box with stripped 10px dashed border and info-circle LordIcon */}
        <div className="flex flex-col gap-2 rounded-2xl border-2 border-dashed border-blue-500 bg-blue-500/20 px-3 py-2.5 [border-dasharray:10px_5px]">
          <div className="flex items-center gap-1.5 text-sm font-medium text-blue-500 font-sans">
            <LordIcon src="info-circle" size={18} colors="primary:#3b82f6,secondary:#3b82f6" />
            <span>Not Available Date</span>
          </div>
          <p className="text-xs text-slate-900/60 font-sans leading-relaxed">
            By taking this action, the admin will not be able to assign you on the selected date and
            can review the reason for your unavailability.
          </p>
        </div>

        {error && (
          <p role="alert" className="text-xs text-red-600 bg-red-50 p-2.5 rounded-xl border border-red-200">
            {error}
          </p>
        )}

        {/* Stripped 10px dashed separator line */}
        <div className="flex w-full items-center py-1">
          <svg className="h-[1px] w-full overflow-visible" xmlns="http://www.w3.org/2000/svg">
            <line
              x1="0"
              y1="0"
              x2="100%"
              y2="0"
              stroke="rgba(9, 9, 11, 0.2)"
              strokeWidth="1"
              strokeDasharray="10 5"
            />
          </svg>
        </div>

        {/* Submit Button */}
        <div className="flex w-full">
          <Button
            variant="primary"
            fullWidth
            rightIcon="calendar-dots"
            disabled={busy || !date || !reason.trim()}
            onClick={handleSubmit}
            className="font-sans"
          >
            {busy ? "Marking Date..." : "Mark Date"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

