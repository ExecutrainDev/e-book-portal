"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { EmptyState } from "@mis/ui/empty-state";
import { IconButton } from "@mis/ui/icon-button";
import { InfoBox } from "@mis/ui/info-box";
import { LordIcon } from "@mis/ui/lord-icon";
import { Modal } from "@mis/ui/modal";
import { StudentPortalShell } from "@/components/student-portal-shell";
import { useStudentPortalAuth } from "@/providers/student-portal-auth-provider";
import { createApiClient } from "@mis/api-client";

const apiRequest = createApiClient(
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://api.localhost:4000",
);

type AttendanceState = "not_started" | "open" | "checked_in" | "closed";

type RunningCourse = {
  courseName: string;
  trainerName: string;
  classType: string;
  todaysSession: string;
  todaysSessionTime: string;
  allSession: string;
  room: string;
  totalSessionHours: number;
  totalPlannedHours: number;
  finishedSessionsCount: number;
  totalSessionsCount: number;
};

type SessionItem = {
  number: number;
  date: string;
  time: string;
  status: "Present" | "Absent" | "Waiting";
};

type BackendSession = {
  id: string;
  number: number;
  startsAt: string;
  endsAt: string;
  status: "PRESENT" | "ABSENT" | "WAITING";
  checkInAt: string | null;
};

type BackendTraining = {
  trainingId: string;
  name: string;
  courseName: string;
  year: number;
  trainingType: string;
  status: string;
  sessions: BackendSession[];
};

