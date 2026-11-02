"use client";

import { useState } from "react";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { IconButton } from "@mis/ui/icon-button";
import { LordIcon } from "@mis/ui/lord-icon";
import type { StudentValue } from "./student-dialog";
import { formatDateTime } from "@/lib/date-format";

type Training = { id: string; name: string; status: string; training_type: string };

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase() || "ST";

const portalLabel = (status: StudentValue["portal_status"]) =>
  status === "HAVENT_LOGIN" ? "Haven’t Login" : status === "ACTIVE" ? "Active" : "Inactive";

const portalVariant = (status: StudentValue["portal_status"]) =>
  status === "ACTIVE" ? "success" : status === "HAVENT_LOGIN" ? "warning" : "danger";

export function StudentDetailsDialog({
  student,
  trainings,
  loading,
  busy,
  onClose,
  onEdit,
  onDelete,
  onResendActivation,
}: {
  student: StudentValue;
  trainings: Training[];
  loading: boolean;
  busy: boolean;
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

  const hasHistory = student.class_history_count > 0;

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
        aria-labelledby="student-details-title"
        className={`relative z-10 flex h-full w-full max-w-[420px] flex-col justify-between overflow-hidden border-l border-gray-200 bg-white p-6 shadow-xl ${
          isClosing ? "animate-slide-out-right" : "animate-slide-in-right"
        }`}
      >
        <div className="flex min-h-0 flex-col gap-6 overflow-y-auto pr-1">
          <header className="flex shrink-0 items-start gap-3">
            <IconButton label="Close Student details" icon="close" size="sm" onClick={handleClose} />
            <h2 id="student-details-title" className="pt-0.5 text-2xl font-medium text-gray-600">
              Student Details
            </h2>
          </header>

          <div className="flex flex-col gap-6">
            <section className="flex flex-col gap-3">
              <h3 className="text-base font-normal text-zinc-950/60">Student Profile</h3>
              <div className="flex flex-col gap-4 rounded-xl border border-rose-50 bg-[#FFFAFB] p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]">
                <div className="flex items-center gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-base font-medium text-white shadow-sm">
                    {initials(student.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-medium text-gray-600">{student.name}</p>
                    <p className="truncate text-sm font-medium text-zinc-950/60">{student.email}</p>
                  </div>
                </div>
                <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-sm font-medium text-rose-600">
                      <LordIcon src="avatar-circle" size={18} colors="primary:#de1641,secondary:#de1641" />
                      Student Portal Account
                    </span>
                    <Badge variant={portalVariant(student.portal_status)} showDot>
                      {portalLabel(student.portal_status)}
                    </Badge>
                  </div>
                  <p className="mt-2 text-sm text-zinc-600">
                    {student.portal_status === "INACTIVE"
                      ? "Student portal access is inactive."
                      : student.last_login_at || student.first_login_at
                      ? `The student portal account is active. Last login was ${formatDateTime(
                          student.last_login_at ?? student.first_login_at!
                        )}.`
                      : `The student has not logged in yet.${
                          student.activation_expires_at
                            ? ` Activation link expires ${formatDateTime(student.activation_expires_at)}.`
                            : ""
                        }`}
                  </p>
                  {student.portal_status === "HAVENT_LOGIN" && (
                    <Button
                      variant="ghost"
                      size="sm"
                      leftIcon="mail"
                      disabled={
                        busy ||
                        Boolean(
                          student.activation_expires_at &&
                            new Date(student.activation_expires_at).getTime() > Date.now()
                        )
                      }
                      onClick={onResendActivation}
                      className="mt-2"
                    >
                      {student.activation_expires_at &&
                      new Date(student.activation_expires_at).getTime() > Date.now()
                        ? "Resend available after link expires"
                        : "Resend Activation Link"}
                    </Button>
                  )}
                </div>
              </div>
            </section>

            <section className="flex flex-col gap-3">
              <h3 className="text-base font-normal text-zinc-950/60">Student’s Account &amp; Role</h3>
              <div className="flex items-center gap-3 rounded-xl border border-rose-50 bg-[#FFFAFB] p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]">
                <LordIcon src="building" size={20} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                <div className="min-w-0">
                  <p className="truncate font-medium text-gray-600">{student.account_name}</p>
                  <p className="truncate text-sm text-zinc-600">
                    {student.company_role || "No company role specified"}
                  </p>
                </div>
              </div>
            </section>

            <section className="flex flex-col gap-3">
              <h3 className="text-base font-normal text-zinc-950/60">Active Training</h3>
              {loading ? (
                <p className="text-sm text-zinc-500">Loading training history…</p>
              ) : trainings.filter((training) => training.status === "ONGOING").length ? (
                <div className="flex flex-col gap-2">
                  {trainings
                    .filter((training) => training.status === "ONGOING")
                    .map((training) => (
                      <div
                        key={training.id}
                        className="flex items-center gap-3 rounded-xl border border-rose-50 bg-[#FFFAFB] p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]"
                      >
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-sm">
                          <LordIcon src="student-cap" size={18} colors="primary:#ffffff,secondary:#ffffff" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-gray-600">{training.training_type}</p>
                          <p className="truncate text-sm text-zinc-600">{training.name}</p>
                        </div>
                      </div>
                    ))}
                </div>
              ) : (
                <p className="rounded-xl border border-rose-50 bg-neutral-50 p-3 text-sm text-zinc-500">
                  No active training.
                </p>
              )}
            </section>

            <section className="rounded-2xl bg-blue-500/10 p-3.5">
              <div className="flex items-center gap-1.5 text-sm font-medium text-blue-700">
                <LordIcon src="info" size={18} colors="primary:#2563eb,secondary:#3b82f6" />
                With Portal Account
              </div>
              <p className="mt-1.5 text-sm text-slate-700">
                The student portal account is managed with the Student profile. Access is revoked when the portal status
                is Inactive.
              </p>
            </section>
          </div>
        </div>

        <div className="mt-4 flex shrink-0 flex-col gap-2 pt-2">
          <div className="flex gap-3">
            <Button
              variant="danger"
              className="min-w-0 flex-1 whitespace-nowrap"
              leftIcon="trash"
              onClick={onDelete}
              disabled={hasHistory}
            >
              Delete Student
            </Button>
            <Button
              className="min-w-0 flex-1 whitespace-nowrap"
              leftIcon="pencil-line"
              onClick={onEdit}
            >
              Edit Student
            </Button>
          </div>
          {hasHistory && (
            <p className="text-center text-xs text-amber-700">
              Cannot delete: this Student has {student.class_history_count} class history record
              {student.class_history_count === 1 ? "" : "s"}.
            </p>
          )}
        </div>
      </aside>
    </div>
  );
}
