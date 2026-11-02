"use client";

import { useState } from "react";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { IconButton } from "@mis/ui/icon-button";
import { LordIcon } from "@mis/ui/lord-icon";
import type { TrainerValue } from "./trainer-dialog";

type Training = { id: string; name: string; course_name?: string; status: string; assigned_at: string };

const initials = (name: string | null) =>
  (name ?? "T")
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase();

const date = (value: string | null | undefined) =>
  value
    ? new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }).format(
        new Date(value)
      )
    : "—";

const daysUntil = (certificate: TrainerValue["certifications"][number]) => {
  if (typeof certificate.days_until_expiry === "number" && Number.isFinite(certificate.days_until_expiry))
    return certificate.days_until_expiry;
  const rawDate = certificate.expires_at ?? certificate.expiresAt;
  const isoDate = rawDate ? rawDate.match(/\d{4}-\d{2}-\d{2}/)?.[0] : undefined;
  const expiry = isoDate ? new Date(`${isoDate}T00:00:00.000Z`) : null;
  if (!expiry || Number.isNaN(expiry.getTime())) return null;
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  return Math.round((expiry.getTime() - today.getTime()) / 86_400_000);
};

export function TrainerDetailsDialog({
  trainer,
  trainings,
  loading,
  onClose,
  onEdit,
  onDelete,
  onResendActivation,
}: {
  trainer: TrainerValue;
  trainings: Training[];
  loading: boolean;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onResendActivation: () => void;
}) {
  const [isClosing, setIsClosing] = useState(false);

  const handleClose = () => {
    setIsClosing(true);
    setTimeout(() => {
      onClose();
    }, 250);
  };

  const status = trainer.status;

  return (
    <div
      className={`fixed inset-0 z-[90] flex justify-end bg-zinc-950/30 backdrop-blur-[1px] ${
        isClosing ? "animate-fade-out" : "animate-fade-in"
      }`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) handleClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="trainer-details-title"
        className={`relative z-10 flex h-full w-full max-w-[26rem] flex-col justify-between overflow-hidden border-l border-gray-200 bg-white p-6 shadow-xl ${
          isClosing ? "animate-slide-out-right" : "animate-slide-in-right"
        }`}
      >
        <div className="flex min-h-0 flex-col gap-6 overflow-y-auto pr-1">
          <header className="flex shrink-0 items-start gap-3">
            <IconButton label="Close Trainer details" icon="close" size="sm" onClick={handleClose} />
            <h2 id="trainer-details-title" className="pt-0.5 text-2xl font-medium text-gray-600">
              Trainer Details
            </h2>
          </header>

          <div className="flex flex-col gap-6">
            <section className="flex flex-col gap-3">
              <h3 className="text-base font-normal text-zinc-950/60">Trainer Information</h3>
              <div className="flex flex-col gap-4 rounded-xl border border-rose-50 bg-[#FFFAFB] p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]">
                <div className="flex items-center gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-base font-medium text-white shadow-sm">
                    {initials(trainer.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-medium text-gray-600">
                      {trainer.name || "Legacy trainer profile"}
                    </p>
                    <p className="truncate text-sm font-medium text-zinc-950/60">{trainer.specialization}</p>
                  </div>
                  <Badge
                    variant={status === "ACTIVE" ? "success" : status === "PENDING" ? "warning" : "danger"}
                    showDot
                  >
                    {status === "PENDING" ? "Pending" : status === "ACTIVE" ? "Active" : "Inactive"}
                  </Badge>
                </div>
                <div className="h-px w-full bg-zinc-950/20" />
                <div className="grid grid-cols-3 gap-3">
                  <div className="flex flex-col gap-0.5">
                    <p className="flex items-center gap-1 text-base font-medium text-orange-500">
                      <LordIcon src="star" size={18} colors="primary:#f97316,secondary:#f97316" />
                      {trainer.rating.toFixed(1)}
                    </p>
                    <p className="text-sm font-normal text-zinc-950/60">Rating</p>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <p className="text-base font-medium text-rose-600">{trainer.yearly_class_count}</p>
                    <p className="text-sm font-normal text-zinc-950/60">Yearly Class</p>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <p className="text-base font-medium text-rose-600">{trainer.monthly_class_count}</p>
                    <p className="text-sm font-normal text-zinc-950/60">Monthly Class</p>
                  </div>
                </div>
              </div>
            </section>

            <section className="flex flex-col gap-3">
              <h3 className="flex items-center gap-2 text-base font-normal text-zinc-950/60">
                <LordIcon src="badge-check" size={18} colors="primary:#de1641,secondary:#de1641" />
                Trainer Certifications
              </h3>
              {trainer.certifications.length ? (
                <div className="flex flex-wrap gap-2 rounded-xl border border-rose-50 bg-[#FFFAFB] p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]">
                  {trainer.certifications.map((certificate, index) => {
                    const days = daysUntil(certificate);
                    const expired = days !== null && days < 0;
                    const soon = days !== null && days >= 0 && days <= 60;
                    const style = expired
                      ? "border-red-500 bg-red-500/10 text-red-600"
                      : soon
                      ? "border-orange-500 bg-orange-500/10 text-orange-600"
                      : "border-blue-500 bg-blue-500/10 text-blue-600";
                    const marker = expired ? "Kedaluwarsa" : soon ? `${days} hari lagi` : "";
                    return (
                      <span
                        key={certificate.id ?? `${certificate.name}-${index}`}
                        title={`${certificate.name} · ${
                          expired ? "Kedaluwarsa" : `Berakhir ${date(certificate.expires_at ?? certificate.expiresAt)}`
                        }`}
                        className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium ${style}`}
                      >
                        {certificate.name}
                        {marker && <span className="font-semibold">· {marker}</span>}
                      </span>
                    );
                  })}
                </div>
              ) : (
                <p className="rounded-xl border border-rose-50 bg-neutral-50 p-3 text-sm text-zinc-500">
                  No certification records.
                </p>
              )}
            </section>

            <section className="flex flex-col gap-3">
              <h3 className="text-base font-normal text-zinc-950/60">Active Training</h3>
              {loading ? (
                <p className="rounded-xl bg-neutral-50 p-3 text-sm text-zinc-500">Loading trainings…</p>
              ) : trainings.length ? (
                <ul className="space-y-2">
                  {trainings.map((training) => (
                    <li
                      key={training.id}
                      className="flex items-center gap-3 rounded-xl border border-rose-50 bg-[#FFFAFB] p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]"
                    >
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-sm">
                        <LordIcon src="book" size={18} colors="primary:#ffffff,secondary:#ffffff" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-gray-600">{training.name}</p>
                        <p className="truncate text-sm text-zinc-600">{training.course_name || training.status}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-xl bg-neutral-50 p-3 text-sm text-zinc-500">No active training assignments.</p>
              )}
            </section>
          </div>
        </div>

        <div className="mt-4 flex shrink-0 flex-col gap-3 pt-2">
          {status === "PENDING" &&
            trainer.activation_expires_at &&
            new Date(trainer.activation_expires_at).getTime() <= Date.now() && (
              <Button variant="navigation" leftIcon="mail" onClick={onResendActivation}>
                Resend Activation
              </Button>
            )}
          <div className="flex gap-3">
            <Button
              variant="danger"
              leftIcon="trash"
              className="min-w-0 flex-1 whitespace-nowrap"
              onClick={onDelete}
              disabled={trainer.training_history_count > 0}
            >
              Delete
            </Button>
            <Button
              leftIcon="pencil-line"
              className="min-w-0 flex-1 whitespace-nowrap"
              onClick={onEdit}
            >
              Edit Trainer
            </Button>
          </div>
        </div>
      </aside>
    </div>
  );
}
