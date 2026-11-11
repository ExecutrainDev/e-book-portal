"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge, Button, EmptyState, Modal } from "@mis/ui";
import { createApiClient } from "@mis/api-client";
import { StudentPortalShell } from "@/components/student-portal-shell";
import { useStudentPortalAuth } from "@/providers/student-portal-auth-provider";

const request = createApiClient(process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://api.localhost:4000");

type Session = {
  id: string;
  number: number;
  startsAt: string;
  endsAt: string;
  status: "WAITING" | "PRESENT" | "ABSENT" | "LATE" | "EXCUSED";
  checkInAt: string | null;
};

type TrainingAttendance = {
  trainingId: string;
  name: string;
  courseName: string;
  year: number;
  trainingType: string;
  status: string;
  sessions: Session[];
};

type AttendanceResponse = { items: TrainingAttendance[] };

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta", weekday: "short", day: "2-digit", month: "short", year: "numeric",
  }).format(new Date(value));
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(new Date(value));
}

function jakartaDateKey(value: string | number) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
}

function sessionState(session: Session, now: number) {
  if (session.status === "PRESENT") return "CHECKED_IN" as const;
  if (session.status === "LATE") return "CHECKED_IN_LATE" as const;
  if (session.status === "EXCUSED") return "EXCUSED" as const;
  if (session.status === "ABSENT") return "CLOSED" as const;
  const start = new Date(session.startsAt).getTime();
  const end = new Date(session.endsAt).getTime();
  if (now < start) return "UPCOMING" as const;
  if (now < end) return "OPEN" as const;
  return "CLOSED" as const;
}

function focusSession(sessions: Session[], now: number) {
  return sessions.find(session => sessionState(session, now) === "OPEN")
    ?? sessions.find(session => sessionState(session, now) === "UPCOMING")
    ?? [...sessions].reverse()[0]
    ?? null;
}

function checkInLabel(session: Session, now: number) {
  if (session.status === "PRESENT") return "Present";
  if (session.status === "LATE") return "Late";
  if (session.status === "EXCUSED") return "Excused";
  if (session.status === "ABSENT") return "Absent";
  return "Waiting";
}

function checkInVariant(session: Session, now: number): "success" | "danger" | "orange" | "info" {
  const state = sessionState(session, now);
  if (state === "CHECKED_IN" || state === "CHECKED_IN_LATE") return "success";
  if (state === "EXCUSED") return "orange";
  if (session.status === "ABSENT" || state === "CLOSED") return "danger";
  if (state === "OPEN") return "info";
  return "orange";
}

