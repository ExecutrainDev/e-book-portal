"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CalendarDays, ChevronLeft, ChevronRight, Clock3, FileText, Users, X } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { DateInput } from "@/components/date-input";
import { useApi } from "@/hooks/use-api";
import { formatDate } from "@/lib/date-format";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { IconButton } from "@mis/ui/icon-button";
import { Modal } from "@mis/ui/modal";
import { Textarea } from "@mis/ui/textarea";

type SessionItem = {
  sessionId: string;
  trainingId: string;
  title: string;
  courseName: string;
  sessionNumber: number;
  startsAt: string;
  endsAt: string;
  trainingType: string;
  status: string;
  expectedStudents: number | null;
  participantCount: number;
  requestFormNumber: string;
};
type UnavailableDate = { id: string; date: string; reason: string };
type CalendarResponse = { items: SessionItem[]; unavailableDates: UnavailableDate[] };

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const TRAINING_TYPES: Record<string, string> = { PUBLIC: "Public", PRIVATE: "Private", INHOUSE: "In-house", ONLINE_PUBLIC: "Online Public", ONLINE_PRIVATE: "Online Private" };
const localDateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const jakartaToday = () => {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
};
const localToday = jakartaToday;
const timeLabel = (value: string) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Jakarta" }).format(new Date(value));

function monthDates(month: Date) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const start = new Date(first.getFullYear(), first.getMonth(), 1 - first.getDay());
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const count = Math.ceil((last.getTime() - start.getTime() + 86_400_000) / (7 * 86_400_000)) * 7;
  return Array.from({ length: count }, (_, index) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + index));
}