export default function AttendancePage() {
  const { keycloak, activeRole } = useStudentPortalAuth();

  const [loading, setLoading] = useState(true);
  const [runningCourse, setRunningCourse] = useState<RunningCourse | null>(null);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>("");
  const [sessionStartTimeStr, setSessionStartTimeStr] = useState("07:30");
  const [sessionEndTimeStr, setSessionEndTimeStr] = useState("16:30");

  // Attendance State:
  // "not_started" -> Session is not started yet (disabled button)
  // "open"        -> Session open (active button opens check-in modal)
  // "checked_in"  -> You have check-in (green checkmark, confirmation text)
  // "closed"      -> Sessions closed (red cross, closed text)
  const [attendanceState, setAttendanceState] =
    useState<AttendanceState>("not_started");

  // Check-in modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [codeDigits, setCodeDigits] = useState<string[]>(["", "", "", ""]);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState("");
  const [userCheckInTime, setUserCheckInTime] = useState("07:30");

  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  const loadAttendance = useCallback(async () => {
    if (!keycloak.token || !activeRole) return;
    try {
      await keycloak.updateToken(30);
      const res = await apiRequest<{ items: BackendTraining[] }>(
        "/api/v1/internal/attendance/me",
        keycloak.token,
        activeRole,
      );

      const ongoing =
        (res.items || []).find((t) => t.status === "ONGOING") ||
        (res.items || [])[0];

      if (!ongoing || !ongoing.sessions || ongoing.sessions.length === 0) {
        setRunningCourse(null);
        setSessions([]);
        setLoading(false);
        return;
      }

      // Show all individual session dates without using "-", reflecting This Course Sessions (e.g., "10 Nov 2026, 11 Nov 2026, 12 Nov 2026")
      const allSessionFormatted = ongoing.sessions
        .map((s) =>
          new Date(s.startsAt).toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric",
            timeZone: "Asia/Jakarta",
          }),
        )
        .join(", ");

      // Find today's session (or latest session if today isn't matched)
      const now = new Date();
      const todayDateStr = now.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      });

      const todaySession =
        ongoing.sessions.find((s) => {
          const d = new Date(s.startsAt);
          return (
            d.toLocaleDateString("en-GB", {
              day: "numeric",
              month: "short",
              year: "numeric",
              timeZone: "Asia/Jakarta",
            }) === todayDateStr
          );
        }) || ongoing.sessions[ongoing.sessions.length - 1];

      setActiveSessionId(todaySession.id);

      const sStart = new Date(todaySession.startsAt).toLocaleTimeString(
        "en-GB",
        {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
          timeZone: "Asia/Jakarta",
        },
      );
      const sEnd = new Date(todaySession.endsAt).toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "Asia/Jakarta",
      });
      setSessionStartTimeStr(sStart);
      setSessionEndTimeStr(sEnd);

      // Calculate dynamic Total Session Hours
      const nowMs = now.getTime();
      let totalPlannedHours = 0;
      let completedHours = 0;
      let finishedSessionsCount = 0;

      ongoing.sessions.forEach((s) => {
        const start = new Date(s.startsAt).getTime();
        const end = new Date(s.endsAt).getTime();
        const hours = !isNaN(start) && !isNaN(end) && end > start ? (end - start) / (1000 * 60 * 60) : 0;
        const roundedHours = Math.round(hours * 10) / 10;
        totalPlannedHours += roundedHours;
        const isFinished = ongoing.status === "COMPLETED" || (!isNaN(end) && end <= nowMs);
        if (isFinished) {
          completedHours += roundedHours;
          finishedSessionsCount += 1;
        }
      });

      setRunningCourse({
        courseName: ongoing.courseName || ongoing.name,
        trainerName: "Sarah Jenkins",
        classType:
          ongoing.trainingType === "PRIVATE" ? "Private Class" : "Public Class",
        todaysSession: `Session ${todaySession.number}`,
        todaysSessionTime: `${sStart} - ${sEnd} WIB`,
        allSession: allSessionFormatted,
        room: "Demo Room",
        totalSessionHours: Math.round(completedHours * 10) / 10,
        totalPlannedHours: Math.round(totalPlannedHours * 10) / 10,
        finishedSessionsCount,
        totalSessionsCount: ongoing.sessions.length,
      });

      // Map sessions list
      const mappedSessions: SessionItem[] = ongoing.sessions.map((s) => {
        const sDate = new Date(s.startsAt).toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
          year: "numeric",
          timeZone: "Asia/Jakarta",
        });
        const sTime = s.checkInAt
          ? new Date(s.checkInAt).toLocaleTimeString("en-GB", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
            timeZone: "Asia/Jakarta",
          })
          : "-";
        const status: "Present" | "Absent" | "Waiting" =
          s.status === "PRESENT"
            ? "Present"
            : s.status === "ABSENT"
              ? "Absent"
              : "Waiting";
        return {
          number: s.number,
          date: sDate,
          time: sTime,
          status,
        };
      });
      setSessions(mappedSessions);

      // Determine state for today's session
      const startMs = new Date(todaySession.startsAt).getTime();
      const endMs = new Date(todaySession.endsAt).getTime();

      if (todaySession.status === "PRESENT" || todaySession.checkInAt) {
        setAttendanceState("checked_in");
        if (todaySession.checkInAt) {
          setUserCheckInTime(
            new Date(todaySession.checkInAt).toLocaleTimeString("en-GB", {
              hour: "2-digit",
              minute: "2-digit",
              hour12: false,
              timeZone: "Asia/Jakarta",
            }),
          );
        }
      } else if (nowMs < startMs) {
        setAttendanceState("not_started");
      } else if (nowMs >= endMs) {
        setAttendanceState("closed");
      } else {
        setAttendanceState("open");
      }
    } catch (err) {
      console.error("Failed to load student attendance data:", err);
    } finally {
      setLoading(false);
    }
  }, [keycloak, activeRole]);

  useEffect(() => {
    void loadAttendance();
  }, [loadAttendance]);

  // Handle OTP digit changes
  const handleDigitChange = (index: number, value: string) => {
    const char = value.slice(-1).toUpperCase();
    const updated = [...codeDigits];
    updated[index] = char;
    setCodeDigits(updated);
    setModalError("");

    if (char && index < 3) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (e.key === "Backspace" && !codeDigits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData
      .getData("text")
      .replace(/[^a-zA-Z0-9]/g, "")
      .slice(0, 4)
      .toUpperCase();
    if (!pasted) return;

    const updated = [...codeDigits];
    for (let i = 0; i < 4; i++) {
      updated[i] = pasted[i] || "";
    }
    setCodeDigits(updated);
    setModalError("");

    const nextIndex = Math.min(pasted.length, 3);
    inputRefs.current[nextIndex]?.focus();
  };

  const openCheckInModal = () => {
    setCodeDigits(["", "", "", ""]);
    setModalError("");
    setModalOpen(true);
    setTimeout(() => {
      inputRefs.current[0]?.focus();
    }, 100);
  };

  const handleCheckInSubmit = async () => {
    const fullCode = codeDigits.join("").trim();
    if (fullCode.length < 4) {
      setModalError("Please enter all 4 digits of your Class Code.");
      return;
    }

    if (!activeSessionId) {
      setModalError("No active session found for check-in.");
      return;
    }

    setSubmitting(true);
    setModalError("");

    try {
      await keycloak.updateToken(30);
      const res = await apiRequest<{ status: string; checkInAt: string }>(
        `/api/v1/internal/attendance/me/sessions/${activeSessionId}/check-in`,
        keycloak.token!,
        activeRole!,
        {
          method: "POST",
          body: JSON.stringify({ classCode: fullCode }),
        },
      );

      const checkInDate = new Date(res.checkInAt);
      const timeStr = checkInDate.toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "Asia/Jakarta",
      });

      setUserCheckInTime(timeStr);
      setAttendanceState("checked_in");
      setModalOpen(false);
      await loadAttendance();
    } catch (err: unknown) {
      if (err instanceof Error) {
        setModalError(err.message);
      } else {
        setModalError(
          "Failed to check in. Please ensure the Class Code is correct.",
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <StudentPortalShell title="Attendance">
      <div className="flex w-full flex-col items-start justify-start gap-6 font-sans">
        {/* 1. Header Card */}
        <div className="flex w-full items-center justify-between rounded-3xl border border-rose-50 bg-white p-5 shadow-xs">
          <div className="flex max-w-2xl flex-col gap-1.5">
            <h1 className="text-3xl font-medium text-gray-600">Attendance</h1>
            <p className="text-sm font-normal text-zinc-950/60">
              Ensure your attendance in your running course on this page.
            </p>
          </div>
        </div>

        {/* 2. Main Row: Two Cards Side by Side */}
        <div className="grid w-full grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Left Card: Your Running Course */}
          <div className="flex flex-col gap-6 rounded-3xl border border-rose-50 bg-white p-5 shadow-xs lg:col-span-7">
            {/* Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <LordIcon
                  src="book"
                  size={20}
                  trigger="hover"
                  colors="primary:#4b5563,secondary:#9ca3af"
                />
                <h2 className="text-base font-medium text-gray-600">
                  Your Running Course
                </h2>
              </div>
              {runningCourse && (
                <Badge variant="info" showDot>
                  Running
                </Badge>
              )}
            </div>

            <div className="h-px w-full bg-zinc-950/10" />

            {loading ? (
              <div className="flex min-h-[380px] items-center justify-center text-sm text-zinc-500">
                Loading Attendance data...
              </div>
            ) : runningCourse ? (
              <>
                {/* Course Details Box */}
                <div className="flex flex-col gap-4 rounded-xl border border-rose-50 bg-neutral-50 p-3">
                  {/* Course Title Row */}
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

                  {/* Meta Rows */}
                  <div className="flex flex-col gap-3">
                    {/* Todays Session */}
                    <div className="flex items-start gap-4">
                      <div className="flex w-36 shrink-0 items-center gap-2 text-zinc-950/60">
                        <LordIcon
                          src="pin"
                          size={18}
                          colors="primary:#71717a"
                        />
                        <span className="text-base font-normal">
                          Todays Session
                        </span>
                      </div>
                      <div className="flex-1 text-base">
                        <span className="font-medium text-rose-600">
                          {runningCourse.todaysSession}
                        </span>
                        <span className="font-medium text-gray-600">
                          {" "}
                          . {runningCourse.todaysSessionTime}
                        </span>
                      </div>
                    </div>

                    {/* All Session */}
                    <div className="flex items-start gap-4">
                      <div className="flex w-36 shrink-0 items-center gap-2 text-zinc-950/60">
                        <LordIcon
                          src="calendar-dots"
                          size={18}
                          colors="primary:#71717a"
                        />
                        <span className="text-base font-normal">
                          All Session
                        </span>
                      </div>
                      <div className="flex-1 text-base font-medium text-gray-600">
                        {runningCourse.allSession}
                      </div>
                    </div>

                    {/* Total Session Hours */}
                    <div className="flex items-start gap-4">
                      <div className="flex w-36 shrink-0 items-center gap-2 text-zinc-950/60">
                        <LordIcon
                          src="clock"
                          size={18}
                          colors="primary:#de1641,secondary:#de1641"
                        />
                        <span className="text-base font-normal">
                          Total Session Hours
                        </span>
                      </div>
                      <div className="flex-1 text-base font-medium text-gray-600 flex items-center gap-2">
                        <span>{runningCourse.totalSessionHours} Hours</span>
                        <span className="text-xs font-normal text-zinc-500">
                          ({runningCourse.finishedSessionsCount} of {runningCourse.totalSessionsCount} sessions completed)
                        </span>
                      </div>
                    </div>

                    {/* Trainer */}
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
                  </div>
                </div>

                {/* Check-in Section */}
                <div className="flex flex-col gap-3">
                  {/* Banner Header */}
                  <div className="flex w-full items-center justify-center rounded-xl bg-neutral-100 py-3 text-center">
                    <span className="text-2xl font-medium text-gray-600">
                      Check-in for this course
                    </span>
                  </div>

                  {/* Attendance Box with 4 Variant States */}
                  <div className="flex w-full flex-col items-center justify-center gap-3 rounded-3xl border border-rose-600 bg-neutral-50 p-6 text-center transition-all duration-200 hover:border-rose-600 hover:bg-rose-50/50 hover:shadow-xs">
                    {/* Variant 1: Session is not started yet */}
                    {attendanceState === "not_started" && (
                      <>
                        <Badge variant="warning" showDot>
                          Session is not started yet
                        </Badge>
                        <Button
                          variant="primary"
                          disabled
                          leftIcon="calendar-check"
                          className="cursor-not-allowed opacity-50"
                        >
                          Attendance Check-in
                        </Button>
                        <p className="text-sm font-normal text-gray-600">
                          The button will be active at {sessionStartTimeStr} and{" "}
                          <br />
                          inactive until {sessionEndTimeStr} WIB.
                        </p>
                      </>
                    )}

                    {/* Variant 2: Session is open */}
                    {attendanceState === "open" && (
                      <>
                        <Badge variant="info" showDot>
                          Session open
                        </Badge>
                        <Button
                          variant="primary"
                          leftIcon="calendar-check"
                          onClick={openCheckInModal}
                        >
                          Attendance Check-in
                        </Button>
                        <p className="text-sm font-normal text-gray-600">
                          The button will be active at {sessionStartTimeStr} and{" "}
                          <br />
                          inactive until {sessionEndTimeStr} WIB.
                        </p>
                      </>
                    )}

                    {/* Variant 3: User already checked in */}
                    {attendanceState === "checked_in" && (
                      <>
                        <Badge variant="success" showDot>
                          You have check-in
                        </Badge>
                        <LordIcon
                          src="flat-check-circle"
                          size={80}
                          trigger="loop"
                        />
                        <p className="text-sm font-normal text-gray-600">
                          You have a check-in for this session at{" "}
                          {userCheckInTime}, <br />
                          and the sessions have been saved.
                        </p>
                      </>
                    )}

                    {/* Variant 4: Sessions closed */}
                    {attendanceState === "closed" && (
                      <>
                        <Badge variant="danger" showDot>
                          Sessions closed
                        </Badge>
                        <LordIcon
                          src="flat-cross-circle"
                          size={80}
                          trigger="loop"
                        />
                        <p className="text-sm font-normal text-gray-600">
                          Attendance for this session has closed on{" "}
                          {sessionEndTimeStr} WIB.
                        </p>
                      </>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <EmptyState
                icon="bookshelf"
                iconSize={64}
                description="There is no class running"
                className="flex-1 min-h-[380px] rounded-xl border border-rose-50 bg-neutral-50"
              />
            )}
          </div>

          {/* Right Card: This Course Sessions */}
          <div className="flex flex-col gap-6 rounded-3xl border border-rose-50 bg-white p-5 shadow-xs lg:col-span-5">
            {/* Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <LordIcon
                  src="calendar-dots"
                  size={20}
                  trigger="hover"
                  colors="primary:#4b5563,secondary:#9ca3af"
                />
                <h2 className="text-base font-medium text-gray-600">
                  This Course Sessions
                </h2>
              </div>
              {sessions.length > 0 && (
                <Badge variant="neutral">{sessions.length} Sessions</Badge>
              )}
            </div>

            <div className="h-px w-full bg-zinc-950/10" />

            {loading ? (
              <div className="flex min-h-[380px] items-center justify-center text-sm text-zinc-500">
                Loading Sessions...
              </div>
            ) : sessions.length > 0 ? (
              <>
                {/* Sessions Table */}
                <div className="flex w-full flex-col gap-1">
                  {/* Table Header */}
                  <div className="grid w-full grid-cols-12 items-center rounded-xl border border-rose-50 bg-neutral-100 p-3 text-sm font-medium text-gray-600">
                    <div className="col-span-3">SESSIONS</div>
                    <div className="col-span-5">Date</div>
                    <div className="col-span-4 text-right">CHECK-IN</div>
                  </div>

                  {/* Table Rows */}
                  <div className="flex flex-col">
                    {sessions.map((item) => (
                      <div
                        key={item.number}
                        className="grid w-full grid-cols-12 items-center border-b border-rose-50 px-3 py-2 text-sm"
                      >
                        {/* Session # */}
                        <div className="col-span-3 text-sm font-normal text-zinc-950/60">
                          #{item.number}
                        </div>

                        {/* Date */}
                        <div className="col-span-5 text-sm font-medium text-zinc-950/60">
                          {item.date}
                        </div>

                        {/* Check-in Time & Status Badge */}
                        <div className="col-span-4 flex flex-col items-end gap-1">
                          <span className="text-sm font-medium text-zinc-950/60">
                            {item.time}
                          </span>
                          <Badge
                            variant={
                              item.status === "Present"
                                ? "success"
                                : item.status === "Absent"
                                  ? "danger"
                                  : "orange"
                            }
                            showDot
                          >
                            {item.status}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Attendance Requirement Notice using InfoBox component */}
                <InfoBox
                  title="Student Attendance"
                  variant="solid"
                  icon="info"
                  className="self-stretch"
                >
                  You need to be present for at least 70% of your session to
                  claim the certificate.
                </InfoBox>
              </>
            ) : (
              <EmptyState
                icon="bookshelf"
                iconSize={64}
                description="There are no sessions scheduled"
                className="flex-1 min-h-[380px] rounded-xl border border-rose-50 bg-neutral-50"
              />
            )}
          </div>
        </div>
      </div>

      {/* 3. Check-in Class Modal (Input 4-character Class Code: E + 3 digits, e.g. E001) */}
      <Modal
        open={modalOpen}
        onClose={() => {
          if (!submitting) setModalOpen(false);
        }}
        className="w-full max-w-[480px] p-6 rounded-3xl"
      >
        <div className="flex flex-col gap-6">
          {/* Header */}
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-medium text-gray-600">
              Check-in Class
            </h2>
            <IconButton
              icon="cross"
              size="sm"
              label="Close"
              onClick={() => {
                if (!submitting) setModalOpen(false);
              }}
            />
          </div>

          <div className="h-px w-full bg-zinc-950/10" />

          {/* Form Body */}
          <div className="flex flex-col gap-4">
            {/* Label */}
            <div className="flex items-center gap-2 text-base font-normal text-zinc-950/60">
              <LordIcon src="pushpin" size={18} colors="primary:#71717a" />
              <span>Your Class Code</span>
            </div>

            {/* 4-box Class Code OTP Input */}
            <div className="flex items-center justify-center gap-2 sm:gap-3">
              {codeDigits.map((digit, index) => (
                <input
                  key={index}
                  ref={(el) => {
                    inputRefs.current[index] = el;
                  }}
                  type="text"
                  maxLength={1}
                  value={digit}
                  onChange={(e) => handleDigitChange(index, e.target.value)}
                  onKeyDown={(e) => handleKeyDown(index, e)}
                  onPaste={handlePaste}
                  placeholder={index === 0 ? "E" : "0"}
                  className="size-12 sm:size-14 rounded-xl border border-gray-200 bg-neutral-100 text-center text-2xl font-medium uppercase text-zinc-950 shadow-xs transition-all focus:border-rose-600 focus:bg-white focus:outline-none"
                />
              ))}
            </div>

            {/* Info Banner using InfoBox component */}
            <InfoBox
              title="Class Code"
              variant="solid"
              icon="info"
              className="self-stretch"
            >
              The trainer will provide your class code during the training
              session.
            </InfoBox>

            {modalError && (
              <p className="rounded-xl bg-red-50 p-2.5 text-center text-sm font-medium text-red-600">
                {modalError}
              </p>
            )}
          </div>

          {/* Submit Button */}
          <Button
            variant="primary"
            fullWidth
            onClick={handleCheckInSubmit}
            disabled={submitting || codeDigits.join("").length < 4}
          >
            {submitting ? "Checking In..." : "Check-In"}
          </Button>
        </div>
      </Modal>
    </StudentPortalShell>
  );
}
