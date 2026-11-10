"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { useApi } from "@/hooks/use-api";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { Dropdown } from "@mis/ui/dropdown";
import { IconButton } from "@mis/ui/icon-button";
import { Input } from "@mis/ui/input";
import { LordIcon } from "@mis/ui/lord-icon";
import { formatDate } from "@/lib/date-format";

type CalendarTrainer = { id: string; name: string; specialization: string };
type CalendarClass = {
  sessionId: string;
  sessionNumber: number;
  startsAt: string;
  endsAt: string;
  classLocation: string | null;
  trainingId: string;
  title: string;
  trainingType: "PUBLIC" | "PRIVATE" | "INHOUSE" | "ONLINE_PUBLIC" | "ONLINE_PRIVATE";
  status: string;
  expectedStudents: number | null;
  participantCount: number;
  requestFormNumber: string;
  courseName: string;
  categoryId: string;
  categoryName: string;
  room: { id: string; name: string; capacity: number } | null;
  roomStartTime: string | null;
  roomEndTime: string | null;
  trainers: CalendarTrainer[];
};
type TrainerBooking = {
  id: string;
  date: string;
  trainerId: string;
  trainerName: string;
  specialization: string;
  reason: string;
  detailBooking: string;
};
type TrainerUnavailableDate = { id: string; date: string; trainerId: string; trainerName: string; reason: string };
type RoomBooking = {
  id: string;
  date: string;
  roomId: string;
  roomCode: string;
  roomName: string;
  roomCapacity: number;
  startTime: string;
  endTime: string;
  reason: string;
  detailBooking: string;
};
type CalendarResponse = { items: CalendarClass[]; trainerBookings: TrainerBooking[]; unavailableDates: TrainerUnavailableDate[]; roomBookings: RoomBooking[] };
type RoomOption = { id: string; name: string; capacity: number };
type TrainerOption = { id: string; name: string; specialization: string };
type Participant = { id: string; name: string; email: string | null; account_name: string | null };
type TrainingDetail = {
  training: {
    id: string;
    name: string;
    course_name: string;
    training_type: string;
    class_code: string | null;
    expected_students: number | null;
    account_name: string;
    industry_name: string | null;
    pic_name: string | null;
    pic_email: string | null;
    trainer_name: string | null;
    room_name: string | null;
    room_capacity: number | null;
    training_dates: string | null;
    base_fee: number | string | null;
    request_form_id: string;
  };
  form: {
    item: { request_form_number: string };
    courses: Array<Record<string, unknown>>;
    attachments: Array<{ id: string; file_name: string; file_size: number; download_url: string }>;
  };
  sessions: Array<{ id: string; session_number: number; starts_at: string; ends_at: string }>;
};

const DAY_MS = 86_400_000;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const TRAINING_TYPES = [
  ["PUBLIC", "Public"],
  ["PRIVATE", "Private"],
  ["INHOUSE", "Inhouse"],
  ["ONLINE_PUBLIC", "Online Public"],
  ["ONLINE_PRIVATE", "Online Private"],
] as const;
const TYPE_LABELS = Object.fromEntries(TRAINING_TYPES) as Record<string, string>;
const CATEGORY_COLORS = [
  "border-orange-400 text-orange-500",
  "border-blue-500 text-blue-600",
  "border-rose-600 text-rose-600",
  "border-green-500 text-green-600",
  "border-violet-500 text-violet-600",
];

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function dateInJakarta(value: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
}
function timeInJakarta(value: string) {
  return new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(value));
}
function displayDate(key: string) {
  return formatDate(key);
}
function monthGrid(month: Date) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const start = new Date(first.getFullYear(), first.getMonth(), 1 - first.getDay());
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const count = Math.ceil((last.getTime() - start.getTime() + DAY_MS) / (7 * DAY_MS)) * 7;
  return Array.from({ length: count }, (_, index) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + index));
}
function initials(value: string) {
  return value.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "TR";
}
function categoryColor(category: string) {
  const hash = [...category].reduce((value, character) => value + character.charCodeAt(0), 0);
  return CATEGORY_COLORS[hash % CATEGORY_COLORS.length];
}

