"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ROLES } from "@mis/shared-types";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { EmptyState } from "@mis/ui/empty-state";
import { IconButton } from "@mis/ui/icon-button";
import { LordIcon, type LordIconName } from "@mis/ui/lord-icon";
import { Modal } from "@mis/ui/modal";
import { StudentPortalShell } from "@/components/student-portal-shell";
import { useStudentPortalAuth } from "@/providers/student-portal-auth-provider";
import { DashboardWelcomePanel } from "@mis/ui/dashboard-welcome-panel";
import { createApiClient } from "@mis/api-client";
import { trainingTypeLabel } from "@/lib/training-type-label";
import { DataTable, type DataTableColumn } from "@mis/ui/data-table";

const apiRequest = createApiClient(
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://api.localhost:4000",
);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export type RunningCourseData = {
  courseName: string;
  trainerName: string;
  classType: string;
  allSession: string;
  room: string;
  progressPercent: number;
  progressText: string;
};

type AttendanceOverview = { finishedCourses: number; certificates: number; attendedSessions: number; totalSessions: number };
type StudentProfile = { accountName: string | null; companyRole: string | null; createdAt: string | null };
type LatestCertificateCourse = {
  id: string;
  courseName: string;
  category: string;
  trainer: string;
  sessionCount: number;
  sessionDates: string;
  type: "Public" | "Private" | "In-House";
  attendance: string;
  trainingHours: number | null;
  status: "Running" | "Not Pass" | "Finished";
  evaluationSubmitted: boolean;
  certificate: { id: string; serialNumber: string; date: string | null } | null;
};
type CertificateDocument = { fileName: string; url: string };
type PicRow = { id: string; participantName: string; courseName: string; classType: string; dateSession: string; attendance: string; evaluation: string; certificate: string };

function formatJakartaDate(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });
}

