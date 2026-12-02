"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { Dropdown } from "@mis/ui/dropdown";
import { EmptyState } from "@mis/ui/empty-state";
import { IconButton } from "@mis/ui/icon-button";
import { LordIcon } from "@mis/ui/lord-icon";
import { Modal } from "@mis/ui/modal";
import { useToast } from "@mis/ui/toast";
import { useApi } from "@/hooks/use-api";
import { AttachDocumentationModal } from "./dialog/attach-documentation-modal";
import { AssessStudentModal } from "./dialog/assess-student-modal";
import { SessionPlanModal } from "../my-class-list/dialog/session-plan-modal";
import { ManageTestModal } from "../my-class-list/dialog/manage-test-modal";
import type { AssignedClass } from "../my-class-list/page";

type ParticipantRow = {
  id: string;
  name: string;
  email: string;
  companyRole?: string;
  account: string;
  sessionAttendance: Array<{
    sessionId: string;
    sessionNumber: number;
    date: string;
    status: "Present" | "Late" | "Absent" | "-";
    canMarkPresent: boolean;
  }>;
  evaluation: "Taken" | "Not Taken";
  evaluationScore?: number | null;
  preTest: string;
  postTest: string;
  knowledgeGain: string;
  gainType: "high" | "moderate";
};

type SummaryMetrics = {
  totalParticipants: number;
  accountName: string;
  currentSessionNumber: number;
  presentCount: number;
  notCheckOutCount: number;
  evaluationCount: number;
  preTestCount: number;
  postTestCount: number;
  averagePreTest: number;
  averagePostTest: number;
  averageGain: number | null;
};

type TrainingDetailResponse = {
  training: {
    id: string;
    name: string;
    courseName: string;
    courseCode?: string;
    classCode?: string;
    trainingType: string;
    status: string;
    expectedStudents?: number;
    accountName?: string | null;
  };
  book: { id: string; name: string; url: string } | null;
  practiceFile: { id: string; name: string; url: string } | null;
  accounts: Array<{
    name: string;
    participants: Array<{ name: string; email: string; role?: string }>;
  }>;
  sessions: Array<{
    id: string;
    sessionNumber: number;
    startsAt: string;
    endsAt: string;
    agenda?: string | null;
    classLocation?: string | null;
    zoomUrl?: string | null;
    roomBookings?: Array<{ roomName?: string | null; roomCapacity?: number | null; startTime?: string; endTime?: string }>;
  }>;
  participantRows?: ParticipantRow[];
  summaryMetrics?: SummaryMetrics;
};

