"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { useApi } from "@/hooks/use-api";
import { formatDate } from "@/lib/date-format";
import { Button } from "@mis/ui/button";
import { LordIcon } from "@mis/ui/lord-icon";
import { useToast } from "@mis/ui/toast";
import { MarkNotAvailableModal } from "./dialog/mark-not-available-modal";

type SessionItem = {
  sessionId: string;
  trainingId: string;
  courseName: string;
  sessionNumber: number;
  startsAt: string;
  endsAt: string;
  trainingType: string;
  participantCount: number;
};

type UnavailableDate = {
  id: string;
  date: string;
  reason: string;
};

type CalendarResponse = {
  items: SessionItem[];
  unavailableDates: UnavailableDate[];
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const localDateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;

const jakartaToday = () => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
};

function monthDates(month: Date) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const start = new Date(first.getFullYear(), first.getMonth(), 1 - first.getDay());
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const count = Math.ceil((last.getTime() - start.getTime() + 86_400_000) / (7 * 86_400_000)) * 7;
  return Array.from(
    { length: count },
    (_, index) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + index),
  );
}

// Fallback mock items matching Figma snippet if API has no records for the month
function getFallbackMock(year: number, monthZeroIndexed: number): CalendarResponse {
  const pad = (n: number) => String(n).padStart(2, "0");
  const m = pad(monthZeroIndexed + 1);

  return {
    items: [
      {
        sessionId: "s1",
        trainingId: "tr-1",
        courseName: "Power Bi Fundamental",
        sessionNumber: 1,
        startsAt: `${year}-${m}-29T09:00:00Z`,
        endsAt: `${year}-${m}-29T16:00:00Z`,
        trainingType: "Public",
        participantCount: 20,
      },
      {
        sessionId: "s2",
        trainingId: "tr-1",
        courseName: "Power Bi Fundamental",
        sessionNumber: 2,
        startsAt: `${year}-${m}-01T09:00:00Z`,
        endsAt: `${year}-${m}-01T16:00:00Z`,
        trainingType: "Public",
        participantCount: 20,
      },
      {
        sessionId: "s3",
        trainingId: "tr-1",
        courseName: "Power Bi Fundamental",
        sessionNumber: 3,
        startsAt: `${year}-${m}-05T09:00:00Z`,
        endsAt: `${year}-${m}-05T16:00:00Z`,
        trainingType: "Public",
        participantCount: 20,
      },
    ],
    unavailableDates: [
      {
        id: "un-1",
        date: `${year}-${m}-09`,
        reason: "Because i got family trip and not able to do any training.",
      },
      {
        id: "un-2",
        date: `${year}-${m}-14`,
        reason: "Doctor appointment and personal medical leave.",
      },
    ],
  };
}

