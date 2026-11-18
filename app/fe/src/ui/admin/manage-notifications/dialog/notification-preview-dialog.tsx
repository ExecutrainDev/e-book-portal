"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge } from "@mis/ui/badge";
import { IconButton } from "@mis/ui/icon-button";
import { LordIcon } from "@mis/ui/lord-icon";

export type NotificationChannel = "Email" | "In-app" | "Email + Whatsapp" | "Whatsapp";
export type NotificationStatus = "ACTIVE" | "INACTIVE";

export type NotificationRecipient = {
  type: "ROLE" | "EMAIL" | "GROUP";
  value: string;
  label?: string;
};

export type NotificationTemplate = {
  id: string;
  trigger: string;
  channel: NotificationChannel;
  templateName: string;
  status: NotificationStatus;
  subject: string;
  description: string;
  bodyPreview: string;
  variables: string[];
  updatedAt: string;
  /** Present only for templates backed by the system (editable, with recipients). */
  triggerKey?: string;
  toRecipients?: NotificationRecipient[];
  ccRecipients?: NotificationRecipient[];
};

export function describeRecipient(recipient: NotificationRecipient): string {
  if (recipient.type === "ROLE") return `Role: ${recipient.value}`;
  if (recipient.type === "GROUP") return `Group: ${recipient.label || recipient.value} (${recipient.value})`;
  return recipient.value;
}

const PREVIEW_VARIABLE_EXAMPLES: Record<string, string> = {
  email_subject: "(Inhouse) Training for PT Contoh Indonesia 9–10 November 2026 Jakarta",
  request_form_number: "RF-2026-0001",
  form_type: "Request Form",
  account_name: "PT Contoh Indonesia",
  training_title: "Power BI Fundamental",
  training_dates: "9–10 November 2026",
  student_count: "14",
  submitted_by: "Adele Vance",
  submitted_at: "18 Nov 2026, 09:00 WIB",
  request_form_url: "https://mis.executrain.co.id/sales/request-forms/RF-2026-0001",
  user_name: "Megan Bowen",
  portal_role: "Student",
  activation_url: "https://auth.executrain.co.id/realms/mis-student-portal/login-actions/action-token?key=contoh-token-aktivasi",
  activation_expires_in: "24",
  portal_url: "https://student-portal.executrain.co.id",
  update_title: "Perubahan Request Form",
  update_detail: "Jadwal training telah diperbarui.",
  updated_by: "Admin MIS",
  updated_at: "18 Nov 2026, 10:30 WIB",
  participant_name: "Megan Bowen",
  username: "megan.bowen@example.com",
  temporary_password: "ContohPassword123!",
  course_name: "Power BI Fundamental",
  start_date: "19 Nov 2026",
  time_range: "09:00–16:00",
  room_or_link: "Training Room A",
  trainer_name: "Adele Vance",
  evaluation_link: "https://student-portal.executrain.co.id/evaluation",
  certificate_no: "CERT-2026-0001",
  issue_date: "18 Nov 2026",
  certificate_download_url: "https://student-portal.executrain.co.id/certificates/CERT-2026-0001",
  invoice_number: "INV-2026-0001",
  bill_to_name: "PT Contoh Indonesia",
  company_name: "PT Contoh Indonesia",
  pic_name: "Budi Santoso",
  due_date: "25 Nov 2026",
  total_amount: "Rp 10.000.000",
  new_date: "20 Nov 2026",
  new_time: "09:00–16:00",
};

function renderPreviewText(template: string): string {
  return template.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (match, rawName: string) => {
    const name = rawName.toLowerCase();
    return PREVIEW_VARIABLE_EXAMPLES[name] ?? `Contoh ${name.replace(/_/g, " ")}`;
  });
}