export default function DashboardPage() {
  const router = useRouter();
  const { keycloak, activeRole } = useStudentPortalAuth();

  const [runningCourse, setRunningCourse] =
    useState<RunningCourseData | null>(null);
  const [loadingCourse, setLoadingCourse] = useState(true);
  const [overview, setOverview] = useState<AttendanceOverview | null>(null);
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(null);
  const [finishedCourses, setFinishedCourses] = useState<LatestCertificateCourse[]>([]);
  const [selectedCertCourse, setSelectedCertCourse] = useState<LatestCertificateCourse | null>(null);
  const [certificateDocument, setCertificateDocument] = useState<CertificateDocument | null>(null);
  const [certificateLoading, setCertificateLoading] = useState(false);
  const [certificateError, setCertificateError] = useState("");
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [picAccount, setPicAccount] = useState<string | null>(null);
  const [picRows, setPicRows] = useState<PicRow[]>([]);
  const [picLoading, setPicLoading] = useState(false);

  const loadRunningCourse = useCallback(async () => {
    if (!keycloak.token || activeRole !== ROLES.STUDENT) {
      setLoadingCourse(false);
      return;
    }
    try {
      await keycloak.updateToken(30);
      const [res, historyRes] = await Promise.all([
        apiRequest<{ items: any[]; summary: AttendanceOverview; profile: StudentProfile }>(
          "/api/v1/internal/attendance/me",
          keycloak.token,
          activeRole,
        ),
        apiRequest<{ items: LatestCertificateCourse[] }>(
          "/api/v1/internal/course-history/me",
          keycloak.token,
          activeRole,
        ),
      ]);
      setOverview(res.summary);
      setStudentProfile(res.profile);
      setFinishedCourses(
        (historyRes.items || []).filter((item) => item.status === "Finished" && item.certificate?.id),
      );

      const ongoing =
        (res.items || []).find((t: any) => t.status === "ONGOING") ||
        (res.items || []).find((t: any) => t.status === "SCHEDULED");

      if (!ongoing || !ongoing.sessions || ongoing.sessions.length === 0) {
        setRunningCourse(null);
        setLoadingCourse(false);
        return;
      }

      // Show all session dates individually without using "-"
      const allSessionFormatted = ongoing.sessions
        .map((s: any) =>
          new Date(s.startsAt).toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric",
            timeZone: "Asia/Jakarta",
          }),
        )
        .join(", ");

      const completedSessions = ongoing.sessions.filter(
        (s: any) => s.status === "PRESENT",
      ).length;
      const totalSessions = ongoing.sessions.length;
      const progressPercent =
        totalSessions > 0
          ? Math.round((completedSessions / totalSessions) * 100)
          : 0;
      const progressText = `${completedSessions} of ${totalSessions} sessions completed (${progressPercent}%)`;

      const now = Date.now();
      const currentSession = ongoing.sessions.find((s: any) => new Date(s.startsAt).getTime() <= now && now < new Date(s.endsAt).getTime())
        ?? ongoing.sessions.find((s: any) => new Date(s.startsAt).getTime() > now)
        ?? ongoing.sessions[ongoing.sessions.length - 1];

      setRunningCourse({
        courseName: ongoing.name || ongoing.courseName,
        trainerName: currentSession?.trainerName || ongoing.trainerName || "—",
        classType: trainingTypeLabel(ongoing.trainingType),
        allSession: allSessionFormatted,
        room: currentSession?.roomName || ongoing.roomName || "—",
        progressPercent,
        progressText,
      });
    } catch (err) {
      console.warn("Failed to load dashboard course:", err instanceof Error ? err.message : err);
    } finally {
      setLoadingCourse(false);
    }
  }, [keycloak, activeRole]);

  useEffect(() => {
    void loadRunningCourse();
  }, [loadRunningCourse]);

  useEffect(() => {
    if (activeRole === ROLES.PIC) router.replace("/pic-dashboard");
  }, [activeRole, router]);

  useEffect(() => {
    if (activeRole !== ROLES.PIC || !keycloak.token) return;
    let cancelled = false;
    setPicLoading(true);
    void (async () => {
      try {
        await keycloak.updateToken(30);
        const result = await apiRequest<{ accountName: string | null; items: Array<{ id: string; participantName: string; courseName: string; classType: string; sessions: Array<{ startsAt: string }>; attendancePresent: number; attendanceTotal: number; evaluation: string; certificate: string }> }>("/api/v1/external/me/training-account", keycloak.token!, ROLES.PIC);
        if (!cancelled) {
          setPicAccount(result.accountName);
          setPicRows(result.items.map(row => ({ id: row.id, participantName: row.participantName, courseName: row.courseName, classType: row.classType, dateSession: row.sessions.map(session => new Date(session.startsAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" })).join(", "), attendance: `${row.attendancePresent}/${row.attendanceTotal}`, evaluation: row.evaluation, certificate: row.certificate })));
        }
      } catch (error) { console.error("Could not load PIC dashboard", error); }
      finally { if (!cancelled) setPicLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [activeRole, keycloak]);

  useEffect(() => () => {
    if (certificateDocument?.url) URL.revokeObjectURL(certificateDocument.url);
  }, [certificateDocument?.url]);

  const handleViewCertificate = async (course: LatestCertificateCourse) => {
    if (!course.certificate?.id || !keycloak.token || !activeRole) return;
    setSelectedCertCourse(course);
    setCertificateDocument(null);
    setCertificateError("");
    setDownloadSuccess(false);
    setCertificateLoading(true);
    try {
      await keycloak.updateToken(30);
      const document = await apiRequest<{ fileName: string; contentBase64: string }>(
        `/api/v1/internal/certificates/me/${course.certificate.id}/document`,
        keycloak.token,
        activeRole,
      );
      const bytes = Uint8Array.from(atob(document.contentBase64), (character) => character.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
      setCertificateDocument({ fileName: document.fileName, url });
    } catch (error) {
      setCertificateError(error instanceof Error ? error.message : "Unable to load certificate.");
    } finally {
      setCertificateLoading(false);
    }
  };

  const closeCertificate = () => {
    setSelectedCertCourse(null);
    setCertificateDocument(null);
    setCertificateError("");
    setDownloadSuccess(false);
  };

  const handleDownloadCertificate = () => {
    if (!certificateDocument) return;
    const link = document.createElement("a");
    link.href = certificateDocument.url;
    link.download = certificateDocument.fileName;
    link.click();
    setDownloadSuccess(true);
    setTimeout(() => {
      setDownloadSuccess(false);
    }, 2500);
  };

  const userDisplayName =
    keycloak.tokenParsed?.name ||
    keycloak.tokenParsed?.preferred_username ||
    "Student";

  // Format dynamic login timestamp from Keycloak auth_time or current time
  const loginActivityInfo = useMemo(() => {
    const rawTime = keycloak.tokenParsed?.auth_time
      ? keycloak.tokenParsed.auth_time * 1000
      : Date.now();
    const d = new Date(rawTime);
    const dateFormatted = d.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Jakarta",
    });
    const timeFormatted = d.toLocaleTimeString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "Asia/Jakarta",
    });
    return {
      dateFormatted,
      timeFormatted,
      fullActivityText: `${dateFormatted}, ${timeFormatted} WIB , Web session`,
    };
  }, [keycloak.tokenParsed]);

  const profileCreatedDate = formatJakartaDate(studentProfile?.createdAt);
  const attendancePercent = overview?.totalSessions
    ? Math.round((overview.attendedSessions / overview.totalSessions) * 100)
    : 0;

  // Show recorded account creation only when its actual date is available.
  const activities = useMemo(
    () => [
      {
        id: "login",
        title: "Login to Student Portal",
        detail: loginActivityInfo.fullActivityText,
      },
      ...(profileCreatedDate ? [{
        id: "account-created",
        title: "Portal account created",
        detail: profileCreatedDate,
      }] : []),
    ],
    [loginActivityInfo.fullActivityText, profileCreatedDate],
  );

  // If user is logged in as PIC, render PIC view
  if (activeRole === "pic") return null;
  if (false) {
    const running = picRows.filter(row => !row.dateSession || row.certificate !== "Issued").length;
    const finished = picRows.filter(row => row.certificate === "Issued").length;
    const notEvaluated = picRows.filter(row => row.evaluation === "Not Filled");
    const months = Array.from({ length: 12 }, (_, month) => picRows.filter(row => row.dateSession && new Date(row.dateSession.split(",")[0]).getMonth() === month).length);
    const columns: DataTableColumn<PicRow>[] = [
      { key: "participant", header: "PARTICIPANT", render: row => row.participantName },
      { key: "course", header: "COURSE", render: row => row.courseName },
      { key: "type", header: "CLASS TYPE", render: row => <Badge variant={row.classType === "Public" ? "warning" : "info"} showDot>{row.classType}</Badge> },
      { key: "dates", header: "DATE SESSION", render: row => row.dateSession || "-" },
      { key: "attendance", header: "ATTENDANCE", render: row => row.attendance },
      { key: "evaluation", header: "EVALUATION", render: row => <Badge variant={row.evaluation === "Filled" ? "success" : "neutral"} showDot>{row.evaluation}</Badge> },
      { key: "certificate", header: "CERTIFICATE", render: row => row.certificate },
      { key: "action", header: "ACTION", render: () => <IconButton icon="eye" label="View" onClick={() => router.push("/training-account")} /> },
    ];
    return (
      <StudentPortalShell title="PIC Dashboard">
        <div className="flex flex-col gap-6 font-sans">
          <section className="rounded-3xl border border-rose-50 bg-white p-5"><div className="flex items-center gap-3"><h1 className="text-3xl font-medium text-gray-600">PIC Dashboard</h1><Badge variant="info">{picAccount ?? "My Account"}</Badge></div><p className="mt-1 text-sm text-zinc-600">Monitor trainings and track participant progress effortlessly in one place.</p></section>
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">{[["Signed Participant",picRows.length,"Under My Account","people"],["Running Class",running,"Under My Account","bookmark"],["Finished Class",finished,`On ${new Date().getFullYear()}`,"badge-check"],["Average Satisfaction","-","From evaluations","star"]].map(([label,value,note,icon])=><article key={String(label)} className="rounded-3xl border border-rose-500 bg-white p-4"><div className="flex items-center gap-2 text-sm text-slate-600"><LordIcon src={icon as LordIconName} size={18}/>{label}</div><div className="mt-1 text-3xl text-rose-600">{picLoading?"—":value}</div><p className="text-sm">{note}</p></article>)}</section>
          <section className="grid gap-4 xl:grid-cols-[1.65fr_.8fr]"><article className="rounded-3xl border border-rose-50 bg-white p-5"><h2 className="mb-4 font-medium">Monthly Training Participant</h2><div className="flex h-64 items-end justify-around border-b border-zinc-100">{months.map((value,index)=><div key={index} className="flex h-full flex-1 flex-col items-center justify-end gap-2"><div className="w-7 rounded-t-md bg-rose-300" style={{height:`${Math.max(value*12,3)}%`}}/><span className="text-xs text-zinc-400">{MONTHS[index]}</span></div>)}</div></article><article className="rounded-3xl border border-rose-50 bg-white p-5"><h2 className="mb-3 border-b pb-3 font-medium">Needs Action</h2>{notEvaluated.length?notEvaluated.slice(0,4).map(row=><div key={row.id} className="mb-2 rounded-2xl border border-rose-100 bg-rose-50/30 p-3"><p className="text-sm text-rose-600">Has not Taken Evaluation</p><p className="text-xs text-zinc-500">{row.participantName} · {row.courseName}</p><Button size="sm" className="mt-2 w-full" onClick={()=>router.push("/training-account")}>View Training Account</Button></div>):<p className="text-sm text-zinc-500">No action needed.</p>}</article></section>
          <section className="rounded-3xl border border-rose-50 bg-white p-5"><div className="mb-4 flex items-center justify-between"><h2 className="font-medium">Training Under My Account</h2><Button size="sm" onClick={()=>router.push("/training-account")}>View Training Account</Button></div><DataTable columns={columns} rows={picRows.slice(0,8)} getRowKey={row=>row.id} caption="Training under my account" emptyMessage={picLoading?"Loading training…":"No training found."}/></section>
        </div>
      </StudentPortalShell>
    );
  }

  return (
    <StudentPortalShell title="Student Dashboard">
      <div className="flex w-full flex-col items-start justify-start gap-6 font-sans">
        {/* 1. Header Card */}
        <div className="order-1 flex w-full items-center justify-between rounded-3xl border border-rose-50 bg-white p-5 shadow-xs">
          <div className="flex max-w-2xl flex-col gap-1.5">
            <h1 className="text-3xl font-medium text-gray-600">
              Student Dashboard
            </h1>
            <p className="text-sm font-normal text-zinc-950/60">
              Everything you need for your learning is right here. Get a clear
              snapshot of your progress and easily track your entire training
              journey.
            </p>
          </div>
        </div>

        {/* 2. Top Stats Row (3 Cards) */}
        <div className="order-2 grid w-full grid-cols-1 gap-4 md:grid-cols-3">
          {/* Card 1: Course Finished */}
          <div className="flex h-28 flex-col items-start justify-start gap-1 rounded-3xl border border-rose-600 bg-white p-4">
            <div className="flex w-full items-center gap-1.5">
              <LordIcon
                src="book"
                size={18}
                colors="primary:#0f172a,secondary:#475569"
              />
              <span className="text-sm font-medium text-slate-900/60">
                Course Finished
              </span>
            </div>
            <div className="text-3xl font-medium text-rose-600">{overview?.finishedCourses ?? "—"}</div>
            <div className="text-sm font-medium text-gray-600">
              Completed trainings
            </div>
          </div>

          {/* Card 2: Certificate */}
          <div className="flex h-28 flex-col items-start justify-start gap-1 rounded-3xl border border-rose-600 bg-white p-4">
            <div className="flex w-full items-center gap-1.5">
              <LordIcon
                src="badge-check"
                size={18}
                colors="primary:#0f172a,secondary:#475569"
              />
              <span className="text-sm font-medium text-slate-900/60">
                Certificate
              </span>
            </div>
            <div className="text-3xl font-medium text-rose-600">{overview?.certificates ?? "—"}</div>
            <div className="text-sm font-medium text-gray-600">
              Ready to Download
            </div>
          </div>

          {/* Card 3: Attendance Average */}
          <div className="flex h-28 flex-col items-start justify-start gap-1 rounded-3xl border border-rose-600 bg-white p-4">
            <div className="flex w-full items-center gap-1.5">
              <LordIcon
                src="calendar-check"
                size={18}
                colors="primary:#0f172a,secondary:#475569"
              />
              <span className="text-sm font-medium text-slate-900/60">
                Attendance Average
              </span>
            </div>
            <div className="text-3xl font-medium text-rose-600">{overview ? `${attendancePercent}%` : "—"}</div>
            <div className="text-sm font-medium text-gray-600">
              {overview ? `${overview.attendedSessions} from ${overview.totalSessions} sessions` : "Attendance unavailable"}
            </div>
          </div>
        </div>

        {/* 3. Middle Row: My Running Course & My Profile */}
        <div className="order-3 grid w-full grid-cols-1 items-stretch gap-6 lg:grid-cols-2">
          {/* Left: My Running Course */}
          <div className="self-start flex flex-col gap-4 rounded-3xl border border-rose-50 bg-white p-6 shadow-xs">
            <div className="flex items-center gap-2">
              <LordIcon
                src="book"
                size={20}
                trigger="hover"
                colors="primary:#4b5563,secondary:#9ca3af"
              />
              <h2 className="text-base font-medium text-slate-900">
                My Running Course
              </h2>
            </div>
            <div className="h-px w-full bg-zinc-950/10" />

            {loadingCourse ? (
              <div className="flex min-h-[340px] items-center justify-center text-sm text-zinc-500">
                Loading running course...
              </div>
            ) : runningCourse ? (
              /* Active Course Layout (retained when class exists) */
              <div className="flex flex-col gap-4 rounded-xl border border-rose-50 bg-neutral-50 p-4">
                <div className="flex items-center gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-radial-[at_50%_0%] from-red-400 to-orange-600">
                    <LordIcon
                      src="book"
                      size={20}
                      colors="primary:#ffffff,secondary:#ffffff"
                    />
                  </div>
                  <div className="flex flex-1 min-w-0 flex-col gap-0.5">
                    <h3 className="truncate text-base font-medium text-gray-600">
                      {runningCourse.courseName}
                    </h3>
                    <span className="truncate text-sm font-normal text-rose-600">
                      {runningCourse.trainerName}
                    </span>
                  </div>
                  <Badge variant="warning" showDot>
                    {runningCourse.classType}
                  </Badge>
                </div>

                <div className="h-px w-full bg-zinc-950/10" />

                <div className="flex flex-col gap-3">
                  <div className="flex items-start gap-4">
                    <div className="flex w-36 shrink-0 items-center gap-2 text-zinc-950/60">
                      <LordIcon
                        src="calendar-dots"
                        size={18}
                        colors="primary:#71717a"
                      />
                      <span className="text-base font-normal">All Session</span>
                    </div>
                    <div className="flex-1 text-base font-medium text-gray-600">
                      {runningCourse.allSession}
                    </div>
                  </div>

                  <div className="flex items-start gap-4">
                    <div className="flex w-36 shrink-0 items-center gap-2 text-zinc-950/60">
                      <LordIcon
                        src="avatar"
                        size={18}
                        colors="primary:#71717a"
                      />
                      <span className="text-base font-normal">Trainer</span>
                    </div>
                    <div className="flex-1 text-base font-medium text-gray-600">
                      {runningCourse.trainerName}
                    </div>
                  </div>

                  <div className="flex items-start gap-4">
                    <div className="flex w-36 shrink-0 items-center gap-2 text-zinc-950/60">
                      <LordIcon
                        src="pushpin"
                        size={18}
                        colors="primary:#71717a"
                      />
                      <span className="text-base font-normal">Room</span>
                    </div>
                    <div className="flex-1 text-base font-medium text-gray-600">
                      {runningCourse.room}
                    </div>
                  </div>
                </div>

                <div className="h-px w-full bg-zinc-950/10" />

                <div className="flex flex-col gap-2">
                  <div className="relative h-2 w-full overflow-hidden rounded-full bg-gray-200">
                    <div
                      className="h-full rounded-full bg-rose-600"
                      style={{ width: `${runningCourse.progressPercent}%` }}
                    />
                  </div>
                  <p className="text-base font-normal text-zinc-950/60">
                    {runningCourse.progressText}
                  </p>
                </div>

                <div className="flex flex-col items-center gap-3 sm:flex-row">
                  <Button
                    variant="primary"
                    fullWidth
                    leftIcon="calendar-check"
                    className="flex-1"
                    onClick={() => router.push("/attendance")}
                  >
                    Check-in Today
                  </Button>
                  <Button
                    variant="ghost"
                    fullWidth
                    leftIcon="desktop-alt"
                    className="flex-1"
                    onClick={() => router.push("/remote-lab")}
                  >
                    Open Remote Lab
                  </Button>
                </div>
              </div>
            ) : (
              /* Empty State when there is no running class */
              <EmptyState
                icon="bookshelf"
                iconSize={64}
                description="There is no class running"
                className="flex-1 min-h-[340px] rounded-xl border border-rose-50 bg-neutral-50"
              />
            )}
          </div>

          {/* Right: certificates ready to download and activity */}
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-4 rounded-3xl border border-rose-50 bg-white p-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <LordIcon
                    src="certificate"
                    size={20}
                    trigger="hover"
                    colors="primary:#4b5563,secondary:#9ca3af"
                  />
                  <h2 className="text-base font-medium text-slate-900">
                    Certificates Ready
                  </h2>
                  {!loadingCourse && finishedCourses.length > 0 && (
                    <Badge variant="info" showDot={false}>{finishedCourses.length}</Badge>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  rightIcon="arrow-right"
                  onClick={() => router.push("/course-history")}
                >
                  View All
                </Button>
              </div>
              <div className="h-px w-full bg-zinc-950/10" />

              {loadingCourse ? (
                <div className="flex min-h-24 items-center justify-center rounded-xl border border-rose-50 bg-neutral-50 text-sm text-zinc-950/60">
                  Loading certificates...
                </div>
              ) : finishedCourses.length === 0 ? (
                <EmptyState
                  icon="certificate"
                  iconSize={40}
                  description="No certificates ready to download"
                  className="min-h-28 rounded-xl border border-rose-50 bg-neutral-50"
                />
              ) : (
                <div className="max-h-[300px] space-y-3 overflow-y-auto pr-1">
                  {finishedCourses.map((course) => (
                    <div key={course.id} className="flex items-center gap-3 rounded-xl border border-rose-50 bg-neutral-50 p-3">
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                        <LordIcon src="certificate" size={18} colors="primary:#de1641,secondary:#de1641" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-gray-700">{course.courseName}</p>
                        <p className="truncate text-xs text-zinc-500">
                          {course.certificate?.serialNumber || course.sessionDates}
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        leftIcon="download"
                        className="shrink-0"
                        onClick={() => void handleViewCertificate(course)}
                      >
                        View Certificate
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

          {/* My Activity */}
          <div className="flex flex-col gap-4 rounded-3xl border border-rose-50 bg-white p-6 shadow-xs">
            <div className="flex items-center gap-2">
              <LordIcon
                src="clock"
                size={20}
                trigger="hover"
                colors="primary:#4b5563,secondary:#9ca3af"
              />
              <h2 className="text-base font-medium text-slate-900">
                My Activity
              </h2>
            </div>
            <div className="h-px w-full bg-zinc-950/10" />

            <div className="flex flex-1 flex-col">
              {activities.map((act, index) => {
                const isCurrent = index === 0;
                const isLast = index === activities.length - 1;
                return (
                  <div key={act.id} className="flex items-stretch gap-4">
                    {/* Timeline Track with Dot per Activity */}
                    <div className="flex w-3 shrink-0 flex-col items-center">
                      <div
                        className={
                          index === 0
                            ? "h-5 w-0.5 shrink-0"
                            : index === 1
                              ? "h-5 w-0.5 shrink-0 bg-gradient-to-b from-rose-300 to-zinc-300"
                              : "h-5 w-0.5 shrink-0 bg-zinc-300"
                        }
                      />
                      <div
                        className={
                          isCurrent
                            ? "size-3 shrink-0 rounded-full bg-radial-[at_50%_0%] from-red-400 to-rose-600"
                            : "size-3 shrink-0 rounded-full bg-zinc-300"
                        }
                      />
                      {!isLast && (
                        <div
                          className={
                            isCurrent
                              ? "w-0.5 flex-1 bg-gradient-to-b from-rose-500 to-rose-300"
                              : "w-0.5 flex-1 bg-zinc-300"
                          }
                        />
                      )}
                    </div>

                    {/* Activity Card */}
                    <div className={`flex-1 ${isLast ? "" : "pb-3"}`}>
                      <div
                        className={
                          isCurrent
                            ? "flex flex-col gap-0.5 rounded-xl border border-rose-50 bg-neutral-50 p-3"
                            : "flex flex-col gap-0.5 rounded-xl border border-zinc-200/70 bg-neutral-50/60 p-3"
                        }
                      >
                        <div
                          className={
                            isCurrent
                              ? "text-base font-medium text-rose-600"
                              : "text-base font-medium text-zinc-400"
                          }
                        >
                          {act.title}
                        </div>
                        <div
                          className={
                            isCurrent
                              ? "text-xs font-normal text-zinc-950/60"
                              : "text-xs font-normal text-zinc-400"
                          }
                        >
                          {act.detail}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          </div>
        </div>

      </div>

      <Modal
        open={Boolean(selectedCertCourse)}
        onClose={closeCertificate}
        className="max-w-[720px] p-6"
      >
        <div className="flex flex-col gap-6 font-sans">
          <div className="flex items-center justify-between border-b border-rose-50 pb-4">
            <div className="flex items-center gap-3">
              <LordIcon
                src="certificate"
                size={24}
                colors="primary:#de1641,secondary:#de1641"
              />
              <h3 className="text-rose-600 text-lg font-medium font-sans">
                Course Certificate
              </h3>
            </div>
            <IconButton
              label="Close"
              icon="cross"
              onClick={closeCertificate}
            />
          </div>

          <div className="rounded-2xl border border-rose-100 bg-neutral-50 p-4">
            <div className="mb-3 flex items-center justify-between gap-4 text-sm">
              <div className="flex flex-col">
                <span className="font-medium text-gray-700">{selectedCertCourse?.courseName}</span>
                <span className="text-xs text-zinc-500">{selectedCertCourse?.certificate?.serialNumber}</span>
              </div>
              <span className="text-zinc-500">
                {selectedCertCourse?.certificate?.date
                  ? `Issued ${new Date(selectedCertCourse.certificate.date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" })}`
                  : ""}
              </span>
            </div>
            {certificateLoading && <div className="flex h-[455px] items-center justify-center text-sm text-zinc-500">Loading certificate...</div>}
            {certificateError && <div className="flex h-[455px] items-center justify-center text-sm text-rose-600" role="alert">{certificateError}</div>}
            {certificateDocument && <iframe title="Course certificate preview" src={certificateDocument.url} className="h-[455px] w-full rounded-lg border border-gray-200 bg-white" />}
          </div>

          {downloadSuccess && (
            <div className="p-3 bg-green-500/10 border border-green-500/30 rounded-xl flex items-center gap-2 text-green-700 text-xs font-sans">
              <LordIcon
                src="flat-check-circle"
                size={18}
                colors="primary:#16a34a,secondary:#16a34a"
              />
              <span>Certificate downloaded successfully as PDF!</span>
            </div>
          )}

          <div className="flex justify-end items-center gap-3 pt-2">
            <Button variant="gray" onClick={closeCertificate}>
              Close
            </Button>
            <Button
              variant="primary"
              leftIcon="download"
              onClick={handleDownloadCertificate}
            >
              Download PDF
            </Button>
          </div>
        </div>
      </Modal>
    </StudentPortalShell>
  );
}