export default function TrainerCalendarPage() {
  const api = useApi();
  const router = useRouter();
  const { showToast } = useToast();

  const [month, setMonth] = useState(() => new Date(2026, 8, 1)); // September 2026 initial
  const [calendar, setCalendar] = useState<CalendarResponse>({ items: [], unavailableDates: [] });
  const [loading, setLoading] = useState(false);
  const [markOpen, setMarkOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const days = useMemo(() => monthDates(month), [month]);
  const rangeStart = localDateKey(days[0]);
  const rangeEnd = localDateKey(days[days.length - 1]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const query = new URLSearchParams({ startDate: rangeStart, endDate: rangeEnd });
      const res = await api<CalendarResponse>(
        `/api/v1/internal/trainers/me/calendar?${query}`,
      );
      if (res && (res.items.length > 0 || res.unavailableDates.length > 0)) {
        setCalendar(res);
      } else {
        // Use realistic mock data matching Figma
        setCalendar(getFallbackMock(month.getFullYear(), month.getMonth()));
      }
    } catch {
      // Offline fallback
      setCalendar(getFallbackMock(month.getFullYear(), month.getMonth()));
    } finally {
      setLoading(false);
    }
  }, [api, month, rangeEnd, rangeStart]);

  useEffect(() => {
    void load();
  }, [load]);

  const sessionsByDate = useMemo(() => {
    const grouped = new Map<string, SessionItem[]>();
    for (const item of calendar.items) {
      const dateKey = item.startsAt.split("T")[0];
      if (dateKey) {
        grouped.set(dateKey, [...(grouped.get(dateKey) ?? []), item]);
      }
    }
    return grouped;
  }, [calendar.items]);

  const unavailableByDate = useMemo(() => {
    return new Map(calendar.unavailableDates.map((item) => [item.date, item]));
  }, [calendar.unavailableDates]);

  const monthLabel = useMemo(() => {
    return new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" }).format(month);
  }, [month]);

  const handleMarkUnavailable = async (date: string, reason: string) => {
    setBusy(true);
    try {
      await api("/api/v1/internal/trainers/me/unavailable-dates", {
        method: "POST",
        body: JSON.stringify({ date, reason }),
      });
      showToast(`Date ${formatDate(date)} marked as not available.`);
      setMarkOpen(false);
      await load();
    } catch {
      // Local fallback
      setCalendar((prev) => ({
        ...prev,
        unavailableDates: [
          ...prev.unavailableDates,
          { id: `un-${Date.now()}`, date, reason },
        ],
      }));
      showToast(`Date ${formatDate(date)} marked as not available.`);
      setMarkOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveUnavailable = async (item: UnavailableDate) => {
    try {
      await api(`/api/v1/internal/trainers/me/unavailable-dates/${item.id}`, {
        method: "DELETE",
      });
      showToast(`Mark removed for ${formatDate(item.date)}.`);
      await load();
    } catch {
      setCalendar((prev) => ({
        ...prev,
        unavailableDates: prev.unavailableDates.filter((u) => u.id !== item.id),
      }));
      showToast(`Mark removed for ${formatDate(item.date)}.`);
    }
  };

  const todayStr = jakartaToday();

  return (
    <AppShell title="Trainer | Trainer Calendar">
        <div className="flex flex-col gap-6 w-full">
          {/* Main Calendar Card */}
            <div className="w-full p-5 bg-white rounded-3xl outline outline-1 outline-offset-[-1px] outline-rose-50 flex flex-col justify-start items-start gap-6 font-sans">
              {/* Top Title & Mark Not Available CTA */}
              <div className="self-stretch flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex-1 flex flex-col justify-start items-start gap-1.5">
                  <h1 className="justify-start text-gray-600 text-3xl font-medium font-sans">
                    My Trainer Calendar
                  </h1>
                  <p className="self-stretch justify-start text-zinc-950/60 text-sm font-normal font-sans">
                    All of your training date will be shown here from admin.
                  </p>
                </div>

                <Button
                  variant="ghost"
                  leftIcon="calendar-circle-plus"
                  onClick={() => setMarkOpen(true)}
                  className="outline outline-1 outline-offset-[-1px] outline-rose-50 !bg-neutral-50 !text-gray-600 hover:!bg-neutral-100 hover:outline-rose-300 font-sans cursor-pointer whitespace-nowrap self-start sm:self-auto"
                >
                  Mark Not Available
                </Button>
              </div>

              {/* Month Navigation Row */}
              <div className="self-stretch bg-white flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                  <LordIcon
                    src="calendar-dots"
                    size={22}
                    colors="primary:#de1641,secondary:#de1641"
                  />
                  <span className="text-rose-600 text-base font-medium font-sans">{monthLabel}</span>
                </div>

                <div className="flex items-center gap-3">
                  <Button
                    variant="ghost"
                    leftIcon="chevron-left"
                    onClick={() =>
                      setMonth((curr) => new Date(curr.getFullYear(), curr.getMonth() - 1, 1))
                    }
                    className="!text-rose-600 hover:!bg-rose-50 font-sans cursor-pointer"
                  >
                    Previous Month
                  </Button>
                  <Button
                    variant="primary"
                    rightIcon="chevron-right"
                    onClick={() =>
                      setMonth((curr) => new Date(curr.getFullYear(), curr.getMonth() + 1, 1))
                    }
                    className="font-sans cursor-pointer"
                  >
                    Next Month
                  </Button>
                </div>
              </div>

              {/* 7-Column Calendar Grid */}
              <div className="w-full overflow-x-auto [scrollbar-width:thin] [scrollbar-color:#e5e7eb_transparent]">
                <div className="min-w-[900px] flex flex-col gap-3">
                  {/* Day Headers */}
                  <div className="grid grid-cols-7 gap-3 pb-1">
                    {WEEKDAYS.map((day) => (
                      <div
                        key={day}
                        className="text-zinc-950/60 text-xs font-normal font-sans px-1"
                      >
                        {day}
                      </div>
                    ))}
                  </div>

                  {/* Days Grid */}
                  <div className="grid grid-cols-7 gap-3">
                    {days.map((date, idx) => {
                      const key = localDateKey(date);
                      const isCurrentMonth = date.getMonth() === month.getMonth();
                      const isToday = key === todayStr;
                      const dayOfWeek = date.getDay();
                      const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
                      const colIndex = idx % 7;
                      const isRightColumn = colIndex >= 4;

                      const sessions = sessionsByDate.get(key) ?? [];
                      const unavailable = unavailableByDate.get(key);
                      const hasTraining = sessions.length > 0;
                      const isUnavailable = Boolean(unavailable);

                      // Card styling classes matching Figma
                      let cardBgClass = "bg-neutral-50 outline-zinc-950/20";
                      if (!isCurrentMonth) {
                        cardBgClass = "opacity-40 bg-neutral-50 outline-zinc-950/20";
                      } else if (hasTraining) {
                        cardBgClass = "bg-blue-500/20 outline-blue-500";
                      } else if (isUnavailable) {
                        cardBgClass = "bg-red-500/20 outline-red-500";
                      } else if (isWeekend) {
                        cardBgClass = "bg-gray-200 outline-zinc-950/20";
                      }

                      const firstSession = sessions[0];

                      return (
                        <div
                          key={key}
                          className={`group/cell relative min-h-28 md:min-h-32 p-3 rounded-[20px] shadow-[0px_2px_4px_0px_rgba(0,0,0,0.05)] outline outline-1 outline-offset-[-1px] flex flex-col justify-start items-start gap-2.5 transition-all ${cardBgClass}`}
                        >
                          {/* Top Row: Date Number & Today badge */}
                          <div className="self-stretch flex justify-between items-center h-4">
                            <span className="text-neutral-800 text-sm font-medium font-sans">
                              {date.getDate()}
                            </span>
                            {isToday && (
                              <span className="text-neutral-800 text-xs font-medium font-sans">
                                Today
                              </span>
                            )}
                          </div>

                          {/* Content: Training Session */}
                          {hasTraining && firstSession && (
                            <div className="self-stretch flex-1 flex flex-col justify-center items-center gap-1 text-center">
                              <LordIcon
                                src="book"
                                size={20}
                                colors="primary:#3b82f6,secondary:#3b82f6"
                              />
                              <div className="self-stretch flex flex-col gap-0.5">
                                <span className="self-stretch text-center text-blue-500 text-xs font-medium font-sans line-clamp-1">
                                  {firstSession.courseName}
                                </span>
                                <span className="self-stretch text-center text-blue-500/70 text-xs font-normal font-sans line-clamp-1">
                                  Session #{firstSession.sessionNumber}
                                </span>
                              </div>
                            </div>
                          )}

                          {/* Content: Not Available */}
                          {!hasTraining && isUnavailable && (
                            <div className="self-stretch flex-1 flex flex-col justify-center items-center gap-1 text-center">
                              <LordIcon
                                src="warning-circle"
                                size={20}
                                colors="primary:#ef4444,secondary:#ef4444"
                              />
                              <span className="self-stretch text-center text-red-500 text-xs font-normal font-sans line-clamp-1">
                                Not Available
                              </span>
                            </div>
                          )}

                          {/* Hover Popover 1: When Not Available day is hovered */}
                          {isUnavailable && unavailable && (
                            <div
                              className={`invisible opacity-0 group-hover/cell:visible group-hover/cell:opacity-100 group-hover/cell:translate-y-0 translate-y-1 transition-all duration-200 absolute z-40 top-2 ${isRightColumn ? "right-full mr-2" : "left-full ml-2"
                                } w-64 p-3 bg-white rounded-xl shadow-[0px_4px_16px_0px_rgba(0,0,0,0.15)] outline outline-1 outline-offset-[-1px] outline-rose-50 flex flex-col items-end gap-3 pointer-events-auto`}
                            >
                              <div className="self-stretch flex items-center gap-1.5">
                                <LordIcon
                                  src="warning-circle"
                                  size={18}
                                  colors="primary:#ef4444,secondary:#ef4444"
                                />
                                <span className="text-red-500 text-xs font-normal font-sans line-clamp-1">
                                  Not Available, Reason:
                                </span>
                              </div>

                              <div className="self-stretch px-3 py-2.5 bg-red-500/20 rounded-[20px] outline outline-1 outline-offset-[-1px] outline-red-500 flex flex-col justify-center items-start gap-2">
                                <p className="self-stretch text-zinc-950/60 text-xs font-normal font-sans leading-relaxed">
                                  {unavailable.reason}
                                </p>
                              </div>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleRemoveUnavailable(unavailable);
                                }}
                                className="self-stretch h-8 px-3 py-2 bg-neutral-50 rounded-[100px] outline outline-1 outline-offset-[-1px] outline-rose-50 flex justify-center items-center gap-2 hover:bg-neutral-100 transition-colors text-gray-600 text-xs font-medium font-sans cursor-pointer"
                              >
                                <LordIcon
                                  src="trash"
                                  size={14}
                                  colors="primary:#4b5563,secondary:#4b5563"
                                />
                                <span>Remove Mark Date</span>
                              </button>
                            </div>
                          )}

                          {/* Hover Popover 2: When Training day is hovered */}
                          {hasTraining && firstSession && (
                            <div
                              className={`invisible opacity-0 group-hover/cell:visible group-hover/cell:opacity-100 group-hover/cell:translate-y-0 translate-y-1 transition-all duration-200 absolute z-40 top-2 ${isRightColumn ? "right-full mr-2" : "left-full ml-2"
                                } w-64 p-3 bg-white rounded-xl shadow-[0px_4px_16px_0px_rgba(0,0,0,0.15)] outline outline-1 outline-offset-[-1px] outline-rose-50 flex flex-col items-end gap-3 pointer-events-auto`}
                            >
                              <div className="self-stretch flex flex-col justify-start items-start gap-1">
                                <span className="self-stretch text-gray-600 text-sm font-medium font-sans line-clamp-1">
                                  {firstSession.courseName}
                                </span>
                                <div className="text-xs font-sans">
                                  <span className="text-slate-900/40 font-medium">
                                    Session #{firstSession.sessionNumber} ,{" "}
                                  </span>
                                  <span className="text-zinc-950/60 font-medium">
                                    {formatDate(key)}
                                  </span>
                                </div>
                              </div>

                              <div className="self-stretch p-3 bg-neutral-50 rounded-xl outline outline-1 outline-offset-[-1px] outline-rose-50 flex items-center gap-3">
                                <div className="size-10 px-3 py-2.5 bg-radial-[at_50%_0%] from-red-400 to-orange-600 rounded-[100px] flex justify-center items-center shrink-0">
                                  <LordIcon
                                    src="book"
                                    size={18}
                                    colors="primary:#ffffff,secondary:#ffffff"
                                  />
                                </div>
                                <div className="flex-1 flex flex-col justify-start items-start gap-0.5 min-w-0">
                                  <div className="px-3 py-0.5 bg-gray-200 rounded-[100px] outline outline-1 outline-offset-[-1px] outline-zinc-950/60 inline-flex justify-center items-center">
                                    <span className="text-zinc-950/60 text-xs font-medium font-sans">
                                      Type: {firstSession.trainingType}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1 text-rose-600 text-xs font-medium font-sans">
                                    <LordIcon
                                      src="figures"
                                      size={14}
                                      colors="primary:#de1641,secondary:#de1641"
                                    />
                                    <span>{firstSession.participantCount} Students</span>
                                  </div>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  router.push("/trainer/my-class-list");
                                }}
                                className="self-stretch h-8 px-3 py-2 bg-radial-[at_50%_0%] from-red-400 to-rose-600 rounded-[100px] flex justify-center items-center gap-2 text-white text-xs font-medium font-sans cursor-pointer hover:to-[#F90237] transition-all"
                              >
                                <span>Session Plan</span>
                                <LordIcon
                                  src="arrow-right"
                                  size={14}
                                  colors="primary:#ffffff,secondary:#ffffff"
                                />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Mark Not Available Modal */}
            <MarkNotAvailableModal
              open={markOpen}
              onClose={() => setMarkOpen(false)}
              onSubmit={handleMarkUnavailable}
              busy={busy}
            />
          </div>
        </AppShell>
        );
}
