"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ROLES } from "@mis/shared-types";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { EmptyState } from "@mis/ui/empty-state";
import { LordIcon } from "@mis/ui/lord-icon";
import { StudentPortalShell } from "@/components/student-portal-shell";
import { useStudentPortalAuth } from "@/providers/student-portal-auth-provider";
import { DashboardWelcomePanel } from "@mis/ui/dashboard-welcome-panel";
import { createApiClient } from "@mis/api-client";
import { trainingTypeLabel } from "@/lib/training-type-label";

const apiRequest = createApiClient(
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://api.localhost:4000",
);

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

  const loadRunningCourse = useCallback(async () => {
    if (!keycloak.token || activeRole !== ROLES.STUDENT) {
      setLoadingCourse(false);
      return;
    }
    try {
      await keycloak.updateToken(30);
      const res = await apiRequest<{ items: any[]; summary: AttendanceOverview; profile: StudentProfile }>(
        "/api/v1/internal/attendance/me",
        keycloak.token,
        activeRole,
      );
      setOverview(res.summary);
      setStudentProfile(res.profile);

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

  const userDisplayName =
    keycloak.tokenParsed?.name ||
    keycloak.tokenParsed?.preferred_username ||
    "Student";
  const userEmail = keycloak.tokenParsed?.email || "—";

  const userInitials = useMemo(() => {
    const parts = userDisplayName.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return userDisplayName.slice(0, 2).toUpperCase();
  }, [userDisplayName]);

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
  if (activeRole === "pic") {
    return (
      <StudentPortalShell title="PIC Dashboard">
        <div className="flex w-full flex-col items-start justify-start gap-6 font-sans">
          <div className="flex w-full items-center justify-between rounded-3xl border border-rose-50 bg-white p-5 shadow-xs">
            <div className="flex max-w-2xl flex-col gap-1.5">
              <div className="flex items-center gap-3">
                <h1 className="text-3xl font-medium text-gray-600">PIC Dashboard</h1>
                <div className="px-3 py-1 bg-blue-500/20 rounded-[100px] border border-blue-500 text-blue-500 text-xs font-medium font-sans">
                  PT Hexindo Andiperkasa
                </div>
              </div>
              <p className="text-sm font-normal text-zinc-950/60">
                Welcome back, {userDisplayName}! Manage your company training accounts and review participant progress.
              </p>
            </div>
          </div>
          <DashboardWelcomePanel title={`Welcome, ${userDisplayName}!`}>
            <p className="mt-3 text-sm text-zinc-950/60">
              You are signed in to the Student Portal as Person In Charge (PIC). Manage your company training accounts, track employee progress, and review training reports.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => router.push("/training-account")}
                className="px-4 py-2 bg-radial-[at_50%_0%] from-red-400 to-rose-600 hover:to-[#F90237] text-white rounded-[100px] text-sm font-medium transition-all shadow-xs cursor-pointer"
              >
                Go to Training Account
              </button>
              <button
                type="button"
                onClick={() => router.push("/training-report")}
                className="px-4 py-2 border border-rose-600 text-rose-600 hover:bg-rose-50 rounded-[100px] text-sm font-medium transition-all cursor-pointer"
              >
                View Training Reports
              </button>
            </div>
          </DashboardWelcomePanel>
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
          <div className="flex flex-col gap-4 rounded-3xl border border-rose-50 bg-white p-6 shadow-xs">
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

          {/* Right: My Profile */}
          <div className="flex flex-col gap-4 rounded-3xl border border-rose-50 bg-white p-6 shadow-xs">
            <div className="flex items-center gap-2">
              <LordIcon
                src="avatar-circle"
                size={20}
                trigger="hover"
                colors="primary:#4b5563,secondary:#9ca3af"
              />
              <h2 className="text-base font-medium text-slate-900">
                My Profile
              </h2>
            </div>
            <div className="h-px w-full bg-zinc-950/10" />

            {/* Inner Details Box */}
            <div className="flex flex-1 flex-col justify-between gap-4 rounded-xl border border-rose-50 bg-neutral-50 p-4">
              <div className="flex flex-col gap-4">
                {/* User Info Header */}
                <div className="flex items-center gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-radial-[at_50%_0%] from-red-400 to-orange-600 text-base font-medium text-white">
                    {userInitials}
                  </div>
                  <div className="flex flex-1 min-w-0 flex-col gap-0.5">
                    <h3 className="truncate text-2xl font-medium text-gray-600">
                      {userDisplayName}
                    </h3>
                    <span className="truncate text-base font-normal text-zinc-950/60">
                      {userEmail}
                    </span>
                  </div>
                  <Badge variant="success" showDot>
                    Active
                  </Badge>
                </div>

                <div className="h-px w-full bg-zinc-950/10" />

                {/* Profile Meta Rows */}
                <div className="flex flex-col gap-3">
                  <div className="flex items-start gap-4">
                    <div className="flex w-28 shrink-0 items-center gap-2 text-zinc-950/60">
                      <LordIcon
                        src="building"
                        size={18}
                        colors="primary:#71717a"
                      />
                      <span className="text-base font-normal">Account</span>
                    </div>
                    <div className="flex-1 text-base font-medium text-gray-600">
                      {studentProfile?.accountName || "—"}
                    </div>
                  </div>

                  <div className="flex items-start gap-4">
                    <div className="flex w-28 shrink-0 items-center gap-2 text-zinc-950/60">
                      <LordIcon
                        src="briefcase"
                        size={18}
                        colors="primary:#71717a"
                      />
                      <span className="text-base font-normal">Role</span>
                    </div>
                    <div className="flex-1 text-base font-medium text-gray-600">
                      {studentProfile?.companyRole || "—"}
                    </div>
                  </div>

                  <div className="flex items-start gap-4">
                    <div className="flex w-28 shrink-0 items-center gap-2 text-zinc-950/60">
                      <LordIcon
                        src="clock"
                        size={18}
                        colors="primary:#71717a"
                      />
                      <span className="text-base font-normal">Last Login</span>
                    </div>
                    <div className="flex-1 text-base text-gray-600">
                      <span className="font-medium">
                        {loginActivityInfo.dateFormatted},{" "}
                      </span>
                      <span className="font-normal">
                        {loginActivityInfo.timeFormatted} WIB
                      </span>
                    </div>
                  </div>
                </div>

                <div className="h-px w-full bg-zinc-950/10" />

                <div className="flex w-full justify-center text-center text-base font-normal text-zinc-950/60">
                  {profileCreatedDate ? `Created on ${profileCreatedDate}` : "Account creation date unavailable"}
                </div>
              </div>

              {/* Password Action */}
              <Button
                variant="ghost"
                fullWidth
                rightIcon="arrow-right"
                className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                onClick={() => router.push("/my-profile")}
              >
                Change My Password
              </Button>
            </div>
          </div>
        </div>

        {/* 4. Bottom Row: My Activity */}
        <div className="order-4 flex w-full flex-col gap-6 rounded-3xl border border-rose-50 bg-white p-5 shadow-xs">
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

          <div className="flex items-stretch gap-4">
            {/* Timeline Track with Dots */}
            <div className="flex flex-col items-center pt-4">
              <div className="size-3 shrink-0 rounded-full bg-radial-[at_50%_0%] from-red-400 to-rose-600" />
              <div className="my-1 min-h-[48px] w-0.5 flex-1 rounded-full bg-gradient-to-b from-rose-500 to-rose-300" />
              <div className="mb-4 size-3 shrink-0 rounded-full bg-radial-[at_50%_0%] from-red-400 to-rose-600 outline outline-1 outline-red-500" />
            </div>

            {/* Activity Entries */}
            <div className="flex flex-1 flex-col gap-3">
              {activities.map((act) => (
                <div
                  key={act.id}
                  className="flex flex-col gap-0.5 rounded-xl border border-rose-50 bg-neutral-50 p-3"
                >
                  <div className="text-base font-medium text-gray-600">
                    {act.title}
                  </div>
                  <div className="text-sm font-normal text-zinc-950/60">
                    {act.detail}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </StudentPortalShell>
  );
}
