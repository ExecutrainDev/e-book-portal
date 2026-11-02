"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { Dropdown } from "@mis/ui/dropdown";
import { DatePicker } from "@mis/ui/date-picker";
import { EmptyState } from "@mis/ui/empty-state";
import { Pagination } from "@mis/ui/pagination";
import { useApi } from "@/hooks/use-api";
import { AuditDetailDialog, type AuditDetail } from "./dialog/audit-detail-dialog";

type AuditEntry = AuditDetail & {
  id: string;
  actor_subject: string | null;
  storage: "active" | "archive";
};

type AuditResponse = { items: AuditEntry[]; page: number; pageSize: number; total: number };
type Filters = { role: string; date: string };
const emptyFilters: Filters = { role: "", date: "" };

function parse(value: string | null): Record<string, unknown> {
  if (!value) return {};
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function summary(entry: AuditEntry) {
  const fields = [
    ...new Set([...Object.keys(parse(entry.data_before)), ...Object.keys(parse(entry.data_after))]),
  ];
  const changeText = fields.length ? fields.join(", ") : entry.process_name ?? entry.action;
  return entry.ip_address ? `${changeText} · IP ${entry.ip_address}` : changeText;
}

function formatAuditTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  const day = String(date.getDate()).padStart(2, "0");
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const month = monthNames[date.getMonth()] ?? "Agu";
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${day} ${month} ${hours}:${minutes}`;
}

function renderRoleBadge(role: string | null, actorType: string = "USER") {
  const norm = (role ?? "").toLowerCase();
  if (actorType === "SYSTEM" || norm === "admin" || norm === "management") {
    return (
      <span className="inline-flex items-center justify-center rounded-full bg-amber-300/20 px-3 py-1 text-xs font-medium text-amber-500 outline outline-1 outline-offset-[-1px] outline-amber-300">
        Admin
      </span>
    );
  }
  if (norm === "trainer") {
    return (
      <span className="inline-flex items-center justify-center rounded-full bg-blue-500/20 px-3 py-1 text-xs font-medium text-blue-500 outline outline-1 outline-offset-[-1px] outline-blue-500">
        Trainer
      </span>
    );
  }
  if (norm === "student") {
    return (
      <span className="inline-flex items-center justify-center rounded-full bg-gray-200 px-3 py-1 text-xs font-medium text-zinc-950/60 outline outline-1 outline-offset-[-1px] outline-zinc-950/60">
        Student
      </span>
    );
  }
  return (
    <span className="inline-flex items-center justify-center rounded-full bg-gray-200 px-3 py-1 text-xs font-medium text-zinc-950/60 outline outline-1 outline-offset-[-1px] outline-zinc-950/60">
      {role ? role[0]?.toUpperCase() + role.slice(1) : "—"}
    </span>
  );
}

function toQuery(filters: Filters, page: number) {
  const params = new URLSearchParams({ page: String(page), pageSize: "8" });
  if (filters.role) params.set("role", filters.role);
  if (filters.date) {
    params.set("from", new Date(`${filters.date}T00:00:00`).toISOString());
    params.set("to", new Date(`${filters.date}T23:59:59.999`).toISOString());
  }
  return params;
}

export default function AuditTrailPage() {
  const api = useApi();
  const [filters, setFilters] = useState(emptyFilters);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<AuditResponse>({ items: [], page: 1, pageSize: 8, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<AuditEntry | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api<AuditResponse>(`/api/v1/internal/audit-trail?${toQuery(filters, page)}`);
      setResult(data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load Audit Trail");
    } finally {
      setLoading(false);
    }
  }, [api, filters, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const updateFilter = (next: Filters) => {
    setPage(1);
    setFilters(next);
  };

  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));

  return (
    <AppShell title="Document & System | Audit Trail">
      <div className="flex flex-col gap-6">
        {/* Top Header Card */}
        <section className="flex flex-col justify-between gap-4 rounded-3xl border border-rose-50 bg-white p-5 sm:flex-row sm:items-center">
          <div className="max-w-2xl">
            <h1 className="text-3xl font-medium text-gray-600">Audit Trail</h1>
            <p className="mt-1 text-sm text-zinc-950/60">
              Track all user activities within the system, including who made changes, what was changed, and when
              those changes occurred.
            </p>
          </div>
        </section>

        {/* Content Card with Table & Filters */}
        <section className="flex flex-col gap-6 rounded-3xl border border-rose-50 bg-white p-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <h2 className="text-2xl font-medium text-rose-600">Activity Within the System</h2>
            <div className="flex flex-wrap items-center gap-3">
              <Dropdown
                label="User Role"
                value={filters.role}
                onChange={(role) => updateFilter({ ...filters, role })}
                placeholder="All Role"
                options={[
                  { label: "All Role", value: "" },
                  { label: "Admin", value: "admin" },
                  { label: "Trainer", value: "trainer" },
                  { label: "Student", value: "student" },
                  { label: "Sales", value: "sales" },
                  { label: "Finance", value: "finance" },
                ]}
                containerClassName="w-44"
                className="border-rose-600"
              />
              <DatePicker
                label="Date / Time"
                placeholder="Pick a Date / Time"
                mode="single"
                value={filters.date}
                onChange={(val) => {
                  const d = typeof val === "string" ? val : val[0] ?? "";
                  updateFilter({ ...filters, date: d });
                }}
                clearable
                className="w-44"
              />
            </div>
          </div>

          {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

          {!loading && result.items.length === 0 ? (
            <EmptyState description="No Audit Activity Found" />
          ) : (
            <>
              <div className="overflow-x-auto rounded-xl border border-[#E9E9E9]">
                <table className="w-full min-w-[960px] text-left text-sm">
                  <thead className="border-b border-[#E9E9E9] bg-neutral-100 text-sm font-normal text-zinc-950/60">
                    <tr>
                      <th scope="col" className="w-40 px-3 py-3 font-normal uppercase text-zinc-950/40">
                        TIME
                      </th>
                      <th scope="col" className="w-56 px-3 py-3 font-normal uppercase text-zinc-950/40">
                        USER
                      </th>
                      <th scope="col" className="w-48 px-3 py-3 font-normal uppercase text-zinc-950/40">
                        ACTION
                      </th>
                      <th scope="col" className="w-64 px-3 py-3 font-normal uppercase text-zinc-950/40">
                        OBJECT
                      </th>
                      <th scope="col" className="px-3 py-3 font-normal uppercase text-zinc-950/40">
                        DETAIL
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.items.map((entry) => (
                      <tr
                        key={entry.id}
                        className="cursor-pointer border-t border-[#E9E9E9] text-zinc-700 transition-colors hover:bg-neutral-50/50"
                        onClick={() => setSelected(entry)}
                      >
                        <td className="whitespace-nowrap px-3 py-3 text-sm font-medium text-zinc-950/60">
                          {formatAuditTime(entry.created_at)}
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-zinc-950/60">
                              {entry.actor_name ?? entry.actor_subject ?? "System"}
                            </span>
                            {renderRoleBadge(entry.active_role, entry.actor_type)}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-sm font-medium text-zinc-950/60">
                          {entry.action}
                        </td>
                        <td className="px-3 py-3 text-sm font-medium text-zinc-950/60">
                          {entry.object_type}
                          {entry.object_id ? ` / ${entry.object_id}` : ""}
                        </td>
                        <td className="px-3 py-3 text-sm font-medium text-zinc-950/60">
                          <button
                            type="button"
                            className="text-left font-medium text-zinc-950/60 transition-colors hover:text-rose-600 hover:underline"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelected(entry);
                            }}
                          >
                            {summary(entry)}
                          </button>
                        </td>
                      </tr>
                    ))}
                    {loading && (
                      <tr>
                        <td colSpan={5} className="px-3 py-10 text-center text-zinc-500">
                          Loading activity…
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="pt-2">
                <Pagination
                  page={page}
                  totalPages={totalPages}
                  pageSize={result.items.length}
                  totalItems={result.total}
                  onPageChange={setPage}
                />
              </div>
            </>
          )}
        </section>
      </div>

      {selected && <AuditDetailDialog entry={selected} onClose={() => setSelected(null)} />}
    </AppShell>
  );
}
