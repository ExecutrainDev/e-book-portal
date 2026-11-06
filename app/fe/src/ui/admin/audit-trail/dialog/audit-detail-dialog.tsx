"use client";

import { useCallback, useEffect, useState } from "react";
import { IconButton } from "@mis/ui/icon-button";
import { LordIcon } from "@mis/ui/lord-icon";
import { formatDateTime } from "@/lib/date-format";

export type AuditDetail = {
  created_at: string;
  actor_subject: string | null;
  actor_name: string | null;
  actor_type: string;
  active_role: string | null;
  process_name: string | null;
  action: string;
  object_type: string;
  object_id: string | null;
  ip_address: string | null;
  source_service: string;
  data_before: string | null;
  data_after: string | null;
};

function parseSnapshot(snapshot: string | null): Record<string, unknown> {
  if (!snapshot) return {};
  try {
    const parsed: unknown = JSON.parse(snapshot);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
  } catch {
    /* Show empty snapshot if historical data is not valid JSON. */
  }
  return {};
}

function printable(value: unknown) {
  if (value === undefined || value === null || value === "") return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function roleBadgeClass(role: string | null, actorType: string) {
  const normalized = (role ?? "").toLowerCase();
  if (actorType === "SYSTEM" || normalized === "admin" || normalized === "management") {
    return "border-amber-300 bg-amber-300/20 text-amber-600";
  }
  if (normalized === "trainer") {
    return "border-blue-500 bg-blue-500/20 text-blue-500";
  }
  return "border-zinc-950/60 bg-gray-200 text-zinc-950/60";
}

export function AuditDetailDialog({ entry, onClose }: { entry: AuditDetail; onClose: () => void }) {
  const [isClosing, setIsClosing] = useState(false);
  const before = parseSnapshot(entry.data_before);
  const after = parseSnapshot(entry.data_after);
  const fields = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();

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
        aria-label="Audit details"
        className={`relative z-10 flex h-full w-full max-w-[480px] flex-col justify-between overflow-hidden border-l border-gray-200 bg-white p-6 shadow-xl ${
          isClosing ? "animate-slide-out-right" : "animate-slide-in-right"
        }`}
      >
        <div className="flex min-h-0 flex-col gap-6 overflow-y-auto pr-1">
          <header className="flex shrink-0 items-start gap-3">
            <IconButton label="Close details" size="sm" icon="cross" onClick={handleClose} />
            <div className="min-w-0 flex-1">
              <h2 className="pt-0.5 text-2xl font-medium text-gray-600">Audit Detail</h2>
              <p className="mt-1 text-sm text-zinc-500">
                Activity record and metadata
              </p>
            </div>
          </header>

          <div className="flex flex-col gap-5">
            {/* Action and Object Banner */}
            <div className="flex flex-col gap-3 rounded-2xl border border-rose-50 bg-[#FFFAFB] p-4 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]">
              <div className="flex items-start gap-3">
                <LordIcon
                  src="clock"
                  size={24}
                  colors="primary:#de1641,secondary:#de1641"
                  className="mt-0.5 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-base font-semibold text-gray-700">{entry.action}</div>
                  <div className="mt-0.5 text-sm text-zinc-600">
                    {entry.object_type}
                    {entry.object_id ? ` · ${entry.object_id}` : ""}
                  </div>
                </div>
              </div>
            </div>

            {/* Actor Card */}
            <div className="flex flex-col gap-3 rounded-2xl border border-rose-50 bg-[#FFFAFB] p-4 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <LordIcon
                    src="avatar-circle"
                    size={22}
                    colors="primary:#de1641,secondary:#de1641"
                    className="shrink-0"
                  />
                  <span className="text-sm font-semibold text-gray-700">Actor / User</span>
                </div>
                <span
                  className={`inline-flex rounded-full border px-3 py-0.5 text-xs font-medium ${roleBadgeClass(
                    entry.active_role,
                    entry.actor_type
                  )}`}
                >
                  {entry.active_role
                    ? entry.active_role[0].toUpperCase() + entry.active_role.slice(1)
                    : entry.actor_type === "SYSTEM"
                    ? "System"
                    : "—"}
                </span>
              </div>
              <div className="text-base font-medium text-gray-800">
                {entry.actor_name ?? entry.actor_subject ?? entry.process_name ?? "System"}
              </div>
            </div>

            {/* Metadata DL */}
            <div className="grid gap-3 rounded-2xl bg-neutral-50 p-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-normal uppercase tracking-wider text-zinc-500">Timestamp</dt>
                <dd className="mt-1 font-medium text-zinc-800">{formatDateTime(entry.created_at)}</dd>
              </div>
              <div>
                <dt className="text-xs font-normal uppercase tracking-wider text-zinc-500">IP Address</dt>
                <dd className="mt-1 font-medium text-zinc-800">{entry.ip_address ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs font-normal uppercase tracking-wider text-zinc-500">Service</dt>
                <dd className="mt-1 font-medium text-zinc-800">{entry.source_service || "Internal Service"}</dd>
              </div>
              {entry.process_name && (
                <div>
                  <dt className="text-xs font-normal uppercase tracking-wider text-zinc-500">Process</dt>
                  <dd className="mt-1 font-medium text-zinc-800">{entry.process_name}</dd>
                </div>
              )}
            </div>

            {/* Field Changes */}
            <div>
              <h3 className="text-base font-medium text-rose-600">Field Snapshot Changes</h3>
              {fields.length === 0 ? (
                <p className="mt-2 rounded-xl bg-neutral-50 p-4 text-sm text-zinc-500">
                  No snapshot field changes recorded for this activity.
                </p>
              ) : (
                <div className="mt-2 overflow-x-auto rounded-xl border border-[#E9E9E9]">
                  <table className="w-full min-w-[360px] text-left text-sm">
                    <thead className="border-b border-[#E9E9E9] bg-neutral-100 text-xs font-normal uppercase text-zinc-950/60">
                      <tr>
                        <th className="px-3 py-2 font-normal text-zinc-950/40 uppercase">Field</th>
                        <th className="px-3 py-2 font-normal text-zinc-950/40 uppercase">Before</th>
                        <th className="px-3 py-2 font-normal text-zinc-950/40 uppercase">After</th>
                      </tr>
                    </thead>
                    <tbody>
                      {fields.map((field) => (
                        <tr key={field} className="border-t border-[#E9E9E9] text-zinc-700">
                          <th className="px-3 py-2 font-medium text-zinc-700">{field}</th>
                          <td className="max-w-44 break-words px-3 py-2 text-zinc-600">
                            {printable(before[field])}
                          </td>
                          <td className="max-w-44 break-words px-3 py-2 text-zinc-600">
                            {printable(after[field])}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