export function NotificationPreviewDialog({
  template,
  onClose,
}: {
  template: NotificationTemplate;
  onClose: () => void;
}) {
  const [isClosing, setIsClosing] = useState(false);

  const handleClose = useCallback(() => {
    setIsClosing(true);
    setTimeout(() => onClose(), 200);
  }, [onClose]);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [handleClose]);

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
        aria-label="Notification template preview"
        className={`relative z-10 flex h-full w-full max-w-[480px] flex-col justify-between overflow-hidden border-l border-gray-200 bg-white p-6 shadow-xl ${
          isClosing ? "animate-slide-out-right" : "animate-slide-in-right"
        }`}
      >
        <div className="flex min-h-0 flex-col gap-6 overflow-y-auto pr-1">
          <header className="flex shrink-0 items-start gap-3">
            <IconButton label="Close preview" size="sm" icon="cross" onClick={handleClose} />
            <div className="min-w-0 flex-1">
              <h2 className="pt-0.5 text-2xl font-medium text-gray-600">Template Preview</h2>
              <p className="mt-1 text-sm text-zinc-500">
                Example notification content with sample values
              </p>
            </div>
          </header>

          <div className="flex flex-col gap-5">
            {/* Template Header Card */}
            <div className="flex flex-col gap-3 rounded-2xl border border-rose-50 bg-[#FFFAFB] p-4 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <LordIcon
                    src="bell"
                    size={22}
                    colors="primary:#de1641,secondary:#de1641"
                    className="shrink-0"
                  />
                  <div>
                    <div className="text-base font-semibold text-gray-700">
                      {template.templateName}
                    </div>
                    <div className="text-xs text-zinc-500">{template.channel}</div>
                  </div>
                </div>
                <Badge variant={template.status === "ACTIVE" ? "success" : "danger"} showDot>
                  {template.status === "ACTIVE" ? "Active" : "Inactive"}
                </Badge>
              </div>
              <p className="mt-1 text-sm text-zinc-600">{template.description}</p>
            </div>

            {/* Trigger Event DL */}
            <div className="grid gap-3 rounded-2xl bg-neutral-50 p-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-normal uppercase tracking-wider text-zinc-500">
                  Trigger Event
                </dt>
                <dd className="mt-1 font-medium text-zinc-800">{template.trigger}</dd>
              </div>
              <div>
                <dt className="text-xs font-normal uppercase tracking-wider text-zinc-500">
                  Last Updated
                </dt>
                <dd className="mt-1 font-medium text-zinc-800">{template.updatedAt}</dd>
              </div>
            </div>

            {template.channel === "Email" && template.triggerKey !== "PORTAL_ACCOUNT_ACTIVATION" && template.toRecipients && (
              <div className="flex flex-col gap-3 rounded-2xl bg-neutral-50 p-4 text-sm">
                {(
                  [
                    ["To", template.toRecipients],
                    ["CC", template.ccRecipients ?? []],
                  ] as const
                ).map(([label, list]) => (
                  <div key={label}>
                    <dt className="text-xs font-normal uppercase tracking-wider text-zinc-500">{label}</dt>
                    <dd className="mt-1 flex flex-wrap gap-1.5">
                      {list.length ? (
                        list.map((recipient) => (
                          <span
                            key={`${recipient.type}:${recipient.value}`}
                            className="inline-flex rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700"
                          >
                            {describeRecipient(recipient)}
                          </span>
                        ))
                      ) : (
                        <span className="text-zinc-500">-</span>
                      )}
                    </dd>
                  </div>
                ))}
              </div>
            )}

            {/* Subject */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium uppercase tracking-wider text-zinc-500">
                {template.channel === "In-app" ? "Notification Title" : "Subject Line"}
              </span>
              <div className="rounded-xl border border-zinc-200 bg-neutral-50 p-3 text-sm font-medium text-gray-800">
                {renderPreviewText(template.subject)}
              </div>
            </div>

            {/* Message Body */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium uppercase tracking-wider text-zinc-500">
                Message Body Content
              </span>
              <div className="whitespace-pre-line rounded-xl border border-zinc-200 bg-neutral-50 p-3.5 text-sm leading-relaxed text-zinc-700 font-sans">
                {renderPreviewText(template.bodyPreview)}
              </div>
            </div>

            {/* Dynamic Tags */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium uppercase tracking-wider text-zinc-500">
                Available Dynamic Tags
              </span>
              <div className="flex flex-wrap gap-1.5">
                {template.variables.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex rounded-lg border border-rose-100 bg-[#FFFAFB] px-2.5 py-1 text-xs font-medium text-rose-600 font-mono"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}