export default function TrainingCalendarPage() {
  const api = useApi();
  const router = useRouter();
  const [month, setMonth] = useState(() => new Date());
  const [calendar, setCalendar] = useState<CalendarResponse>({ items: [], trainerBookings: [], unavailableDates: [], roomBookings: [] });
  const [rooms, setRooms] = useState<RoomOption[]>([]);
  const [trainers, setTrainers] = useState<TrainerOption[]>([]);
  const [search, setSearch] = useState("");
  const [roomId, setRoomId] = useState("ALL");
  const [trainerId, setTrainerId] = useState("ALL");
  const [trainingType, setTrainingType] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activePopover, setActivePopover] = useState("");
  const [selectedTrainingId, setSelectedTrainingId] = useState("");
  const [isDetailClosing, setIsDetailClosing] = useState(false);
  const [trainingDetail, setTrainingDetail] = useState<TrainingDetail | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [detailTab, setDetailTab] = useState<"FORM" | "PARTICIPANT">("FORM");
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  const days = useMemo(() => monthGrid(month), [month]);
  const rangeStart = dateKey(days[0]);
  const rangeEnd = dateKey(days[days.length - 1]);
  const monthLabel = new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(month);
  const today = dateKey(new Date());

  const loadCalendar = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const query = new URLSearchParams({ startDate: rangeStart, endDate: rangeEnd });
      setCalendar(await api<CalendarResponse>(`/api/v1/internal/request-form-review/trainings/calendar?${query}`));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load the Training Calendar.");
      setCalendar({ items: [], trainerBookings: [], unavailableDates: [], roomBookings: [] });
    } finally {
      setLoading(false);
    }
  }, [api, rangeStart, rangeEnd]);

  useEffect(() => {
    void loadCalendar();
    const timer = setInterval(() => { if (document.visibilityState === "visible") void loadCalendar(); }, 30_000);
    return () => clearInterval(timer);
  }, [loadCalendar]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      api<{ items: RoomOption[] }>("/api/v1/internal/rooms?page=1&pageSize=100&status=ALL"),
      api<{ items: TrainerOption[] }>("/api/v1/internal/trainers?page=1&pageSize=100&status=ALL"),
    ])
      .then(([roomResult, trainerResult]) => {
        if (!active) return;
        setRooms(roomResult.items);
        setTrainers(trainerResult.items.map((trainer) => ({ ...trainer, name: trainer.name || "Trainer" })));
      })
      .catch(() => {
        // Calendar events still show if a filter list cannot be loaded.
      });
    return () => {
      active = false;
    };
  }, [api]);

  async function openTrainingDetails(trainingId: string) {
    setIsDetailClosing(false);
    setSelectedTrainingId(trainingId);
    setTrainingDetail(null);
    setParticipants([]);
    setDetailTab("FORM");
    setDetailError("");
    setDetailLoading(true);
    setActivePopover("");
    try {
      const [detail, participantResult] = await Promise.all([
        api<TrainingDetail>(`/api/v1/internal/request-form-review/trainings/${trainingId}/detail`),
        api<{ items: Participant[] }>(`/api/v1/internal/request-form-review/trainings/${trainingId}/participants`),
      ]);
      setTrainingDetail(detail);
      setParticipants(participantResult.items);
    } catch (cause) {
      setDetailError(cause instanceof Error ? cause.message : "Could not load Training details.");
    } finally {
      setDetailLoading(false);
    }
  }

  const handleCloseDetail = () => {
    setIsDetailClosing(true);
    setTimeout(() => {
      setSelectedTrainingId("");
      setIsDetailClosing(false);
    }, 250);
  };

  const filteredClasses = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase();
    return calendar.items.filter(
      (item) =>
        (!normalizedSearch || `${item.title} ${item.courseName}`.toLocaleLowerCase().includes(normalizedSearch)) &&
        (roomId === "ALL" || item.room?.id === roomId) &&
        (trainerId === "ALL" || item.trainers.some((trainer) => trainer.id === trainerId)) &&
        (trainingType === "ALL" || item.trainingType === trainingType)
    );
  }, [calendar.items, search, roomId, trainerId, trainingType]);

  const filteredTrainerBookings = useMemo(() => {
    if (search.trim() || roomId !== "ALL" || trainingType !== "ALL") return [];
    return calendar.trainerBookings.filter((booking) => trainerId === "ALL" || booking.trainerId === trainerId);
  }, [calendar.trainerBookings, search, roomId, trainerId, trainingType]);

  const filteredTrainerUnavailableDates = useMemo(() => {
    if (roomId !== "ALL" || trainingType !== "ALL") return [];
    const normalizedSearch = search.trim().toLocaleLowerCase();
    return calendar.unavailableDates.filter(
      (item) =>
        (trainerId === "ALL" || item.trainerId === trainerId) &&
        (!normalizedSearch || `${item.trainerName} ${item.reason}`.toLocaleLowerCase().includes(normalizedSearch))
    );
  }, [calendar.unavailableDates, roomId, search, trainerId, trainingType]);

  const filteredRoomBookings = useMemo(() => {
    if (trainerId !== "ALL" || trainingType !== "ALL") return [];
    const normalizedSearch = search.trim().toLocaleLowerCase();
    return calendar.roomBookings.filter(
      (booking) =>
        (roomId === "ALL" || booking.roomId === roomId) &&
        (!normalizedSearch || `${booking.roomCode} ${booking.roomName} ${booking.reason} ${booking.detailBooking}`.toLocaleLowerCase().includes(normalizedSearch))
    );
  }, [calendar.roomBookings, roomId, search, trainerId, trainingType]);

  const classesByDate = useMemo(() => {
    const grouped = new Map<string, CalendarClass[]>();
    for (const item of filteredClasses) {
      const key = dateInJakarta(item.startsAt);
      grouped.set(key, [...(grouped.get(key) ?? []), item]);
    }
    return grouped;
  }, [filteredClasses]);

  const trainerBookingsByDate = useMemo(() => {
    const grouped = new Map<string, TrainerBooking[]>();
    for (const item of filteredTrainerBookings) grouped.set(item.date, [...(grouped.get(item.date) ?? []), item]);
    return grouped;
  }, [filteredTrainerBookings]);

  const trainerUnavailableDatesByDate = useMemo(() => {
    const grouped = new Map<string, TrainerUnavailableDate[]>();
    for (const item of filteredTrainerUnavailableDates)
      grouped.set(item.date, [...(grouped.get(item.date) ?? []), item]);
    return grouped;
  }, [filteredTrainerUnavailableDates]);

  const roomBookingsByDate = useMemo(() => {
    const grouped = new Map<string, RoomBooking[]>();
    for (const booking of filteredRoomBookings) grouped.set(booking.date, [...(grouped.get(booking.date) ?? []), booking]);
    return grouped;
  }, [filteredRoomBookings]);

  function changeMonth(offset: number) {
    setActivePopover("");
    setMonth((current) => new Date(current.getFullYear(), current.getMonth() + offset, 1));
  }

  function renderClassEvent(item: CalendarClass) {
    const popoverKey = `class:${item.sessionId}`;
    const color = categoryColor(item.categoryName);
    const studentCount = item.expectedStudents ?? item.participantCount;
    return (
      <div key={item.sessionId} className="group/event relative w-full">
        <button
          type="button"
          aria-expanded={activePopover === popoverKey}
          onClick={() => setActivePopover((current) => (current === popoverKey ? "" : popoverKey))}
          className={`w-full truncate rounded-full border bg-white px-2.5 py-1 text-left text-xs ${color}`}
          title={item.title}
        >
          {item.title}
        </button>
        <div
          className={`invisible absolute left-0 top-full z-30 mt-1 w-64 translate-y-1 opacity-0 transition-all group-hover/event:visible group-hover/event:translate-y-0 group-hover/event:opacity-100 group-focus-within/event:visible group-focus-within/event:translate-y-0 group-focus-within/event:opacity-100 ${
            activePopover === popoverKey ? "!visible !translate-y-0 !opacity-100" : ""
          }`}
        >
          <div className="flex flex-col items-end gap-3 rounded-xl border border-rose-50 bg-white p-3 shadow-[0px_4px_4px_0px_rgba(0,0,0,0.15)]">
            <div className="flex w-full flex-col items-start gap-1">
              <p className="w-full text-sm font-medium text-gray-600">{item.title}</p>
              <span className={`rounded-full border bg-orange-400/10 px-3 py-1 text-xs font-medium ${color}`}>
                {item.categoryName}
              </span>
            </div>
            <div className="flex w-full items-center gap-3 rounded-xl border border-rose-50 bg-neutral-50 p-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-red-400 to-orange-600 text-white">
                <LordIcon src="book" size={20} colors="primary:#ffffff,secondary:#ffffff" />
              </span>
              <div className="min-w-0 flex-1">
                <Badge variant="neutral">Type: {TYPE_LABELS[item.trainingType] ?? item.trainingType}</Badge>
                <p className="mt-1 flex items-center gap-1 text-xs font-medium text-rose-600">
                  <LordIcon src="users" size={14} colors="primary:#de1641,secondary:#de1641" />
                  {studentCount} Students
                </p>
                <p className="truncate text-[11px] text-zinc-500">
                  {timeInJakarta(item.startsAt)}–{timeInJakarta(item.endsAt)}
                </p>
              </div>
            </div>
            <Button
              size="sm"
              className="w-full"
              rightIcon="arrow-right"
              onClick={() => void openTrainingDetails(item.trainingId)}
            >
              Training Details
            </Button>
          </div>
        </div>
      </div>
    );
  }

  function renderTrainerBooking(item: TrainerBooking) {
    const popoverKey = `trainer:${item.id}`;
    return (
      <div key={item.id} className="group/event relative w-full">
        <button
          type="button"
          aria-expanded={activePopover === popoverKey}
          onClick={() => setActivePopover((current) => (current === popoverKey ? "" : popoverKey))}
          className="flex w-full items-center gap-1 truncate rounded-full border border-rose-600 bg-white px-2.5 py-1 text-left text-xs text-rose-600"
          title={`Trainer booked: ${item.trainerName}`}
        >
          <LordIcon src="calendar-dots" size={14} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
          <span className="truncate">Trainer Booked: {item.trainerName}</span>
        </button>
        <div
          className={`invisible absolute left-0 top-full z-30 mt-1 w-64 translate-y-1 opacity-0 transition-all group-hover/event:visible group-hover/event:translate-y-0 group-hover/event:opacity-100 group-focus-within/event:visible group-focus-within/event:translate-y-0 group-focus-within/event:opacity-100 ${
            activePopover === popoverKey ? "!visible !translate-y-0 !opacity-100" : ""
          }`}
        >
          <div className="flex flex-col gap-3 rounded-xl border border-rose-50 bg-white p-3 shadow-[0px_4px_4px_0px_rgba(0,0,0,0.15)]">
            <div className="flex items-center gap-3 rounded-xl border border-rose-50 bg-neutral-50 p-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-red-400 to-orange-600 text-sm font-medium text-white">
                {initials(item.trainerName)}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-base font-medium text-gray-600">{item.trainerName}</span>
                <span className="block truncate text-sm text-zinc-950/60">{item.specialization}</span>
              </span>
            </div>
            <div>
              <p className="mb-1 flex items-center gap-2 text-sm text-zinc-950/60">
                <LordIcon src="calendar-dots" size={17} />
                Reason
              </p>
              <p className="text-sm font-medium text-gray-600">{item.reason}</p>
            </div>
            <div>
              <p className="mb-1 flex items-center gap-2 text-sm text-zinc-950/60">
                <LordIcon src="file-text" size={16} colors="primary:#4b5563,secondary:#9ca3af" />
                Detail Booked
              </p>
              <p className="rounded-[20px] border border-blue-500 bg-blue-500/10 px-3 py-2.5 text-xs text-zinc-950/60">
                {item.detailBooking}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  function renderTrainerUnavailableDate(item: TrainerUnavailableDate) {
    const popoverKey = `unavailable:${item.id}`;
    return (
      <div key={item.id} className="group/event relative w-full">
        <button
          type="button"
          aria-expanded={activePopover === popoverKey}
          onClick={() => setActivePopover((current) => (current === popoverKey ? "" : popoverKey))}
          className="flex w-full items-center gap-1 truncate rounded-full border border-red-500 bg-red-500/10 px-2.5 py-1 text-left text-xs text-red-600"
          title={`Trainer unavailable: ${item.trainerName}`}
        >
          <LordIcon src="alert" size={14} colors="primary:#dc2626,secondary:#dc2626" className="shrink-0" />
          <span className="truncate">Unavailable: {item.trainerName}</span>
        </button>
        <div
          className={`invisible absolute left-0 top-full z-30 mt-1 w-64 translate-y-1 opacity-0 transition-all group-hover/event:visible group-hover/event:translate-y-0 group-hover/event:opacity-100 group-focus-within/event:visible group-focus-within/event:translate-y-0 group-focus-within/event:opacity-100 ${
            activePopover === popoverKey ? "!visible !translate-y-0 !opacity-100" : ""
          }`}
        >
          <div className="flex flex-col gap-2 rounded-xl border border-rose-50 bg-white p-3 shadow-[0px_4px_4px_0px_rgba(0,0,0,0.15)]">
            <p className="flex items-center gap-1 text-xs text-red-500">
              <LordIcon src="alert" size={16} colors="primary:#dc2626,secondary:#dc2626" />
              Trainer marked unavailable
            </p>
            <p className="text-sm font-medium text-gray-600">{item.trainerName}</p>
            <p className="rounded-[20px] border border-red-500 bg-red-500/10 px-3 py-2.5 text-xs text-zinc-950/60">
              {item.reason}
            </p>
            <p className="text-[11px] text-zinc-500">Admin cannot assign this Trainer on this date.</p>
          </div>
        </div>
      </div>
    );
  }

  function renderRoomBooking(item: RoomBooking) {
    const popoverKey = `room:${item.id}`;
    return (
      <div key={item.id} className="group/event relative w-full">
        <button
          type="button"
          aria-expanded={activePopover === popoverKey}
          onClick={() => setActivePopover((current) => (current === popoverKey ? "" : popoverKey))}
          className="flex w-full items-center gap-1 truncate rounded-full border border-blue-500 bg-blue-500/10 px-2.5 py-1 text-left text-xs text-blue-700"
          title={`Room booked: ${item.roomName}`}
        >
          <LordIcon src="calendar-dots" size={14} colors="primary:#2563eb,secondary:#2563eb" className="shrink-0" />
          <span className="truncate">Room Booked: {item.roomName}</span>
        </button>
        <div
          className={`invisible absolute left-0 top-full z-30 mt-1 w-64 translate-y-1 opacity-0 transition-all group-hover/event:visible group-hover/event:translate-y-0 group-hover/event:opacity-100 group-focus-within/event:visible group-focus-within/event:translate-y-0 group-focus-within/event:opacity-100 ${
            activePopover === popoverKey ? "!visible !translate-y-0 !opacity-100" : ""
          }`}
        >
          <div className="flex flex-col gap-2 rounded-xl border border-blue-200 bg-white p-3 shadow-[0px_4px_4px_0px_rgba(0,0,0,0.15)]">
            <p className="text-sm font-medium text-gray-600">{item.roomCode} · {item.roomName}</p>
            <p className="text-xs text-zinc-600">{item.startTime}–{item.endTime} · Capacity {item.roomCapacity}</p>
            <p className="text-xs font-medium text-blue-700">{item.reason}</p>
            <p className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-zinc-600">{item.detailBooking}</p>
          </div>
        </div>
      </div>
    );
  }

  const roomOptions = [
    { value: "ALL", label: "All Rooms" },
    ...rooms.map((item) => ({ value: item.id, label: item.name })),
  ];

  const trainerOptions = [
    { value: "ALL", label: "All Trainers" },
    ...trainers.map((item) => ({ value: item.id, label: item.name })),
  ];

  const typeOptions = [
    { value: "ALL", label: "All Types" },
    ...TRAINING_TYPES.map(([value, label]) => ({ value, label })),
  ];

  return (
    <AppShell title="Training | Training Calendar">
      <section className="flex flex-col gap-6 rounded-3xl border border-rose-50 bg-white p-5">
        <header className="flex flex-col justify-between gap-5 xl:flex-row xl:items-end">
          <div className="min-w-0 flex-1">
            <h1 className="text-3xl font-medium text-gray-600">Training Calendar</h1>
            <p className="mt-1 text-sm text-zinc-950/60">All approved training will be shown here.</p>
          </div>
          <div className="grid w-full gap-3 sm:grid-cols-2 xl:w-auto xl:grid-cols-[15rem_11rem_11rem_11rem]">
            <Input
              label="Search Course"
              placeholder="Example: Data Analytics"
              leftIcon="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <Dropdown
              label="Training Room"
              value={roomId}
              onChange={(val) => setRoomId(val)}
              options={roomOptions}
              className="w-full"
            />
            <Dropdown
              label="Trainer"
              value={trainerId}
              onChange={(val) => setTrainerId(val)}
              options={trainerOptions}
              className="w-full"
            />
            <Dropdown
              label="Class Type"
              value={trainingType}
              onChange={(val) => setTrainingType(val)}
              options={typeOptions}
              className="w-full"
            />
          </div>
        </header>

        <div className="flex flex-col justify-between gap-3 border-b border-rose-50 pb-4 sm:flex-row sm:items-center">
          <h2 className="flex items-center gap-2 text-base font-medium text-rose-600">
            <LordIcon src="calendar-dots" size={20} colors="primary:#de1641,secondary:#de1641" />
            {monthLabel}
          </h2>
          <div className="flex items-center gap-3">
            <Button variant="ghost" leftIcon="chevron-left" onClick={() => changeMonth(-1)}>
              Previous Month
            </Button>
            <Button rightIcon="chevron-right" onClick={() => changeMonth(1)}>
              Next Month
            </Button>
          </div>
        </div>

        {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-600">{error}</p>}
        <div className="overflow-x-auto">
          <div className="min-w-[920px]">
            <div className="grid grid-cols-7 gap-3 pb-3">
              {WEEKDAYS.map((day) => (
                <div key={day} className="px-3 text-xs text-zinc-950/60 font-medium">
                  {day}
                </div>
              ))}
            </div>
            {loading ? (
              <div role="status" className="py-12 text-center text-sm text-zinc-500">
                Loading Training Calendar...
              </div>
            ) : (
              <div className="grid grid-cols-7 gap-3">
                {days.map((day) => {
                  const key = dateKey(day);
                  const currentMonth = day.getMonth() === month.getMonth();
                  const isToday = key === today;
                  const classes = classesByDate.get(key) ?? [];
                  const bookings = trainerBookingsByDate.get(key) ?? [];
                  const unavailableDates = trainerUnavailableDatesByDate.get(key) ?? [];
                  const roomBookings = roomBookingsByDate.get(key) ?? [];
                  return (
                    <div
                      key={key}
                      className={`relative min-h-32 rounded-[20px] border p-2.5 shadow-[0px_2px_4px_0px_rgba(0,0,0,0.05)] ${
                        isToday
                          ? "border-rose-600 bg-gradient-to-b from-neutral-50 to-red-100"
                          : "border-zinc-950/20 bg-neutral-50"
                      } ${currentMonth ? "" : "opacity-40"}`}
                    >
                      <div className="mb-2 flex h-4 items-center justify-between text-sm font-medium text-neutral-800">
                        <span>{day.getDate()}</span>
                        {isToday && <span className="text-xs text-rose-600 font-semibold">Today</span>}
                      </div>
                      <div className="flex flex-col gap-1">
                        {classes.map(renderClassEvent)}
                        {bookings.map(renderTrainerBooking)}
                        {unavailableDates.map(renderTrainerUnavailableDate)}
                        {roomBookings.map(renderRoomBooking)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {selectedTrainingId && (
        <div
          role="dialog"
          aria-modal="true"
          className={`fixed inset-0 z-[90] flex justify-end bg-zinc-950/30 backdrop-blur-[1px] ${
            isDetailClosing ? "animate-fade-out" : "animate-fade-in"
          }`}
          onClick={handleCloseDetail}
        >
          <aside
            aria-label="Training details"
            className={`relative z-10 flex h-full w-full max-w-[26rem] flex-col justify-between overflow-hidden border-l border-gray-200 bg-white p-6 shadow-xl ${
              isDetailClosing ? "animate-slide-out-right" : "animate-slide-in-right"
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex min-h-0 flex-col gap-6">
              <div className="flex items-start gap-3">
                <IconButton
                  icon="close"
                  label="Close Training details"
                  onClick={handleCloseDetail}
                />
                <div>
                  <h2 className="text-2xl font-medium text-gray-600">Manage Training</h2>
                  {trainingDetail && <p className="mt-1 text-xs text-zinc-500">{trainingDetail.training.name}</p>}
                </div>
              </div>
              <div
                className="flex rounded-full border border-rose-600 bg-neutral-50 p-1"
                role="tablist"
                aria-label="Training detail sections"
              >
                <Button
                  role="tab"
                  aria-selected={detailTab === "FORM"}
                  variant={detailTab === "FORM" ? "primary" : "ghost"}
                  size="sm"
                  className="flex-1"
                  leftIcon="file-text"
                  onClick={() => setDetailTab("FORM")}
                >
                  Form Details
                </Button>
                <Button
                  role="tab"
                  aria-selected={detailTab === "PARTICIPANT"}
                  variant={detailTab === "PARTICIPANT" ? "primary" : "ghost"}
                  size="sm"
                  className="flex-1"
                  leftIcon="users"
                  onClick={() => setDetailTab("PARTICIPANT")}
                >
                  Participant
                </Button>
              </div>
              {detailLoading && (
                <p role="status" className="py-8 text-center text-sm text-zinc-500">
                  Loading Training details...
                </p>
              )}
              {detailError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-600">{detailError}</p>}
              {trainingDetail && !detailLoading && (
                <div className="min-h-0 space-y-6 overflow-y-auto pr-1">
                  <section className="space-y-3">
                    <h3 className="font-medium text-rose-600">Course Detail</h3>
                    <div className="space-y-3 rounded-xl border border-rose-50 bg-neutral-50 p-3">
                      <div className="flex items-center gap-3">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-red-400 to-orange-600 text-white">
                          <LordIcon src="book" size={20} colors="primary:#ffffff,secondary:#ffffff" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-gray-600">
                            {trainingDetail.training.course_name}
                          </p>
                          <p className="flex items-center gap-1 text-xs font-medium text-rose-600">
                            <LordIcon src="users" size={14} colors="primary:#de1641,secondary:#de1641" />
                            {trainingDetail.training.expected_students ?? participants.length} Students
                          </p>
                        </div>
                        <Badge variant="neutral">
                          Type: {TYPE_LABELS[trainingDetail.training.training_type] ?? trainingDetail.training.training_type}
                        </Badge>
                      </div>
                      <div className="border-t border-zinc-950/20" />
                      <p className="font-medium text-gray-600">
                        Class Code: <span className="text-rose-600">{trainingDetail.training.class_code || "-"}</span>
                      </p>
                    </div>
                  </section>
                  {detailTab === "FORM" ? (
                    <>
                      <section className="space-y-3">
                        <h3 className="font-medium text-rose-600">Training Account</h3>
                        <div className="rounded-xl border border-rose-50 bg-neutral-50 p-3">
                          <div className="flex items-center gap-3">
                            <LordIcon src="building" size={20} colors="primary:#de1641,secondary:#de1641" />
                            <div>
                              <p className="font-medium text-gray-600">{trainingDetail.training.account_name}</p>
                              <p className="text-sm text-zinc-950/60">{trainingDetail.training.industry_name ?? "-"}</p>
                            </div>
                          </div>
                          <div className="mt-3 space-y-1 border-t border-rose-100 pt-3 text-sm text-zinc-600">
                            <p>
                              PIC: <span className="font-medium text-gray-700">{trainingDetail.training.pic_name ?? "-"}</span>
                            </p>
                            <p className="break-all">
                              PIC Email:{" "}
                              <span className="font-medium text-gray-700">{trainingDetail.training.pic_email ?? "-"}</span>
                            </p>
                            <p>
                              Trainer:{" "}
                              <span className="font-medium text-gray-700">
                                {trainingDetail.training.trainer_name ?? "-"}
                              </span>
                            </p>
                          </div>
                        </div>
                      </section>
                      <section className="space-y-3">
                        <h3 className="font-medium text-rose-600">Room</h3>
                        <div className="rounded-xl border border-rose-50 bg-neutral-50 p-3">
                          <div className="flex items-center gap-3">
                            <LordIcon src="building" size={20} colors="primary:#de1641,secondary:#de1641" />
                            <div>
                              <p className="font-medium text-gray-600">
                                {trainingDetail.training.room_name ?? "External / Online"}
                              </p>
                              <p className="text-sm text-zinc-950/60">
                                {trainingDetail.training.room_capacity
                                  ? `${trainingDetail.training.room_capacity} Capacity`
                                  : trainingDetail.training.training_type.includes("ONLINE")
                                    ? "Online training"
                                    : "Client location"}
                              </p>
                            </div>
                          </div>
                          <p className="mt-3 border-t border-rose-100 pt-3 text-xs text-blue-600">
                            {trainingDetail.training.training_dates
                              ?.split(",")
                              .map((date) => displayDate(date.trim()))
                              .join(", ") ?? "-"}
                          </p>
                        </div>
                      </section>
                      <section className="space-y-3">
                        <div className="flex items-center gap-2">
                          <LordIcon src="file-text" size={18} colors="primary:#4b5563,secondary:#9ca3af" />
                          <h3 className="font-medium text-gray-600">Request Form</h3>
                        </div>
                        <div className="space-y-2">
                          {trainingDetail.form.attachments.length ? (
                            trainingDetail.form.attachments.map((asset) => (
                              <a
                                key={asset.id}
                                href={asset.download_url}
                                target="_blank"
                                rel="noreferrer"
                                className="flex items-center justify-between gap-2 rounded-xl border border-rose-50 bg-neutral-50 p-3 transition-colors hover:bg-rose-50/50"
                              >
                                <span className="min-w-0">
                                  <span className="block truncate text-sm font-medium text-gray-600">
                                    {asset.file_name}
                                  </span>
                                  <span className="text-xs font-medium text-rose-600">
                                    {(asset.file_size / 1024 / 1024).toFixed(1)} MB
                                  </span>
                                </span>
                                <LordIcon src="arrow-right" size={16} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                              </a>
                            ))
                          ) : (
                            <p className="text-sm text-zinc-500">No Request Form attachment</p>
                          )}
                          <div className="rounded-xl border border-rose-50 bg-neutral-50 p-3">
                            <p className="font-medium text-gray-600">
                              Request Form: {trainingDetail.form.item.request_form_number}
                            </p>
                          </div>
                        </div>
                      </section>
                    </>
                  ) : (
                    <section className="space-y-3">
                      <h3 className="font-medium text-rose-600">All Participant ({participants.length})</h3>
                      <div className="space-y-3">
                        {participants.length ? (
                          participants.map((participant) => (
                            <div key={participant.id} className="flex items-center gap-3 border-b border-rose-50 pb-3">
                              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-red-400 to-orange-600 text-sm font-medium text-white">
                                {initials(participant.name)}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-gray-600">{participant.name}</p>
                                <p className="truncate text-sm text-zinc-950/60">
                                  {participant.email ?? "Email unavailable"}
                                </p>
                                <p className="truncate text-xs text-zinc-500">{participant.account_name ?? ""}</p>
                              </div>
                            </div>
                          ))
                        ) : (
                          <p className="rounded-xl bg-neutral-50 p-4 text-center text-sm text-zinc-500">
                            No participants added yet.
                          </p>
                        )}
                      </div>
                    </section>
                  )}
                </div>
              )}
            </div>
            <div className="pt-4">
              <Button
                className="w-full"
                rightIcon="arrow-right"
                disabled={!trainingDetail}
                onClick={() => router.push(`/admin/trainings?trainingId=${encodeURIComponent(selectedTrainingId)}`)}
              >
                Go Manage Training
              </Button>
            </div>
          </aside>
        </div>
      )}
    </AppShell>
  );
}
