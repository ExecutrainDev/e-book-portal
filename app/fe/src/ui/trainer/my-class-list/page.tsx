"use client";

import { useState, useMemo, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { DatePicker } from "@mis/ui/date-picker";
import { Dropdown } from "@mis/ui/dropdown";
import { EmptyState } from "@mis/ui/empty-state";
import { LordIcon } from "@mis/ui/lord-icon";
import { Pagination } from "@mis/ui/pagination";
import { useApi } from "@/hooks/use-api";
import { SessionPlanModal } from "./dialog/session-plan-modal";
import { ManageTestModal } from "./dialog/manage-test-modal";
import { ParticipantsModal } from "./dialog/participants-modal";

export type AssignedClass = {
  id: string;
  classCode?: string;
  courseCode?: string;
  courseName: string;
  accountType: "PUBLIC" | "PRIVATE";
  accountName?: string;
  accountCount?: number;
  participantCount?: number;
  classType: "Public" | "Private";
  dateSession: string[];
  dateSessionDisplay: string;
  roomOrPlace: string;
  status: "Running" | "Incoming" | "Finished";
  canEdit?: boolean;
};

export default function TrainerMyClassListPage() {
  const router = useRouter();
  const api = useApi();

  const [loading, setLoading] = useState(true);
  const [classes, setClasses] = useState<AssignedClass[]>([]);
  const [totalSessions, setTotalSessions] = useState(0);
  const [incomingCount, setIncomingCount] = useState(0);
  const [accountOptions, setAccountOptions] = useState<Array<{ label: string; value: string }>>([
    { label: "All Account", value: "ALL" },
  ]);

  const [dateSessionFilter, setDateSessionFilter] = useState("");
  const [accountFilter, setAccountFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const pageSize = 5;

  const [sessionPlanItem, setSessionPlanItem] = useState<AssignedClass | null>(null);
  const [participantsItem, setParticipantsItem] = useState<AssignedClass | null>(null);
  const [manageTestOpen, setManageTestOpen] = useState(false);

  const loadClasses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api<{
        items: AssignedClass[];
        totalSessionsThisMonth: number;
        incomingClassesThisMonth: number;
        accounts: Array<{ label: string; value: string }>;
      }>("/api/v1/internal/trainers/me/classes");
      setClasses(res.items || []);
      setTotalSessions(res.totalSessionsThisMonth ?? 0);
      setIncomingCount(res.incomingClassesThisMonth ?? 0);
      if (res.accounts?.length) setAccountOptions(res.accounts);
    } catch {
      setClasses([]);
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    void loadClasses();
  }, [loadClasses]);

  const statusOptions = [
    { label: "All Status", value: "ALL" },
    { label: "Running", value: "Running" },
    { label: "Incoming", value: "Incoming" },
  ];

  const filteredClasses = useMemo(() => {
      return classes.filter((item) => {
        if ((item.status as string) === "Finished") {
          return false;
        }
        if (statusFilter !== "ALL" && item.status !== statusFilter) {
          return false;
        }
        if (accountFilter !== "ALL") {
          if (accountFilter === "PUBLIC" && item.accountType !== "PUBLIC") {
            return false;
          }
          if (accountFilter !== "PUBLIC" && item.accountName !== accountFilter) {
            return false;
          }
        }
        if (dateSessionFilter) {
          const matchesDate = item.dateSession.some((d) => d === dateSessionFilter);
          if (!matchesDate) return false;
        }
        return true;
      });
  }, [classes, statusFilter, accountFilter, dateSessionFilter]);

  const totalPages = Math.ceil(filteredClasses.length / pageSize) || 1;
  const paginatedClasses = filteredClasses.slice((page - 1) * pageSize, page * pageSize);

  return (
    <AppShell title="Trainer | My Class List">
      <div className="flex flex-col gap-6">
        {/* Header Banner */}
        <section className="flex flex-col justify-between gap-1.5 rounded-3xl border border-rose-50 bg-white p-5">
          <h1 className="text-3xl font-medium text-gray-600 font-sans">My Class List</h1>
          <p className="text-sm font-normal text-zinc-950/60 font-sans">
            This page displays all available class for you, from running &amp; incoming class to manage.
          </p>
        </section>

        {/* Metrics Overview Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Sessions Card */}
          <div className="flex h-28 flex-col justify-start gap-1 rounded-3xl border border-rose-600 bg-white p-4">
            <div className="flex items-center gap-1.5">
              <LordIcon src="calendar-dots" size={18} colors="primary:#475569,secondary:#64748b" />
              <span className="text-sm font-medium text-slate-900/60 font-sans">Sessions</span>
            </div>
            <div className="text-3xl font-medium text-rose-600 font-sans">{totalSessions}</div>
            <div className="text-sm font-medium text-gray-600 font-sans">Available This Month</div>
          </div>

          {/* Incoming Class Card */}
          <div className="flex h-28 flex-col justify-start gap-1 rounded-3xl border border-rose-600 bg-white p-4">
            <div className="flex items-center gap-1.5">
              <LordIcon src="bookmark" size={18} colors="primary:#475569,secondary:#64748b" />
              <span className="text-sm font-medium text-slate-900/60 font-sans">Incoming Class</span>
            </div>
            <div className="text-3xl font-medium text-rose-600 font-sans">{incomingCount}</div>
            <div className="text-sm font-medium text-slate-900 font-sans">This Month</div>
          </div>
        </div>

        {/* Main Table Card */}
        <section className="flex flex-col gap-6 rounded-3xl border border-rose-50 bg-white p-5">
          {/* Card Header & Filters */}
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <h2 className="text-2xl font-medium text-gray-600 font-sans">My Assigned Class</h2>
            <div className="flex flex-wrap items-center gap-4">
              <DatePicker
                label="Date Session"
                mode="single"
                value={dateSessionFilter}
                onChange={(val) => {
                  setPage(1);
                  setDateSessionFilter(typeof val === "string" ? val : val[0] || "");
                }}
                placeholder="Pick Date"
                clearable
                containerClassName="w-44"
              />
              <Dropdown
                label="Account"
                value={accountFilter}
                onChange={(val) => {
                  setPage(1);
                  setAccountFilter(val);
                }}
                options={accountOptions}
                containerClassName="w-44"
              />
              <Dropdown
                label="Status"
                value={statusFilter}
                onChange={(val) => {
                  setPage(1);
                  setStatusFilter(val);
                }}
                options={statusOptions}
                containerClassName="w-44"
              />
            </div>
          </div>

          {/* Table */}
            {
              loading?(
            <div className = "py-12 text-center text-sm text-zinc-500 font-sans" >
                  Loading assigned classes...
            </div>
      ) : filteredClasses.length === 0 ? (
      <EmptyState description="No Classes Found" />
      ) : (
      <div className="overflow-x-auto rounded-xl border border-[#E9E9E9]">
        <table className="w-full min-w-[950px] text-left text-sm font-sans">
          <thead className="border-b border-[#E9E9E9] bg-neutral-100 text-sm font-normal text-zinc-950/60">
            <tr>
              <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">COURSE</th>
              <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">ACCOUNT</th>
              <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">CLASS TYPE</th>
              <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">DATE SESSION</th>
              <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">ROOM OR PLACE</th>
              <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">STATUS</th>
              <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">ACTION</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E9E9E9]">
            {paginatedClasses.map((item) => (
              <tr key={item.id} className="transition-colors hover:bg-neutral-50/50">
                <td className="px-3.5 py-3 font-medium text-zinc-950/70">
                  <div>{item.courseName}</div>
                        {(item.classCode || item.courseCode) && (
                    <div className="text-xs text-zinc-400">| {item.classCode || item.courseCode}</div>
                  )}
                </td>
                <td className="px-3.5 py-3 font-medium text-sm">
                  {item.accountType === "PUBLIC" ? (
                    <div className="flex flex-col items-start gap-0.5">
                      <span>
                        <span className="text-zinc-950/60">Public (</span>
                        <span className="text-rose-600">{item.accountCount ?? 1} Account</span>
                        <span className="text-zinc-950/60">)</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setParticipantsItem(item)}
                        className="text-left text-xs font-medium text-rose-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                        aria-label={`View ${item.participantCount ?? 0} students in ${item.courseName}`}
                      >
                        {item.participantCount ?? 0} Participant{item.participantCount === 1 ? "" : "s"}
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-0.5">
                      <span className="text-zinc-950/60">{item.accountName}</span>
                      <button
                        type="button"
                        onClick={() => setParticipantsItem(item)}
                        className="text-left text-xs font-medium text-rose-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                        aria-label={`View ${item.participantCount ?? 0} students in ${item.courseName}`}
                      >
                        {item.participantCount ?? 0} Participant{item.participantCount === 1 ? "" : "s"}
                      </button>
                    </div>
                  )}
                </td>
                <td className="px-3.5 py-3">
                  <Badge variant={item.classType === "Public" ? "warning" : "info"} showDot>
                    {item.classType}
                  </Badge>
                </td>
                <td className="px-3.5 py-3 font-medium text-zinc-950/60">
                  {item.dateSessionDisplay}
                </td>
                <td className="px-3.5 py-3 font-medium text-zinc-950/60">
                  {item.roomOrPlace}
                </td>
                <td className="px-3.5 py-3">
                  <Badge variant={item.status === "Running" ? "info" : "neutral"} showDot>
                    {item.status}
                  </Badge>
                </td>
                <td className="whitespace-nowrap px-3.5 py-3">
                  {item.canEdit === false ? (
                    item.status === "Incoming" ? (
                      <span className="text-xs text-zinc-500">Monitoring available when class starts</span>
                    ) : (
                      <Button
                        variant="primary"
                        size="sm"
                        leftIcon="monitor"
                        onClick={() => router.push(`/trainer/monitor-class?trainingId=${item.id}`)}
                      >
                        Monitor Class
                      </Button>
                    )
                  ) : item.status === "Running" ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSessionPlanItem(item)}
                        title="Session Plan"
                        className="flex size-8 shrink-0 items-center justify-center rounded-full bg-rose-50/60 text-rose-600 outline outline-1 outline-offset-[-1px] outline-rose-200 hover:bg-rose-100 hover:text-rose-700 hover:outline-rose-300 transition-colors cursor-pointer"
                        aria-label="Session Plan"
                      >
                        <LordIcon
                          src="clipboard"
                          size={16}
                          trigger="hover"
                          colors="primary:#de1641,secondary:#de1641"
                        />
                      </button>
                      <Button
                        variant="primary"
                        size="sm"
                        leftIcon="monitor"
                        onClick={() => router.push(`/trainer/monitor-class?trainingId=${item.id}`)}
                      >
                        Monitor Class
                      </Button>
                    </div>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      leftIcon="clipboard"
                      className="outline outline-1 outline-offset-[-1px] outline-rose-50 !bg-neutral-50 !text-gray-600 hover:!bg-neutral-100 hover:outline-rose-300"
                      onClick={() => setSessionPlanItem(item)}
                    >
                      Session Plan
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
          )}

      {/* Pagination */}
      <Pagination
        page={page}
        totalPages={totalPages}
        pageSize={pageSize}
        totalItems={filteredClasses.length}
        onPageChange={setPage}
      />
    </section>

        {/* Session Plan Modal */ }
  <SessionPlanModal
    open={Boolean(sessionPlanItem)}
    item={sessionPlanItem}
    onClose={() => setSessionPlanItem(null)}
    onManageTests={() => setManageTestOpen(true)}
  />

  <ParticipantsModal
    open={Boolean(participantsItem)}
    item={participantsItem}
    onClose={() => setParticipantsItem(null)}
  />

  {/* Manage Pre / Post Test Modal */ }
  <ManageTestModal
    open={manageTestOpen}
    trainingId={sessionPlanItem?.id}
    onClose={() => setManageTestOpen(false)}
  />
      </div >
    </AppShell >
  );
}