export default function TrainerMonitorClassPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryTrainingId = searchParams.get("trainingId");
  const api = useApi();
  const { showToast } = useToast();

  const [loadingTrainings, setLoadingTrainings] = useState(true);
  const [trainings, setTrainings] = useState<AssignedClass[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>("");

  const [detailLoading, setDetailLoading] = useState(false);
  const [detail, setDetail] = useState<TrainingDetailResponse | null>(null);
  const [detailRefreshSequence, setDetailRefreshSequence] = useState(0);
  const [attendanceActionKey, setAttendanceActionKey] = useState<string | null>(null);
  const [pendingAttendanceCorrection, setPendingAttendanceCorrection] = useState<{
    participantId: string;
    participantName: string;
    sessionId: string;
    sessionNumber: number;
  } | null>(null);

  const [activeTab, setActiveTab] = useState<"attendance" | "test">("attendance");
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [attachDocOpen, setAttachDocOpen] = useState(false);
  const [assessStudentOpen, setAssessStudentOpen] = useState(false);
  const [sessionPlanOpen, setSessionPlanOpen] = useState(false);
  const [manageTestOpen, setManageTestOpen] = useState(false);

  // 1. Fetch running and finished classes for monitoring.
  const loadClasses = useCallback(async () => {
    setLoadingTrainings(true);
    try {
      const res = await api<{ items: AssignedClass[] }>("/api/v1/internal/trainers/me/classes");
      const monitorItems = (res.items || []).filter((t) => t.status === "Running" || t.status === "Finished");
      setTrainings(monitorItems);

      if (monitorItems.length > 0) {
        if (queryTrainingId && monitorItems.some((t) => t.id === queryTrainingId)) {
          setSelectedClassId(queryTrainingId);
        } else {
          setSelectedClassId(monitorItems.find((t) => t.status === "Running")?.id ?? monitorItems[0].id);
        }
      } else {
        setSelectedClassId("");
      }
    } catch (err) {
      console.error("Failed to load classes:", err);
      setTrainings([]);
    } finally {
      setLoadingTrainings(false);
    }
  }, [api, queryTrainingId]);

  useEffect(() => {
    void loadClasses();
  }, [loadClasses]);

  // Sync selectedClassId if query parameter changes
  useEffect(() => {
    if (queryTrainingId && trainings.some((t) => t.id === queryTrainingId)) {
      setSelectedClassId(queryTrainingId);
    }
  }, [queryTrainingId, trainings]);

  // 2. Fetch selected class detail
  useEffect(() => {
    if (!selectedClassId) {
      setDetail(null);
      return;
    }
    let isCancelled = false;
    let initialLoad = true;
    const loadDetail = async () => {
      if (initialLoad) setDetailLoading(true);
      try {
        const res = await api<TrainingDetailResponse>(`/api/v1/internal/trainers/me/trainings/${selectedClassId}/detail`);
        if (!isCancelled) setDetail(res);
      } catch (err) {
        if (!isCancelled) {
          console.error("Failed to load training details:", err);
          if (initialLoad) showToast("Failed to load training monitor data");
        }
      } finally {
        if (!isCancelled && initialLoad) setDetailLoading(false);
        initialLoad = false;
      }
    };
    void loadDetail();
    const refreshTimer = window.setInterval(() => void loadDetail(), 15_000);

    return () => {
      isCancelled = true;
      window.clearInterval(refreshTimer);
    };
  }, [selectedClassId, api, showToast, detailRefreshSequence]);

  const handleSelectClass = (classId: string) => {
    setSelectedClassId(classId);
    router.replace(`/trainer/monitor-class?trainingId=${classId}`, { scroll: false });
  };

  const handleSendReminder = (participantName: string) => {
    showToast(`Reminder notification sent to ${participantName}`);
  };

  const handleMarkPresent = async (participantId: string, sessionId: string) => {
    if (!selectedClassId || attendanceActionKey) return;
    const actionKey = `${participantId}:${sessionId}`;
    setAttendanceActionKey(actionKey);
    try {
      await api(`/api/v1/internal/trainers/me/trainings/${selectedClassId}/sessions/${sessionId}/participants/${participantId}/attendance`, {
        method: "PATCH",
      });
      showToast("Attendance updated to Present.");
      setPendingAttendanceCorrection(null);
      setDetailRefreshSequence((sequence) => sequence + 1);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not update attendance.");
    } finally {
      setAttendanceActionKey(null);
    }
  };

  // The existing picker also shows finished classes for evaluation review.
  const classOptions = useMemo(() => {
    return trainings
      .map((t) => ({
        label: `${t.courseName} | ${t.classCode || t.courseCode || "Class"}${t.status === "Finished" ? " (Finished)" : ""}`,
        value: t.id,
      }));
  }, [trainings]);

  // Construct current assigned class for SessionPlanModal
  const currentAssignedClass: AssignedClass | null = useMemo(() => {
    const found = trainings.find((t) => t.id === selectedClassId);
    if (found) return found;
    if (!detail) return null;
    return {
      id: detail.training.id,
      classCode: detail.training.classCode,
      courseCode: detail.training.courseCode,
      courseName: detail.training.courseName,
      accountType: detail.training.trainingType?.includes("PUBLIC") ? "PUBLIC" : "PRIVATE",
      accountName: detail.training.accountName ?? undefined,
      classType: detail.training.trainingType?.includes("PUBLIC") ? "Public" : "Private",
      dateSession: detail.sessions.map((s) => s.startsAt),
      dateSessionDisplay: detail.sessions
        .map((s) => new Date(s.startsAt).toLocaleDateString("en-US", { month: "short", day: "numeric" }))
        .join(", "),
      roomOrPlace: "ExecuTrain Center",
      status: detail.training.status === "COMPLETED" ? "Finished" : detail.training.status === "ONGOING" ? "Running" : "Incoming",
    };
  }, [trainings, selectedClassId, detail]);

  const sessions = useMemo(() => detail?.sessions ?? [], [detail?.sessions]);
  const participantRows = detail?.participantRows ?? [];
  const metrics = detail?.summaryMetrics;

  const currentSessionNumber = metrics?.currentSessionNumber ?? (sessions[0]?.sessionNumber ?? 1);
  const totalParticipants = metrics?.totalParticipants ?? participantRows.length;
  const presentCount = metrics?.presentCount ?? 0;
  const attendanceRate = totalParticipants > 0 ? Math.round((presentCount / totalParticipants) * 100) : 0;
  const notCheckOutCount = metrics?.notCheckOutCount ?? Math.max(0, totalParticipants - presentCount);
  const evaluationCount = metrics?.evaluationCount ?? 0;

  const dateSessionDisplay = useMemo(() => {
    if (!sessions.length) return "-";
    const datesByMonthYear = new Map<string, number[]>();
    for (const s of sessions) {
      const d = new Date(s.startsAt);
      const monthYear = d.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "Asia/Jakarta" });
      const list = datesByMonthYear.get(monthYear) ?? [];
      list.push(d.getDate());
      datesByMonthYear.set(monthYear, list);
    }
    return Array.from(datesByMonthYear.entries())
      .map(([my, days]) => `${[...new Set(days)].join(", ")} ${my}`)
      .join("; ");
  }, [sessions]);

  return (
    <AppShell title="Trainer | Monitor Class">
      <div className="flex flex-col gap-6">
        {/* Header Banner */}
        <section className="flex flex-col justify-between gap-4 rounded-3xl border border-rose-50 bg-white p-5 lg:flex-row lg:items-center shadow-sm">
          <div className="flex flex-wrap items-center gap-6">
            <h1 className="text-3xl font-medium text-gray-600 font-sans">Monitor Class</h1>

            {/* Pick a running or finished class */}
            {loadingTrainings ? (
              <div className="h-10 w-80 animate-pulse rounded-full bg-neutral-100" />
            ) : classOptions.length === 0 ? (
              <div className="text-sm text-zinc-400 font-sans">No assigned classes found</div>
            ) : (
              <Dropdown
                label="Pick Class"
                value={selectedClassId}
                onChange={handleSelectClass}
                options={classOptions}
                containerClassName="w-80 sm:w-96"
              />
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-3">
            <div className="relative">
              <Button
                variant="ghost"
                size="sm"
                leftIcon="check-list"
                className="outline outline-1 outline-offset-[-1px] outline-rose-50 !bg-neutral-50 !text-gray-600 hover:!bg-neutral-100 hover:outline-rose-300 font-sans cursor-pointer"
                onClick={() => setMoreMenuOpen((prev) => !prev)}
              >
                More
              </Button>

              {/* More Menu Dropdown with Increased Width & Session Plan */}
              {moreMenuOpen && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setMoreMenuOpen(false)} />
                  <div className="absolute right-0 top-full mt-2 w-72 sm:w-80 bg-white rounded-[28px] shadow-[0px_10px_36px_0px_rgba(0,0,0,0.12)] border border-rose-100 p-3 flex flex-col gap-1.5 z-30 animate-in fade-in slide-in-from-top-1 duration-150">
                    {/* Session Plan Shortcut */}
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        setSessionPlanOpen(true);
                      }}
                      className="group self-stretch h-10 px-3.5 py-2 rounded-2xl inline-flex justify-start items-center gap-3 text-gray-600 hover:bg-rose-50 hover:text-rose-600 transition-colors text-xs font-medium font-sans cursor-pointer"
                    >
                      <LordIcon
                        src="clipboard"
                        size={18}
                        trigger="hover"
                        target="button"
                        colors="primary:#de1641,secondary:#de1641"
                        className="transition-colors group-hover:[--lord-icon-primary:#de1641] group-hover:[--lord-icon-secondary:#de1641]"
                      />
                      <span>Session Plan</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        setAttachDocOpen(true);
                      }}
                      className="group self-stretch h-10 px-3.5 py-2 rounded-2xl inline-flex justify-start items-center gap-3 text-gray-600 hover:bg-rose-50 hover:text-rose-600 transition-colors text-xs font-medium font-sans cursor-pointer"
                    >
                      <LordIcon
                        src="image"
                        size={18}
                        trigger="hover"
                        target="button"
                        colors="primary:#de1641,secondary:#de1641"
                        className="transition-colors group-hover:[--lord-icon-primary:#de1641] group-hover:[--lord-icon-secondary:#de1641]"
                      />
                      <span>Attach Documentation</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        setAssessStudentOpen(true);
                      }}
                      className="group self-stretch h-10 px-3.5 py-2 rounded-2xl inline-flex justify-start items-center gap-3 text-gray-600 hover:bg-rose-50 hover:text-rose-600 transition-colors text-xs font-medium font-sans cursor-pointer"
                    >
                      <LordIcon
                        src="star"
                        size={18}
                        trigger="hover"
                        target="button"
                        colors="primary:#de1641,secondary:#de1641"
                        className="transition-colors group-hover:[--lord-icon-primary:#de1641] group-hover:[--lord-icon-secondary:#de1641]"
                      />
                      <span>Assess Student</span>
                    </button>
                  </div>
                </>
              )}
            </div>

            <Button
              variant="primary"
              size="sm"
              leftIcon="tv"
              onClick={() => {
                const codeParam = detail?.training?.classCode ? `&code=${encodeURIComponent(detail.training.classCode)}` : "";
                router.push(`/trainer/monitor-class/present-code?trainingId=${selectedClassId}${codeParam}`);
              }}
            >
              Present Code
            </Button>
          </div>
        </section>

        {/* Dynamic Metric Cards depending on Tab */}
        {detailLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-28 animate-pulse rounded-3xl border border-rose-100 bg-neutral-50" />
            ))}
          </div>
        ) : activeTab === "attendance" ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {/* Participants */}
            <div className="flex h-28 flex-col justify-start gap-1 rounded-3xl border border-rose-600 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-1.5">
                <LordIcon src="avatar" size={18} colors="primary:#475569,secondary:#64748b" />
                <span className="text-sm font-medium text-slate-900/60 font-sans">Participants</span>
              </div>
              <div className="text-3xl font-medium text-rose-600 font-sans">{totalParticipants}</div>
              <div className="truncate text-sm font-medium text-gray-600 font-sans">
                {detail?.training?.accountName || "Corporate Account"}
              </div>
            </div>

            {/* Attendance Session (dynamically changes according to session) */}
            <div className="flex h-28 flex-col justify-start gap-1 rounded-3xl border border-rose-600 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-1.5">
                <LordIcon src="calendar-check" size={18} colors="primary:#475569,secondary:#64748b" />
                <span className="text-sm font-medium text-slate-900/60 font-sans">
                  Attendance Session {currentSessionNumber}
                </span>
              </div>
              <div className="text-3xl font-medium text-rose-600 font-sans">
                {presentCount} / {totalParticipants}
              </div>
              <div className="text-sm font-medium font-sans">
                <span className={attendanceRate > 0 ? "text-green-500" : "text-zinc-500"}>
                  {attendanceRate}%{" "}
                </span>
                <span className="text-slate-900">Current session</span>
              </div>
            </div>

            {/* Not Check-Out / Absent */}
            <div className="flex h-28 flex-col justify-start gap-1 rounded-3xl border border-rose-600 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-1.5">
                <LordIcon src="cross-circle" size={18} colors="primary:#475569,secondary:#64748b" />
                <span className="text-sm font-medium text-slate-900/60 font-sans">Not Check-Out</span>
              </div>
              <div className="text-3xl font-medium text-rose-600 font-sans">{notCheckOutCount}</div>
              <div className="text-sm font-medium text-slate-900 font-sans">Session starts at 09:00</div>
            </div>

            {/* Evaluation Filled */}
            <div className="flex h-28 flex-col justify-start gap-1 rounded-3xl border border-rose-600 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-1.5">
                <LordIcon src="pen" size={18} colors="primary:#475569,secondary:#64748b" />
                <span className="text-sm font-medium text-slate-900/60 font-sans">Evaluation Filled</span>
              </div>
              <div className="text-3xl font-medium text-rose-600 font-sans">
                {evaluationCount} / {totalParticipants}
              </div>
              <div className="text-sm font-medium text-slate-900 font-sans">Open after session</div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {/* Pre-Test Taken */}
            <div className="flex h-28 flex-col justify-start gap-1 rounded-3xl border border-rose-600 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-1.5">
                <LordIcon src="pen-nib" size={18} colors="primary:#475569,secondary:#64748b" />
                <span className="text-sm font-medium text-slate-900/60 font-sans">Pre-Test Taken</span>
              </div>
              <div className="text-3xl font-medium text-rose-600 font-sans">
                {metrics?.preTestCount ?? 0} / {totalParticipants}
              </div>
              <div className="text-sm font-medium text-gray-600 font-sans">
                {metrics?.preTestCount ? `Average ${metrics.averagePreTest}` : "Not Taken Yet"}
              </div>
            </div>

            {/* Post-Test Taken */}
            <div className="flex h-28 flex-col justify-start gap-1 rounded-3xl border border-rose-600 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-1.5">
                <LordIcon src="pen-nib" size={18} colors="primary:#475569,secondary:#64748b" />
                <span className="text-sm font-medium text-slate-900/60 font-sans">Post-Test Taken</span>
              </div>
              <div className="text-3xl font-medium text-rose-600 font-sans">
                {metrics?.postTestCount ?? 0} / {totalParticipants}
              </div>
              <div className="text-sm font-medium text-slate-900 font-sans">
                {metrics?.postTestCount ? `Average ${metrics.averagePostTest}` : "Open After Last Session"}
              </div>
            </div>

            {/* Knowledge Gain */}
            <div className="flex h-28 flex-col justify-start gap-1 rounded-3xl border border-rose-600 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-1.5">
                <LordIcon src="badge-check" size={18} colors="primary:#475569,secondary:#64748b" />
                <span className="text-sm font-medium text-slate-900/60 font-sans">Knowledge Gain</span>
              </div>
              <div className="text-3xl font-medium text-rose-600 font-sans">
                {metrics?.averageGain == null ? "-" : `${metrics.averageGain > 0 ? "+" : ""}${metrics.averageGain}`}
              </div>
              <div className="text-sm font-medium text-slate-900 font-sans">
                {metrics?.averageGain != null ? "Calculated from Tests" : "Available After Post-Test"}
              </div>
            </div>
          </div>
        )}

        {/* Main Content Card */}
        <section className="flex flex-col gap-6 rounded-3xl border border-rose-50 bg-white p-5 shadow-sm">
          {/* Card Top Bar with Course info & Tabs */}
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            {/* Course Identity & Class Code */}
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-radial-[at_50%_0%] from-amber-400 to-orange-500 text-white shadow-sm">
                <LordIcon src="book" size={20} colors="primary:#ffffff,secondary:#ffffff" />
              </span>
              <div className="flex flex-col gap-0.5">
                <h2 className="text-2xl font-medium text-gray-600 font-sans">
                  {detail?.training?.courseName || detail?.training?.name || "Loading Course..."}
                </h2>
                <span className="text-sm font-medium text-zinc-950/60 font-sans">
                  Session: {dateSessionDisplay}
                </span>
              </div>

              {/* Class Code Pill */}
              {detail?.training?.classCode && (
                <div className="inline-flex items-center gap-2 rounded-full border border-blue-500 bg-blue-500/20 px-3 py-1.5">
                  <span className="text-sm font-medium text-blue-500 font-sans">Class Code:</span>
                  <span className="text-base font-medium text-blue-500 font-sans">
                    {detail.training.classCode}
                  </span>
                </div>
              )}
            </div>

            {/* Tab Switcher */}
            <div className="inline-flex items-center gap-1.5 rounded-full border border-rose-600 bg-neutral-50 p-1 self-start xl:self-auto">
              <button
                type="button"
                onClick={() => setActiveTab("attendance")}
                className={[
                  "flex h-8 items-center gap-2 rounded-full px-3 py-2 text-xs font-medium font-sans transition-all cursor-pointer",
                  activeTab === "attendance"
                    ? "bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-sm"
                    : "text-rose-600 hover:bg-rose-50",
                ].join(" ")}
              >
                <LordIcon
                  src="avatars-group"
                  size={16}
                  colors={
                    activeTab === "attendance"
                      ? "primary:#ffffff,secondary:#ffffff"
                      : "primary:#de1641,secondary:#de1641"
                  }
                />
                <span>Participant Attendance</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("test")}
                className={[
                  "flex h-8 items-center gap-2 rounded-full px-3 py-2 text-xs font-medium font-sans transition-all cursor-pointer",
                  activeTab === "test"
                    ? "bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-sm"
                    : "text-rose-600 hover:bg-rose-50",
                ].join(" ")}
              >
                <LordIcon
                  src="pen-nib"
                  size={16}
                  colors={
                    activeTab === "test"
                      ? "primary:#ffffff,secondary:#ffffff"
                      : "primary:#de1641,secondary:#de1641"
                  }
                />
                <span>Pre / Post Test</span>
              </button>
            </div>
          </div>

          {/* Table Container */}
          <div className="overflow-x-auto rounded-xl border border-[#E9E9E9]">
            {detailLoading ? (
              <div className="py-16 text-center text-sm text-zinc-500 font-sans">
                Loading class monitoring data...
              </div>
            ) : participantRows.length === 0 ? (
              <EmptyState description="No Participants Found in this Class" />
            ) : activeTab === "attendance" ? (
              /* Participant Attendance Table */
              <table className="w-full min-w-[950px] text-left text-sm font-sans">
                <thead className="border-b border-[#E9E9E9] bg-neutral-100 text-sm font-normal text-zinc-950/60">
                  <tr>
                    <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">
                      PARTICIPANT
                    </th>
                    <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">
                      ACCOUNT
                    </th>
                    {sessions.map((s) => {
                      const d = new Date(s.startsAt);
                      const dateFormatted = d
                        .toLocaleDateString("en-GB", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                          timeZone: "Asia/Jakarta",
                        })
                        .toUpperCase();
                      return (
                        <th
                          key={s.id}
                          className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase"
                        >
                          <span className="text-zinc-950/40 text-[11px] font-normal">
                            SESSION {s.sessionNumber}
                          </span>
                          <br />
                          <span className="text-zinc-950/60 text-sm font-normal">{dateFormatted}</span>
                        </th>
                      );
                    })}
                    <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">
                      EVALUATION
                    </th>
                    <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">
                      ACTION
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9E9E9]">
                  {participantRows.map((row) => (
                    <tr key={row.id} className="transition-colors hover:bg-neutral-50/50">
                      <td className="px-3.5 py-3 font-medium text-zinc-950/70">
                        <div className="flex flex-col">
                          <span>{row.name}</span>
                          {row.companyRole && (
                            <span className="text-xs text-zinc-400">{row.companyRole}</span>
                          )}
                        </div>
                      </td>
                      <td className="px-3.5 py-3 font-medium text-zinc-950/60">{row.account}</td>
                      {sessions.map((s) => {
                        const att = row.sessionAttendance.find((a) => a.sessionId === s.id);
                        const status = att?.status ?? "-";
                        const actionKey = `${row.id}:${s.id}`;
                        return (
                          <td key={s.id} className="px-3.5 py-3">
                            <div className="flex flex-col items-start gap-1.5">
                              <Badge
                                variant={
                                  status === "Present"
                                    ? "success"
                                    : status === "Late"
                                      ? "warning"
                                      : status === "Absent"
                                        ? "orange"
                                        : "neutral"
                                }
                                showDot={false}
                              >
                                {status}
                              </Badge>
                              {status === "Absent" && att?.canMarkPresent && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  disabled={attendanceActionKey !== null}
                                  className="!h-7 !px-1.5 !text-[11px] !text-rose-600 hover:!bg-rose-50"
                                  onClick={() => setPendingAttendanceCorrection({
                                    participantId: row.id,
                                    participantName: row.name,
                                    sessionId: s.id,
                                    sessionNumber: s.sessionNumber,
                                  })}
                                >
                                  {attendanceActionKey === actionKey ? "Saving..." : "Mark Present"}
                                </Button>
                              )}
                            </div>
                          </td>
                        );
                      })}
                      <td className="px-3.5 py-3">
                        <Badge
                          variant={row.evaluation === "Taken" ? "info" : "neutral"}
                          showDot
                        >
                          {row.evaluation}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3">
                        {row.evaluation === "Not Taken" ? (
                          <Button
                            variant="primary"
                            size="sm"
                            rightIcon="send"
                            onClick={() => handleSendReminder(row.name)}
                          >
                            Send Reminder
                          </Button>
                        ) : (
                          <span className="font-medium text-zinc-950/60">-</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              /* Pre / Post Test Table */
              <table className="w-full min-w-[750px] text-left text-sm font-sans">
                <thead className="border-b border-[#E9E9E9] bg-neutral-100 text-sm font-normal text-zinc-950/60">
                  <tr>
                    <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">
                      PARTICIPANT
                    </th>
                    <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">
                      ACCOUNT
                    </th>
                    <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">
                      PRE-TEST
                    </th>
                    <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">
                      POST-TEST
                    </th>
                    <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">
                      KNOWLEDGE GAIN
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9E9E9]">
                  {participantRows.map((row) => (
                    <tr key={row.id} className="transition-colors hover:bg-neutral-50/50">
                      <td className="px-3.5 py-3 font-medium text-zinc-950/70">
                        <div className="flex flex-col">
                          <span>{row.name}</span>
                          {row.companyRole && (
                            <span className="text-xs text-zinc-400">{row.companyRole}</span>
                          )}
                        </div>
                      </td>
                      <td className="px-3.5 py-3 font-medium text-zinc-950/60">{row.account}</td>
                      <td className="px-3.5 py-3 font-medium text-zinc-950/60">{row.preTest}</td>
                      <td className="px-3.5 py-3 font-medium text-zinc-950/60">{row.postTest}</td>
                      <td className="px-3.5 py-3">
                        {row.knowledgeGain !== "-" ? (
                          <Badge
                            variant={row.gainType === "high" ? "info" : "orange"}
                            showDot={false}
                          >
                            {row.knowledgeGain}
                          </Badge>
                        ) : (
                          <span className="text-zinc-400 font-medium">-</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* Attach Documentation Modal */}
        <AttachDocumentationModal
          open={attachDocOpen}
          onClose={() => setAttachDocOpen(false)}
          classNameTitle={detail?.training?.courseName || detail?.training?.name}
        />

        {/* Assess Student Modal */}
        <AssessStudentModal
          open={assessStudentOpen}
          onClose={() => setAssessStudentOpen(false)}
          students={participantRows}
          trainingId={selectedClassId}
        />

        {/* Session Plan Modal */}
        <SessionPlanModal
          open={sessionPlanOpen}
          item={currentAssignedClass}
          onClose={() => setSessionPlanOpen(false)}
          onManageTests={() => setManageTestOpen(true)}
        />

        {/* Manage Pre / Post Test Modal */}
        <ManageTestModal
          open={manageTestOpen}
          trainingId={currentAssignedClass?.id}
          onClose={() => setManageTestOpen(false)}
        />

        <Modal
          open={Boolean(pendingAttendanceCorrection)}
          onClose={() => {
            if (!attendanceActionKey) setPendingAttendanceCorrection(null);
          }}
        >
          <div className="flex items-start justify-between gap-4">
            <h2 className="text-2xl font-medium text-gray-600">Confirm Attendance</h2>
            <IconButton
              label="Close"
              size="sm"
              icon="cross"
              disabled={Boolean(attendanceActionKey)}
              onClick={() => setPendingAttendanceCorrection(null)}
            />
          </div>
          <div className="my-4 h-px bg-zinc-950/20" />
          <p className="text-sm text-zinc-950/60">
            Mark {pendingAttendanceCorrection?.participantName ?? "this Student"} as Present for
            Session {pendingAttendanceCorrection?.sessionNumber ?? ""}? This will update the
            attendance record for this session.
          </p>
          <div className="mt-6 flex items-center gap-3">
            <Button
              variant="ghost"
              disabled={Boolean(attendanceActionKey)}
              onClick={() => setPendingAttendanceCorrection(null)}
              className="min-w-0 flex-1"
            >
              No, Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!pendingAttendanceCorrection || Boolean(attendanceActionKey)}
              onClick={() => {
                if (pendingAttendanceCorrection) {
                  void handleMarkPresent(
                    pendingAttendanceCorrection.participantId,
                    pendingAttendanceCorrection.sessionId,
                  );
                }
              }}
              className="min-w-0 flex-1"
            >
              {attendanceActionKey ? "Saving..." : "Yes, Mark Present"}
            </Button>
          </div>
        </Modal>
      </div>
    </AppShell>
  );
}