export default function TrainerCalendarPage() {
  const api = useApi();
  const router = useRouter();
  const [month, setMonth] = useState(() => new Date());
  const [calendar, setCalendar] = useState<CalendarResponse>({ items: [], unavailableDates: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [markOpen, setMarkOpen] = useState(false);
  const [markDate, setMarkDate] = useState(localToday());
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [markError, setMarkError] = useState("");
  const [removingId, setRemovingId] = useState("");
  const [openItem, setOpenItem] = useState("");

  const days = useMemo(() => monthDates(month), [month]);
  const rangeStart = localDateKey(days[0]);
  const rangeEnd = localDateKey(days[days.length - 1]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const query = new URLSearchParams({ startDate: rangeStart, endDate: rangeEnd });
      setCalendar(await api<CalendarResponse>(`/api/v1/internal/trainers/me/calendar?${query}`));
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load your Trainer Calendar.");
    } finally {
      setLoading(false);
    }
  }, [api, rangeEnd, rangeStart]);

  useEffect(() => { void load(); }, [load]);

  const sessionsByDate = useMemo(() => {
    const grouped = new Map<string, SessionItem[]>();
    for (const item of calendar.items) {
      const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(item.startsAt));
      const part = (type: string) => parts.find((value) => value.type === type)?.value ?? "";
      const key = `${part("year")}-${part("month")}-${part("day")}`;
      grouped.set(key, [...(grouped.get(key) ?? []), item]);
    }
    return grouped;
  }, [calendar.items]);
  const unavailableByDate = useMemo(() => new Map(calendar.unavailableDates.map((item) => [item.date, item])), [calendar.unavailableDates]);
  const monthLabel = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" }).format(month);

  async function markUnavailable() {
    if (!markDate || !reason.trim()) return;
    setBusy(true);
    setMarkError("");
    try {
      await api("/api/v1/internal/trainers/me/unavailable-dates", { method: "POST", body: JSON.stringify({ date: markDate, reason: reason.trim() }) });
      setMarkOpen(false);
      setReason("");
      await load();
    } catch (cause) {
      setMarkError(cause instanceof Error ? cause.message : "Could not mark this date unavailable.");
    } finally {
      setBusy(false);
    }
  }

  async function removeUnavailable(item: UnavailableDate) {
    setRemovingId(item.id);
    setError("");
    try {
      await api(`/api/v1/internal/trainers/me/unavailable-dates/${item.id}`, { method: "DELETE" });
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not remove this unavailable date.");
    } finally {
      setRemovingId("");
    }
  }

  function openMarkDialog(date = localToday()) {
    setMarkDate(date < localToday() ? localToday() : date);
    setReason("");
    setMarkError("");
    setMarkOpen(true);
  }

  return <AppShell title="My Class | Trainer Calendar">
    <div className="flex flex-col gap-6">
      <section className="flex flex-col justify-between gap-4 rounded-3xl border border-rose-50 bg-white p-5 sm:flex-row sm:items-center">
        <div><h1 className="text-3xl font-medium text-gray-600">My Trainer Calendar</h1><p className="mt-1 text-sm text-zinc-950/60">All assigned training dates are shown here.</p></div>
        <Button leftIcon={<CalendarDays size={18}/>} onClick={() => openMarkDialog()}>Mark Not Available</Button>
      </section>

      <section className="rounded-3xl border border-rose-50 bg-white p-5">
        <div className="mb-4 flex flex-col justify-between gap-3 border-b border-rose-50 pb-4 sm:flex-row sm:items-center">
          <h2 className="text-base font-medium text-rose-600">{monthLabel}</h2>
          <div className="flex items-center gap-2"><Button variant="ghost" leftIcon={<ChevronLeft size={18}/>} onClick={() => { setOpenItem(""); setMonth((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1)); }}>Previous Month</Button><Button rightIcon={<ChevronRight size={18}/>} onClick={() => { setOpenItem(""); setMonth((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1)); }}>Next Month</Button></div>
        </div>
        {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {loading ? <p role="status" className="py-12 text-center text-sm text-zinc-500">Loading your Trainer Calendar...</p> : <div className="overflow-x-auto"><div className="min-w-[900px]">
          <div className="grid grid-cols-7 gap-3 pb-3">{WEEKDAYS.map((day) => <div key={day} className="px-3 text-xs text-zinc-950/60">{day}</div>)}</div>
          <div className="grid grid-cols-7 gap-3">{days.map((date) => {
            const key = localDateKey(date);
            const otherMonth = date.getMonth() !== month.getMonth();
            const unavailable = unavailableByDate.get(key);
            const sessions = sessionsByDate.get(key) ?? [];
            return <div key={key} className={`min-h-36 rounded-xl border p-2 ${otherMonth ? "border-zinc-100 bg-zinc-50/60" : "border-rose-50 bg-white"}`}>
              <div className={`mb-2 flex size-7 items-center justify-center rounded-full text-xs ${key === localToday() ? "bg-rose-600 font-medium text-white" : otherMonth ? "text-zinc-400" : "text-neutral-800"}`}>{date.getDate()}</div>
              <div className="flex flex-col gap-1.5">
                {unavailable && <div className="group/availability relative">
                  <button type="button" aria-expanded={openItem === `unavailable:${unavailable.id}`} onClick={() => setOpenItem((current) => current === `unavailable:${unavailable.id}` ? "" : `unavailable:${unavailable.id}`)} className="w-full truncate rounded-full border border-red-500 bg-red-500/10 px-2.5 py-1 text-left text-xs font-medium text-red-600">Not Available</button>
                  <div className={`invisible absolute left-0 top-full z-30 mt-1 w-64 translate-y-1 opacity-0 transition-all group-hover/availability:visible group-hover/availability:translate-y-0 group-hover/availability:opacity-100 group-focus-within/availability:visible group-focus-within/availability:translate-y-0 group-focus-within/availability:opacity-100 ${openItem === `unavailable:${unavailable.id}` ? "!visible !translate-y-0 !opacity-100" : ""}`}>
                    <div className="flex flex-col gap-3 rounded-xl border border-rose-50 bg-white p-3 shadow-[0px_4px_4px_0px_rgba(0,0,0,0.15)]"><p className="flex items-center gap-1 text-xs text-red-500"><AlertTriangle size={16}/>Not Available, Reason:</p><p className="rounded-[20px] border border-red-500 bg-red-500/10 px-3 py-2.5 text-xs text-zinc-950/60">{unavailable.reason}</p><Button variant="soft" size="sm" leftIcon={<X size={15}/>} disabled={removingId === unavailable.id} onClick={() => void removeUnavailable(unavailable)} className="w-full">{removingId === unavailable.id ? "Removing..." : "Remove Mark Date"}</Button></div>
                  </div>
                </div>}
                {sessions.map((item) => <div key={item.sessionId} className="group/session relative">
                  <button type="button" aria-expanded={openItem === `session:${item.sessionId}`} onClick={() => setOpenItem((current) => current === `session:${item.sessionId}` ? "" : `session:${item.sessionId}`)} className="w-full truncate rounded-full border border-rose-600 bg-white px-2.5 py-1 text-left text-xs text-rose-600" title={item.courseName}>{item.courseName}</button>
                  <div className={`invisible absolute left-0 top-full z-30 mt-1 w-64 translate-y-1 opacity-0 transition-all group-hover/session:visible group-hover/session:translate-y-0 group-hover/session:opacity-100 group-focus-within/session:visible group-focus-within/session:translate-y-0 group-focus-within/session:opacity-100 ${openItem === `session:${item.sessionId}` ? "!visible !translate-y-0 !opacity-100" : ""}`}>
                    <div className="flex flex-col gap-3 rounded-xl border border-rose-50 bg-white p-3 shadow-[0px_4px_4px_0px_rgba(0,0,0,0.15)]">
                      <div><p className="text-sm font-medium text-gray-600">{item.courseName}</p><p className="text-xs font-medium text-zinc-950/60">Session #{item.sessionNumber} · {formatDate(key)}</p></div>
                      <div className="flex items-center gap-3 rounded-xl border border-rose-50 bg-neutral-50 p-3"><span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-red-400 to-orange-600 text-white"><CalendarDays size={19}/></span><div className="min-w-0 flex-1"><Badge variant="neutral">Type: {TRAINING_TYPES[item.trainingType] ?? item.trainingType}</Badge><p className="mt-1 flex items-center gap-1 text-xs font-medium text-rose-600"><Users size={14}/>{item.expectedStudents ?? item.participantCount} Students</p><p className="mt-1 flex items-center gap-1 text-[11px] text-zinc-500"><Clock3 size={13}/>{timeLabel(item.startsAt)}–{timeLabel(item.endsAt)}</p></div></div>
                      <Button size="sm" className="w-full" rightIcon={<FileText size={15}/>} onClick={() => router.push(`/trainer/trainings/${item.trainingId}`)}>Session Plan</Button>
                    </div>
                  </div>
                </div>)}
              </div>
            </div>;
          })}</div>
        </div></div>}
      </section>
    </div>

    <Modal open={markOpen} onClose={() => { if (!busy) setMarkOpen(false); }}>
      <div className="space-y-6">
        <header className="flex items-start justify-between"><h2 className="text-2xl font-medium text-gray-600">Mark Not Available Date</h2><IconButton label="Close" icon={<X size={18}/>} disabled={busy} onClick={() => setMarkOpen(false)}/></header>
        <DateInput label="Date *" required min={localToday()} value={markDate} onChange={(event) => setMarkDate(event.target.value)} className="border-rose-600" />
        <Textarea label="Reason *" required value={reason} onChange={(event) => setReason(event.target.value)} maxLength={2000} placeholder="Write your reason..." />
        <div className="rounded-3xl border border-blue-500 bg-blue-500/10 p-3"><p className="flex items-center gap-1 text-sm font-medium text-blue-500"><AlertTriangle size={17}/>Not Available Date</p><p className="mt-2 text-sm text-slate-900/60">By taking this action, the Admin cannot assign you on the selected date and can review the reason for your unavailability.</p></div>
        {markError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{markError}</p>}
        <footer className="flex justify-end"><Button disabled={busy || !markDate || !reason.trim()} rightIcon={<CalendarDays size={18}/>} onClick={() => void markUnavailable()}>{busy ? "Saving..." : "Mark Date"}</Button></footer>
      </div>
    </Modal>
  </AppShell>;
}