export default function AttendancePage() {
  const { keycloak, activeRole } = useStudentPortalAuth();
  const [items, setItems] = useState<TrainingAttendance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [selected, setSelected] = useState<{ training: TrainingAttendance; session: Session } | null>(null);
  const [classCode, setClassCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState("");

  const load = useCallback(async () => {
    if (!activeRole) return;
    setError("");
    try {
      await keycloak.updateToken(30);
      const result = await request<AttendanceResponse>("/api/v1/internal/attendance/me", keycloak.token!, activeRole);
      setItems(result.items ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load your attendance");
    } finally {
      setLoading(false);
    }
  }, [activeRole, keycloak]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 10_000);
    return () => window.clearInterval(timer);
  }, []);

  const startCheckIn = (training: TrainingAttendance, session: Session) => {
    setSelected({ training, session });
    setClassCode("");
    setModalError("");
  };

  const submitCheckIn = async () => {
    if (!selected || !activeRole || submitting) return;
    if (!/^E\d{3}$/.test(classCode)) {
      setModalError("Enter the 4-character Class Code (E followed by 3 numbers).");
      return;
    }
    setSubmitting(true);
    setModalError("");
    try {
      await keycloak.updateToken(30);
      await request(`/api/v1/internal/attendance/me/sessions/${selected.session.id}/check-in`, keycloak.token!, activeRole, {
        method: "POST",
        body: JSON.stringify({ classCode }),
      });
      setSelected(null);
      setNotice("Your attendance has been saved.");
      await load();
    } catch (cause) {
      setModalError(cause instanceof Error ? cause.message : "Could not check in for this session");
    } finally {
      setSubmitting(false);
    }
  };

  const closeModal = () => {
    if (submitting) return;
    setSelected(null);
    setModalError("");
  };

  return <StudentPortalShell title="Attendance">
    <main className="flex flex-col gap-6">
      <header className="rounded-3xl border border-rose-50 bg-white p-5 shadow-sm">
        <h1 className="text-3xl font-medium text-gray-600">Attendance</h1>
        <p className="mt-2 text-sm text-zinc-500">Check in to each scheduled session while it is in progress.</p>
      </header>

      {error ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-600">{error}</p> : null}
      {notice ? <p role="status" className="rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-700">{notice}</p> : null}

      {loading ? <div role="status" className="rounded-3xl border border-rose-50 bg-white p-8 text-center text-sm text-zinc-500">Loading your Training sessions...</div>
        : !items.length ? <EmptyState icon="calendar-check" description="No Training sessions are linked to your Student account." />
          : <>
            <section className="flex flex-col gap-4">
              <h2 className="text-xl font-medium text-gray-600">Your Training Classes</h2>
              {items.map(training => {
                const selectedSession = focusSession(training.sessions, now);
                const state = selectedSession ? sessionState(selectedSession, now) : "UPCOMING";
                const isOpen = state === "OPEN";
                const isCheckedIn = state === "CHECKED_IN" || state === "CHECKED_IN_LATE";
                const isClosed = state === "CLOSED" || state === "EXCUSED";
                const selectedSessionLabel = selectedSession
                  ? jakartaDateKey(selectedSession.startsAt) === jakartaDateKey(now)
                    ? "Today's Session"
                    : new Date(selectedSession.startsAt).getTime() > now ? "Next Session" : "Latest Session"
                  : "Session";

                return <article key={training.trainingId} className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(320px,1fr)]">
                  <div className="flex flex-col gap-5 rounded-3xl border border-rose-50 bg-white p-5 shadow-sm">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm text-zinc-500">{training.trainingType.replaceAll("_", " ")} Class</p>
                        <h3 className="mt-1 text-2xl font-medium text-gray-600">{training.courseName}</h3>
                        <p className="mt-1 text-sm text-zinc-500">Training year: {training.year}</p>
                      </div>
                      <Badge variant={training.status === "ONGOING" ? "info" : "neutral"} showDot>{training.status === "ONGOING" ? "Running" : training.status}</Badge>
                    </div>

                    {selectedSession ? <section className="rounded-2xl border border-rose-50 bg-neutral-50 p-4">
                      <h4 className="font-medium text-gray-600">{selectedSessionLabel} · Session {selectedSession.number}</h4>
                      <p className="mt-2 text-sm text-gray-600">{formatDate(selectedSession.startsAt)} · {formatTime(selectedSession.startsAt)}–{formatTime(selectedSession.endsAt)} WIB</p>
                      <div className="mt-4 flex flex-col items-center gap-3 rounded-3xl border border-rose-600 bg-neutral-50 p-6 text-center">
                        {isCheckedIn ? <>
                          <Badge variant="success" showDot>You have check-in</Badge>
                          <div className="flex size-20 items-center justify-center rounded-full bg-green-500/10 text-4xl text-green-600" aria-hidden="true">✓</div>
                          <p className="text-sm text-gray-600">You checked in for this session at <span className="font-medium">{selectedSession.checkInAt ? formatTime(selectedSession.checkInAt) : "—"} WIB</span>. Your attendance has been saved.</p>
                        </> : isClosed ? <>
                          <Badge variant="danger" showDot>Sessions closed</Badge>
                          <div className="flex size-20 items-center justify-center rounded-full bg-red-500/10 text-3xl text-red-500" aria-hidden="true">×</div>
                          <p className="text-sm text-gray-600">Attendance for this session closed at {formatTime(selectedSession.endsAt)} WIB. {selectedSession.status === "ABSENT" ? "Your status is Absent." : selectedSession.status === "EXCUSED" ? "Your absence was excused." : ""}</p>
                        </> : isOpen ? <>
                          <Badge variant="info" showDot>Session open</Badge>
                          <Button leftIcon="calendar-check" onClick={() => startCheckIn(training, selectedSession)}>Attendance Check-in</Button>
                          <p className="text-sm text-gray-600">Check-in is available from {formatTime(selectedSession.startsAt)} until {formatTime(selectedSession.endsAt)} WIB.</p>
                        </> : <>
                          <Badge variant="warning" showDot>Session is not started yet</Badge>
                          <Button leftIcon="calendar-check" disabled>Attendance Check-in</Button>
                          <p className="text-sm text-gray-600">The button will be active at {formatTime(selectedSession.startsAt)} WIB.</p>
                        </>}
                      </div>
                    </section> : <p className="rounded-xl bg-neutral-50 p-4 text-sm text-zinc-500">No sessions are scheduled for this Training yet.</p>}
                  </div>

                  <aside className="flex flex-col gap-4 rounded-3xl border border-rose-50 bg-white p-5 shadow-sm">
                    <h4 className="font-medium text-gray-600">This Course Sessions</h4>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[320px] text-left text-sm">
                        <thead><tr className="bg-neutral-100 text-gray-600"><th className="rounded-l-xl p-3 font-medium">Session</th><th className="p-3 font-medium">Date</th><th className="rounded-r-xl p-3 font-medium">Check-in</th></tr></thead>
                        <tbody>{training.sessions.map(session => {
                          const state = sessionState(session, now);
                          return <tr key={session.id} className="border-b border-rose-50">
                            <td className="p-3 text-zinc-500">#{session.number}</td>
                            <td className="p-3 font-medium text-gray-600">{formatDate(session.startsAt)}</td>
                            <td className="p-3">
                              <div className="flex flex-col items-start gap-1">
                                <span className="text-zinc-500">{session.checkInAt ? `${formatTime(session.checkInAt)} WIB` : "—"}</span>
                                <Badge variant={checkInVariant(session, now)} showDot>{checkInLabel(session, now)}</Badge>
                              </div>
                            </td>
                          </tr>;
                        })}</tbody>
                      </table>
                    </div>
                    <div className="rounded-3xl border border-blue-500 bg-blue-500/10 p-3">
                      <p className="text-sm font-medium text-blue-600">Student Attendance</p>
                      <p className="mt-1 text-sm text-slate-600">Attend at least 50% of the sessions and complete every required pre-test and post-test. All Training batches linked to the Request Form must also be complete before certificate generation.</p>
                    </div>
                  </aside>
                </article>;
              })}
            </section>
          </>}
    </main>

    <Modal open={Boolean(selected)} onClose={closeModal}>
      <div className="flex flex-col gap-5">
        <header className="flex items-start justify-between gap-4">
          <h2 className="text-2xl font-medium text-gray-600">Check-in Class</h2>
          <button type="button" aria-label="Close modal" onClick={closeModal} disabled={submitting} className="rounded-full px-2 text-2xl leading-none text-gray-500 hover:bg-neutral-100 disabled:opacity-50">×</button>
        </header>
        <div className="h-px bg-zinc-950/20" />
        {selected ? <>
          <div className="rounded-xl bg-neutral-50 p-3 text-sm text-gray-600">
            <p className="font-medium">{selected.training.courseName}</p>
            <p className="mt-1">Session {selected.session.number} · {formatDate(selected.session.startsAt)} · {formatTime(selected.session.startsAt)}–{formatTime(selected.session.endsAt)} WIB</p>
          </div>
          <label className="flex flex-col gap-2 text-sm font-medium text-gray-600" htmlFor="attendance-class-code">
            Your Class Code
            <input
              id="attendance-class-code"
              autoFocus
              autoComplete="off"
              autoCapitalize="characters"
              inputMode="text"
              maxLength={4}
              pattern="E[0-9]{3}"
              placeholder="E001"
              value={classCode}
              onChange={event => setClassCode(event.target.value.toUpperCase().replace(/[^E0-9]/g, "").slice(0, 4))}
              className="h-14 w-full rounded-xl border border-gray-200 bg-neutral-100 px-4 text-center text-2xl font-medium uppercase tracking-[0.65em] text-gray-700 outline-none focus:border-rose-600 focus:ring-2 focus:ring-rose-100"
            />
          </label>
          <div className="rounded-3xl border border-blue-500 bg-blue-500/10 p-3 text-sm text-slate-600">
            <p className="font-medium text-blue-600">Class Code</p>
            <p className="mt-1">The Trainer will provide the same 4-character Class Code for this Training. Enter it again for every session.</p>
          </div>
          {modalError ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-600">{modalError}</p> : null}
          <Button fullWidth disabled={submitting || !/^E\d{3}$/.test(classCode)} onClick={() => void submitCheckIn()}>
            {submitting ? "Checking in..." : "Check-In"}
          </Button>
        </> : null}
      </div>
    </Modal>
  </StudentPortalShell>;
}
