"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { Checkbox } from "@mis/ui/checkbox";
import { DatePicker } from "@mis/ui/date-picker";
import { Dropdown } from "@mis/ui/dropdown";
import { EmptyState } from "@mis/ui/empty-state";
import { IconButton } from "@mis/ui/icon-button";
import { InfoBox } from "@mis/ui/info-box";
import { Input } from "@mis/ui/input";
import { LordIcon } from "@mis/ui/lord-icon";
import { Modal } from "@mis/ui/modal";
import { Pagination } from "@mis/ui/pagination";
import { useApi } from "@/hooks/use-api";
import { useToast } from "@mis/ui/toast";
import { normalizeCalendarDates } from "@/lib/normalize-calendar-dates";
import { formatDate } from "@/lib/date-format";
import { CircleAlert } from "lucide-react";

type Item = {
  id: string;
  request_form_number: string;
  training_id?: string | null;
  form_type?: "REQUEST" | "REGISTRATION";
  status: "DRAFT" | "WAITING" | "REVISION" | "APPROVED" | "CANCELLED";
  account_id: string;
  account_name: string;
  pic_name: string;
  quotation_code: string | null;
  po_reference: string | null;
  course_count: number;
  requested_course: string | null;
  delivery_type: string | null;
  students: number | null;
  allocated_students?: number;
  remaining_students?: number;
  training_count?: number;
  sla_due_at?: string | null;
  is_overdue?: boolean;
  requested_dates: string | null;
  created_at: string;
  updated_at: string;
};

type Detail = {
  item: Item & {
    review_note?: string | null;
    training_title?: string | null;
    industry_name?: string | null;
    pic_email?: string | null;
    account_address?: string | null;
    account_fax_number?: string | null;
    pic_phone_number?: string | null;
    field_pic_name?: string | null;
    field_pic_number?: string | null;
    quotation_id?: string | null;
    quotation_class_type?: string | null;
  };
  courses: Array<Record<string, unknown>>;
  attachments: Array<{ id: string; file_name: string; file_size: number; download_url: string }>;
  account?: { id: string; name: string } | null;
  industry?: { id: string; name: string } | null;
};

type RegistrationStudent = { number: number; name: string; email: string };

function parseRegistrationStudents(value: unknown): RegistrationStudent[] {
  const names = new Map<number, string>();
  const emails = new Map<number, string>();
  for (const line of String(value ?? "").split("\n").map((item) => item.trim())) {
    const nameMatch = line.match(/^Student Name (\d+):\s*(.*)$/i);
    if (nameMatch) {
      names.set(Number(nameMatch[1]), nameMatch[2] === "-" ? "" : nameMatch[2]);
      continue;
    }
    const emailMatch = line.match(/^Student (\d+)(?:\s*\(Primary\))?:\s*(.*)$/i);
    if (emailMatch) emails.set(Number(emailMatch[1]), emailMatch[2] === "-" ? "" : emailMatch[2]);
  }
  return [...new Set([...names.keys(), ...emails.keys()])]
    .sort((a, b) => a - b)
    .map((number) => ({ number, name: names.get(number) ?? "", email: emails.get(number) ?? "" }));
}

function parseTrainingHours(value: unknown): string {
  const match = String(value ?? "").split("\n").map((item) => item.trim())
    .find((line) => /^Training Hours:/i.test(line));
  return match?.replace(/^Training Hours:\s*/i, "") ?? "";
}

function displayRequestChecklistInstruction(value: string): string {
  return value.replace(
    /^Has (Souvenir|Hardcopy Certificate|Hardcopy Manual Book|Training Report):\s*Yes$/i,
    "$1"
  );
}

type ApprovalOptions = {
  trainers: Array<{
    id: string;
    name: string;
    email: string | null;
    status: string;
    rating: number;
    booking_conflicts: Array<{ id: string; date: string; reason: string; detail_booking: string }>;
    unavailable_conflicts: Array<{ id: string; date: string; reason: string }>;
  }>;
  rooms: Array<{ id: string; room_code: string; name: string; capacity: number; facilities: string | null; is_available?: boolean }>;
  books: Array<{ id: string; version: string; file_url?: string | null }>;
  syllabuses?: Array<{ id: string; version: string; file_url?: string | null }>;
  roomRequired: boolean;
  sessions: string[];
  requestedStudents: number;
  allocatedStudents: number;
  remainingStudents: number;
  existingTrainings: Array<{ id: string; class_code: string; expected_students: number }>;
  existingClassCandidates?: Array<{
    id: string;
    class_code: string;
    name: string;
    status: string;
    training_type: string;
    expected_students: number;
    trainer_name: string | null;
    trainer_id: string | null;
    co_trainer_ids: string[];
    room_id: string | null;
    room_name: string | null;
    room_capacity: number | null;
    training_dates: string | null;
    can_fit: boolean;
    max_capacity: number | null;
    remaining_capacity: number | null;
  }>;
};

type AllocationSelection = { key: string; trainerId: string; roomId: string; coTrainerIds: string[] };

type TrainingItem = {
  id: string;
  name: string;
  request_form_number: string;
  account_name: string;
  course_name: string;
  pic_name: string | null;
  trainer_name: string | null;
  room_name: string | null;
  training_type: string;
  class_format?: "ONLINE" | "OFFLINE" | "INHOUSE" | "HYBRID";
  expected_students: number | null;
  training_dates: string | null;
  session_count?: number;
  low_attendance_count?: number;
  status: string;
  class_code?: string;
  is_merged?: boolean;
  merged_into_class_code?: string | null;
  trainer_report_note?: string | null;
};

type TrainingDetail = {
  training: TrainingItem & {
    account_id: string;
    request_form_id: string;
    course_id: string;
    class_code: string;
    room_capacity: number | null;
    industry_name: string | null;
    pic_email: string | null;
    is_merged?: boolean;
    merged_into_class_code?: string | null;
    merged_into_training_id?: string | null;
    merged_into_training_name?: string | null;
    trainer_id?: string | null;
    co_trainers?: Array<{ id: string; name: string }>;
    co_trainer_ids?: string[];
    trainer_options?: Array<{ id: string; name: string; email: string | null; rating: number; is_booked?: boolean }>;
    room_id?: string | null;
    room_options?: Array<{ id: string; room_code: string; name: string; capacity: number; facilities?: string | null; is_booked?: boolean }>;
    book_id: string | null;
    book_label: string | null;
    book_url?: string | null;
    book_options: Array<{ id: string; label: string; file_url?: string | null }>;
    syllabus_id?: string | null;
    syllabus_label?: string | null;
    syllabus_url?: string | null;
    syllabus_options?: Array<{ id: string; label: string; file_url?: string | null }>;
  };
  form: Detail;
  forms?: Detail[];
  sessions: Array<{ id: string; session_number: number; starts_at: string; ends_at: string; class_location: string | null }>;
};

type Participant = {
  id: string;
  delivery_mode: "ONLINE" | "OFFLINE" | null;
  student_id: string | null;
  student_subject: string | null;
  name: string;
  email: string | null;
  company_role: string | null;
  account_name: string | null;
  total_sessions?: number;
  attended_sessions?: number;
  absent_sessions?: number;
  attendance_percentage?: number;
  is_low_attendance?: boolean;
};

type StudentOption = {
  id: string;
  name: string;
  email: string;
  company_role: string | null;
  account_name: string;
};


const formName = (item: Item) => (item.form_type === "REGISTRATION" ? "Registration Form" : "Request Form");

const deliveryLabel = (value: unknown) =>
  ({
    ONLINE: "Online",
    OFFLINE: "Offline",
    HYBRID: "Hybrid",
    PUBLIC: "Public",
    PRIVATE: "Private",
    INHOUSE: "In-house",
    ONLINE_PUBLIC: "Online Public",
    ONLINE_PRIVATE: "Online Private",
  } as Record<string, string>)[String(value)] ?? String(value ?? "-");

const statusLabel = (value: Item["status"]) =>
  ({ DRAFT: "Draft", WAITING: "Waiting", REVISION: "Declined", APPROVED: "Approved", CANCELLED: "Cancelled" })[value];

const statusVariant = (value: Item["status"]) =>
  value === "WAITING" ? ("warning" as const) : value === "APPROVED" ? ("success" as const) : value === "REVISION" || value === "CANCELLED" ? ("danger" as const) : ("neutral" as const);

function formatDates(values: string[]) {
  const sorted = normalizeCalendarDates(values);
  if (!sorted.length) return "-";
  return sorted.map(formatDate).join(", ");
}

function computeSessionDurationHours(startsAt: string, endsAt: string) {
  const start = new Date(startsAt).getTime();
  const end = new Date(endsAt).getTime();
  if (isNaN(start) || isNaN(end) || end <= start) return 0;
  return Math.round(((end - start) / (1000 * 60 * 60)) * 10) / 10;
}

const datesFromItem = (item: Item) => (item.requested_dates ? item.requested_dates.split(",") : []);

const dateRange = (course: Record<string, unknown>) =>
  formatDates(((course.sessions as Array<Record<string, string>> | undefined) ?? []).map((session) => String(session.date).slice(0, 10)));

function QuotationPreviewCard({
  quotationCode,
  accountName,
  accountAddress,
  accountFaxNumber,
  picName,
  picEmail,
  picPhoneNumber,
  courseName,
  courseType,
  amountStudent,
  requestedDate,
}: {
  quotationCode: string;
  accountName: string;
  accountAddress?: string | null;
  accountFaxNumber?: string | null;
  picName: string;
  picEmail: string;
  picPhoneNumber?: string | null;
  courseName: string;
  courseType: string;
  amountStudent: string | number;
  requestedDate: string;
}) {
  return (
    <div className="w-full rounded-2xl bg-[#FFFAFB] p-4 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB] border border-rose-50 flex flex-col justify-center items-start gap-4 overflow-hidden">
      <div className="self-stretch inline-flex justify-between items-center gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="size-10 px-3 py-2.5 bg-radial-[at_50%_0%] from-red-400 to-rose-600 rounded-full flex justify-center items-center gap-3 shrink-0">
            <LordIcon src="receipt" size={20} colors="primary:#ffffff,secondary:#ffffff" />
          </div>
          <div className="flex-1 inline-flex flex-col justify-center items-start min-w-0">
            <div className="self-stretch truncate text-gray-700 text-base font-medium font-sans">
              {quotationCode || "-"}
            </div>
            <div className="self-stretch truncate text-zinc-950/60 text-sm font-medium font-sans">
              {accountName || "-"}
            </div>
          </div>
        </div>
        <Badge variant="success" showDot>
          Approved
        </Badge>
      </div>
      <div className="self-stretch h-px bg-zinc-950/10" />
      <div className="self-stretch flex flex-col justify-start items-start gap-3 text-sm">
        <div className="self-stretch flex justify-between items-start gap-4">
          <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
            <LordIcon src="building" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
            <span className="font-sans">Company Address</span>
          </div>
          <div className="flex-1 text-gray-700 font-medium font-sans text-right break-words">
            {accountAddress || "-"}
          </div>
        </div>
        <div className="self-stretch flex justify-between items-center gap-4">
          <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
            <LordIcon src="telephone" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
            <span className="font-sans">Fax Number</span>
          </div>
          <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right">
            {accountFaxNumber || "-"}
          </div>
        </div>
        <div className="self-stretch h-px bg-zinc-950/10" />
        <div className="self-stretch flex justify-between items-center gap-4">
          <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
            <LordIcon src="avatar-circle" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
            <span className="font-sans">PIC</span>
          </div>
          <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right">
            {picName || "-"}
          </div>
        </div>
        <div className="self-stretch flex justify-between items-center gap-4">
          <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
            <LordIcon src="mail" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
            <span className="font-sans">PIC Email</span>
          </div>
          <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right">
            {picEmail || "-"}
          </div>
        </div>
        <div className="self-stretch flex justify-between items-center gap-4">
          <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
            <LordIcon src="smartphone" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
            <span className="font-sans">PIC Number</span>
          </div>
          <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right">
            {picPhoneNumber || "-"}
          </div>
        </div>
        <div className="self-stretch h-px bg-zinc-950/10" />
        <div className="self-stretch flex justify-between items-center gap-4">
          <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
            <LordIcon src="book" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
            <span className="font-sans">Course</span>
          </div>
          <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right">
            {courseName || "-"}
          </div>
        </div>
        <div className="self-stretch flex justify-between items-center gap-4">
          <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
            <LordIcon src="figures" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
            <span className="font-sans">Class Category</span>
          </div>
          <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right">
            {courseType || "-"}
          </div>
        </div>
        <div className="self-stretch flex justify-between items-center gap-4">
          <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
            <LordIcon src="users" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
            <span className="font-sans">Amount Student</span>
          </div>
          <div className="flex-1 text-gray-700 font-medium font-sans text-right">
            {amountStudent || "-"}
          </div>
        </div>
        <div className="self-stretch flex justify-between items-center gap-4">
          <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
            <LordIcon src="calendar-dots" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
            <span className="font-sans">Requested Date</span>
          </div>
          <div className="flex-1 text-gray-700 font-medium font-sans text-right">
            {requestedDate || "-"}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function RequestFormReviewPage() {
  const api = useApi();
  const { showToast } = useToast();
  const [items, setItems] = useState<Item[]>([]);
  const [trainings, setTrainings] = useState<TrainingItem[]>([]);
  const [trainingDetail, setTrainingDetail] = useState<TrainingDetail | null>(null);
  const [selectedFormIndex, setSelectedFormIndex] = useState(0);
  const [bookAssignmentId, setBookAssignmentId] = useState("");
  const [bookAssignmentBusy, setBookAssignmentBusy] = useState(false);
  const [bookAssignmentError, setBookAssignmentError] = useState("");
  const [isChangingBook, setIsChangingBook] = useState(false);
  const [trainerAssignmentId, setTrainerAssignmentId] = useState("");
  const [trainerAssignmentBusy, setTrainerAssignmentBusy] = useState(false);
  const [trainerAssignmentError, setTrainerAssignmentError] = useState("");
  const [isChangingTrainer, setIsChangingTrainer] = useState(false);
  const [keepPreviousAsCoTrainer, setKeepPreviousAsCoTrainer] = useState(true);
  const [coTrainerSelection, setCoTrainerSelection] = useState<string[]>([]);
  const [coTrainerBusy, setCoTrainerBusy] = useState(false);
  const [coTrainerError, setCoTrainerError] = useState("");
  const [isChangingCoTrainers, setIsChangingCoTrainers] = useState(false);
  const [roomAssignmentId, setRoomAssignmentId] = useState("");
  const [roomAssignmentBusy, setRoomAssignmentBusy] = useState(false);
  const [roomAssignmentError, setRoomAssignmentError] = useState("");
  const [isChangingRoom, setIsChangingRoom] = useState(false);
  const [isTrainingDetailClosing, setIsTrainingDetailClosing] = useState(false);
  const [trainingDetailTab, setTrainingDetailTab] = useState<"FORM" | "PARTICIPANT">("FORM");
  const [participants, setParticipants] = useState<Participant[]>([]);
  const lowAttendanceCount = useMemo(
    () =>
      participants.filter(
        (p) => Boolean(p.is_low_attendance || ((p.attendance_percentage ?? 100) < 50 && (p.total_sessions ?? 0) > 0))
      ).length,
    [participants]
  );
  const sortedParticipants = useMemo(() => {
    return [...participants].sort((a, b) => {
      const aIsLow = Boolean(a.is_low_attendance || ((a.attendance_percentage ?? 100) < 50 && (a.total_sessions ?? 0) > 0));
      const bIsLow = Boolean(b.is_low_attendance || ((b.attendance_percentage ?? 100) < 50 && (b.total_sessions ?? 0) > 0));
      if (aIsLow && !bIsLow) return -1;
      if (!aIsLow && bIsLow) return 1;
      return a.name.localeCompare(b.name);
    });
  }, [participants]);
  const sessionSummary = useMemo(() => {
    if (!trainingDetail?.sessions?.length) {
      return { completedHours: 0, totalPlannedHours: 0, finishedCount: 0, totalCount: 0 };
    }
    const now = Date.now();
    let totalPlannedHours = 0;
    let completedHours = 0;
    let finishedCount = 0;

    trainingDetail.sessions.forEach((s) => {
      const hours = computeSessionDurationHours(s.starts_at, s.ends_at);
      totalPlannedHours += hours;
      const end = new Date(s.ends_at).getTime();
      const isFinished = trainingDetail.training.status === "COMPLETED" || (!isNaN(end) && end <= now);
      if (isFinished) {
        completedHours += hours;
        finishedCount += 1;
      }
    });

    return {
      completedHours: Math.round(completedHours * 10) / 10,
      totalPlannedHours: Math.round(totalPlannedHours * 10) / 10,
      finishedCount,
      totalCount: trainingDetail.sessions.length,
    };
  }, [trainingDetail]);
  const [participantModalOpen, setParticipantModalOpen] = useState(false);
  const [participantAccountFilter, setParticipantAccountFilter] = useState("ALL");
  const [participantOptions, setParticipantOptions] = useState<StudentOption[]>([]);
  const [participantSearch, setParticipantSearch] = useState("");
  const [participantDropdownOpen, setParticipantDropdownOpen] = useState(false);
  const [participantIds, setParticipantIds] = useState<string[]>([]);
  const [participantModes, setParticipantModes] = useState<Record<string, "ONLINE" | "OFFLINE" | "">>({});
  const [participantError, setParticipantError] = useState("");
  const [participantBusy, setParticipantBusy] = useState(false);
  const [cancelTrainingOpen, setCancelTrainingOpen] = useState(false);
  const [cancelTrainingBusy, setCancelTrainingBusy] = useState(false);
  const [cancelTrainingError, setCancelTrainingError] = useState("");
  const [trainingTotal, setTrainingTotal] = useState(0);
  const [trainingSearch, setTrainingSearch] = useState("");
  const [trainingStatus, setTrainingStatus] = useState("ALL");
  const [trainingSessionDate, setTrainingSessionDate] = useState("");
  const [activeTab, setActiveTab] = useState<"TRAININGS" | "REQUESTED">("TRAININGS");
  const searchParams = useSearchParams();
  const requestedTab = searchParams.get("tab") === "requested";

  useEffect(() => {
    setActiveTab(requestedTab ? "REQUESTED" : "TRAININGS");
  }, [requestedTab]);

  const [accounts, setAccounts] = useState<Array<{ id: string; name: string }>>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState("WAITING");
  const [accountFilter, setAccountFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [detail, setDetail] = useState<Detail | null>(null);
  const [approvalOptions, setApprovalOptions] = useState<ApprovalOptions | null>(null);
  const [allocationSelections, setAllocationSelections] = useState<AllocationSelection[]>([]);
  const [bookId, setBookId] = useState("");
  const [note, setNote] = useState("");
  const [approvalOpen, setApprovalOpen] = useState(false);
  const [approvalMode, setApprovalMode] = useState<"NEW" | "EXISTING">("NEW");
  const [selectedTargetTrainingId, setSelectedTargetTrainingId] = useState<string>("");
  const [existingCoTrainerIds, setExistingCoTrainerIds] = useState<string[]>([]);
  const [declineOpen, setDeclineOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dialogError, setDialogError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const query = new URLSearchParams({
        page: String(page),
        pageSize: "8",
        status: statusFilter,
        accountId: accountFilter,
        search,
      });
      const result = await api<{ items: Item[]; accounts: Array<{ id: string; name: string }>; total: number }>(
        `/api/v1/internal/request-form-review?${query}`
      );
      setItems(result.items);
      setAccounts(result.accounts);
      setTotal(result.total);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load requested training");
    } finally {
      setLoading(false);
    }
  }, [api, page, statusFilter, accountFilter, search]);

  useEffect(() => {
    if (activeTab === "REQUESTED") {
      void load();
      const timer = window.setInterval(() => void load(), 60_000);
      return () => window.clearInterval(timer);
    }
  }, [activeTab, load]);

  const loadTrainings = useCallback(async () => {
    setLoading(true);
    try {
      const query = new URLSearchParams({
        page: String(page),
        pageSize: "8",
        search: trainingSearch,
        status: trainingStatus,
        sessionDate: trainingSessionDate,
      });
      const result = await api<{ items: TrainingItem[]; total: number }>(
        `/api/v1/internal/request-form-review/trainings?${query}`
      );
      setTrainings(result.items);
      setTrainingTotal(result.total);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load Training list");
    } finally {
      setLoading(false);
    }
  }, [api, page, trainingSearch, trainingStatus, trainingSessionDate]);

  const openTraining = useCallback(
    async (id: string) => {
      setError("");
      setBookAssignmentId("");
      setBookAssignmentError("");
      setIsChangingBook(false);
      setIsChangingTrainer(false);
      setTrainerAssignmentId("");
      setTrainerAssignmentError("");
      setKeepPreviousAsCoTrainer(true);
      setCoTrainerSelection([]);
      setCoTrainerBusy(false);
      setCoTrainerError("");
      setIsChangingCoTrainers(false);
      setIsChangingRoom(false);
      setRoomAssignmentId("");
      setRoomAssignmentError("");
      setTrainingDetailTab("FORM");
      setSelectedFormIndex(0);
      try {
        const [nextDetail, participantResult] = await Promise.all([
          api<TrainingDetail>(`/api/v1/internal/request-form-review/trainings/${id}/detail`),
          api<{ items: Participant[] }>(`/api/v1/internal/request-form-review/trainings/${id}/participants`),
        ]);
        setTrainingDetail(nextDetail);
        setParticipants(participantResult.items);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Could not load Training details");
      }
    },
    [api]
  );

  const closeTrainingDetail = () => {
    setIsTrainingDetailClosing(true);
    setTimeout(() => {
      setTrainingDetail(null);
      setSelectedFormIndex(0);
      setIsTrainingDetailClosing(false);
    }, 250);
  };



  useEffect(() => {
    const trainingId = new URLSearchParams(window.location.search).get("trainingId");
    if (trainingId) void openTraining(trainingId);
  }, [openTraining]);

  async function beginManageParticipants() {
    if (!trainingDetail) return;
    setParticipantBusy(true);
    setParticipantError("");
    try {
      setParticipantIds(
        participants.map((participant) => participant.student_id).filter((id): id is string => Boolean(id))
      );
      setParticipantModes(Object.fromEntries(participants.filter((participant) => participant.student_id).map((participant) => [participant.student_id!, participant.delivery_mode ?? ""])));
      setParticipantOptions(
        participants
          .filter((person) => person.student_id)
          .map((person) => ({
            id: person.student_id!,
            name: person.name,
            email: person.email ?? "",
            company_role: person.company_role,
            account_name: person.account_name ?? "",
          }))
      );
      setParticipantSearch("");
      setParticipantAccountFilter(
        ["PUBLIC", "ONLINE_PUBLIC"].includes(trainingDetail.training.training_type)
          ? "ALL"
          : trainingDetail.training.account_name
      );
      setParticipantDropdownOpen(false);
      setParticipantModalOpen(true);
    } catch (cause) {
      setParticipantError(cause instanceof Error ? cause.message : "Could not load Students");
    } finally {
      setParticipantBusy(false);
    }
  }

  const isPublicTraining = ["PUBLIC", "ONLINE_PUBLIC"].includes(trainingDetail?.training.training_type ?? "");
  const isPublicOrRegistration = isPublicTraining || trainingDetail?.form.item.form_type === "REGISTRATION";
  const isMergedTraining = Boolean(
    trainingDetail?.training.is_merged ||
    (trainingDetail?.training.status === "CANCELLED" &&
      trainingDetail?.training.trainer_report_note?.includes("Merged into training"))
  );

  const allTrainingForms = useMemo(() => {
    if (!trainingDetail) return [];
    if (trainingDetail.forms && trainingDetail.forms.length > 0) return trainingDetail.forms;
    return trainingDetail.form ? [trainingDetail.form] : [];
  }, [trainingDetail]);

  const activeForm = useMemo(() => {
    if (!allTrainingForms.length) return trainingDetail?.form;
    return allTrainingForms[selectedFormIndex] ?? allTrainingForms[0];
  }, [allTrainingForms, selectedFormIndex]);

  const registeredStudentEmails = useMemo(() => {
    if (!allTrainingForms.length) return [];
    return [
      ...new Set(
        allTrainingForms.flatMap((f) =>
          (f.courses ?? [])
            .flatMap((c) => String(c.special_instruction ?? "").split("\n"))
            .map((l) => l.trim())
            .filter((l) => /^Student \d+(?:\s*\(Primary\))?:\s*(.+)$/i.test(l))
            .map((l) => l.replace(/^Student \d+(?:\s*\(Primary\))?:\s*/i, "").trim())
            .filter((email) => email && email !== "-")
        )
      ),
    ];
  }, [allTrainingForms]);

  const resolvedSessionSchedule = useMemo(() => {
    if (trainingDetail?.training.training_dates) {
      const dates = formatDates(datesFromItem({ requested_dates: trainingDetail.training.training_dates } as Item));
      if (dates && dates !== "-") return dates;
    }
    if (trainingDetail?.sessions?.length) {
      return formatDates(trainingDetail.sessions.map((s) => s.starts_at.slice(0, 10)));
    }
    return "-";
  }, [trainingDetail]);

  const resolvedTrainingHours = useMemo(() => {
    const fromActive = parseTrainingHours(activeForm?.courses?.[0]?.special_instruction);
    if (fromActive) return fromActive;
    const fromForm = parseTrainingHours(trainingDetail?.form?.courses?.[0]?.special_instruction);
    if (fromForm) return fromForm;
    if (trainingDetail?.sessions?.length) {
      const first = trainingDetail.sessions[0];
      if (first.starts_at && first.ends_at) {
        const startTime = first.starts_at.slice(11, 16);
        const endTime = first.ends_at.slice(11, 16);
        if (startTime && endTime) return `${startTime} - ${endTime}`;
      }
    }
    return "-";
  }, [activeForm, trainingDetail]);

  const participantAccountOptions = useMemo(() => {
    if (!isPublicTraining) {
      return [{ label: trainingDetail?.training.account_name ?? "Training Account", value: trainingDetail?.training.account_name ?? "" }];
    }
    const list = Array.from(
      new Set(
        [
          ...(trainingDetail?.training.account_name ? [trainingDetail.training.account_name] : []),
          ...participantOptions.map((s) => s.account_name).filter(Boolean),
          ...accounts.map((a) => a.name).filter(Boolean),
        ]
      )
    ).sort();
    return [
      { label: "All Account", value: "ALL" },
      ...list.map((name) => ({ label: name, value: name })),
    ];
  }, [isPublicTraining, trainingDetail?.training.account_name, participantOptions, accounts]);

  useEffect(() => {
    if (!participantModalOpen || !trainingDetail) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      const query = new URLSearchParams({ search: participantSearch.trim() });
      if (participantAccountFilter !== "ALL") {
        query.set("accountName", participantAccountFilter);
      }
      void api<{ items: StudentOption[] }>(
        `/api/v1/internal/request-form-review/trainings/${trainingDetail.training.id}/student-options?${query}`
      )
        .then((result) => {
          if (!cancelled)
            setParticipantOptions((current) => [
              ...new Map([...current, ...result.items].map((student) => [student.id, student])).values(),
            ]);
        })
        .catch((cause) => {
          if (!cancelled) setParticipantError(cause instanceof Error ? cause.message : "Could not search Students");
        });
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [api, participantModalOpen, participantSearch, participantAccountFilter, trainingDetail]);

  async function saveParticipants() {
    if (!trainingDetail) return;
    setParticipantBusy(true);
    setParticipantError("");
    try {
      const result = await api<{ items: Participant[] }>(
        `/api/v1/internal/request-form-review/trainings/${trainingDetail.training.id}/participants`,
        { method: "PUT", body: JSON.stringify({ studentIds: participantIds, studentModes: participantModes }) }
      );
      setParticipants(result.items);
      setParticipantModalOpen(false);
      showToast("Training participants saved successfully.");
    } catch (cause) {
      setParticipantError(cause instanceof Error ? cause.message : "Could not save participants");
    } finally {
      setParticipantBusy(false);
    }
  }

  async function assignTrainingBook() {
    if (!trainingDetail || !bookAssignmentId || bookAssignmentBusy) return;
    setBookAssignmentBusy(true);
    setBookAssignmentError("");
    try {
      await api(`/api/v1/internal/request-form-review/trainings/${trainingDetail.training.id}/book`, {
        method: "PATCH",
        body: JSON.stringify({ bookId: bookAssignmentId }),
      });
      showToast("Book assigned to Training.");
      await openTraining(trainingDetail.training.id);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Could not assign Book";
      setBookAssignmentError(message);
    } finally {
      setBookAssignmentBusy(false);
    }
  }

  async function changeTrainingTrainer() {
    if (!trainingDetail || !trainerAssignmentId || trainerAssignmentBusy) return;
    const selected = trainingDetail.training.trainer_options?.find((t) => t.id === trainerAssignmentId);
    if (selected?.is_booked) {
      setTrainerAssignmentError("Trainer is already booked on the scheduled training date(s).");
      return;
    }
    setTrainerAssignmentBusy(true);
    setTrainerAssignmentError("");
    try {
      await api(`/api/v1/internal/request-form-review/trainings/${trainingDetail.training.id}/trainer`, {
        method: "PATCH",
        body: JSON.stringify({ trainerId: trainerAssignmentId, keepPreviousAsCoTrainer }),
      });
      showToast("Trainer updated successfully.");
      setIsChangingTrainer(false);
      await openTraining(trainingDetail.training.id);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Could not update Trainer";
      setTrainerAssignmentError(message);
    } finally {
      setTrainerAssignmentBusy(false);
    }
  }

  async function saveTrainingCoTrainers() {
    if (!trainingDetail || coTrainerBusy) return;
    setCoTrainerBusy(true);
    setCoTrainerError("");
    try {
      await api(`/api/v1/internal/request-form-review/trainings/${trainingDetail.training.id}/co-trainers`, {
        method: "PUT",
        body: JSON.stringify({ coTrainerIds: coTrainerSelection }),
      });
      showToast("Co-trainers updated successfully.");
      setIsChangingCoTrainers(false);
      await openTraining(trainingDetail.training.id);
    } catch (cause) {
      setCoTrainerError(cause instanceof Error ? cause.message : "Could not update co-trainers");
    } finally {
      setCoTrainerBusy(false);
    }
  }

  async function changeTrainingRoom() {
    if (!trainingDetail || roomAssignmentBusy) return;
    if (roomAssignmentId) {
      const selected = trainingDetail.training.room_options?.find((r) => r.id === roomAssignmentId);
      if (selected?.is_booked) {
        setRoomAssignmentError("Room is already booked on the scheduled training date(s).");
        return;
      }
    }
    setRoomAssignmentBusy(true);
    setRoomAssignmentError("");
    try {
      await api(`/api/v1/internal/request-form-review/trainings/${trainingDetail.training.id}/room`, {
        method: "PATCH",
        body: JSON.stringify({ roomId: roomAssignmentId || null }),
      });
      showToast("Room updated successfully.");
      setIsChangingRoom(false);
      await openTraining(trainingDetail.training.id);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Could not update Room";
      setRoomAssignmentError(message);
    } finally {
      setRoomAssignmentBusy(false);
    }
  }

  async function cancelTrainingGroup() {
    if (!trainingDetail || trainingDetail.training.status !== "SCHEDULED" || cancelTrainingBusy) return;
    setCancelTrainingBusy(true);
    setCancelTrainingError("");
    try {
      const result = await api<{
        item: { cancelledTrainingCount: number; cancelledRequestFormCount: number };
      }>(`/api/v1/internal/request-form-review/trainings/${trainingDetail.training.id}/cancel`, { method: "PATCH" });
      const trainingCount = result.item.cancelledTrainingCount;
      const formCount = result.item.cancelledRequestFormCount;
      showToast(`${trainingCount} Training batch(es) cancelled. ${formCount} connected Request/Registration Form(s) returned as Cancelled.`);
      setCancelTrainingOpen(false);
      setTrainingDetail(null);
      setParticipants([]);
      setActiveTab("REQUESTED");
      setStatusFilter("CANCELLED");
      setPage(1);
      setTrainingStatus("ALL");
    } catch (cause) {
      setCancelTrainingError(cause instanceof Error ? cause.message : "Could not cancel Training");
    } finally {
      setCancelTrainingBusy(false);
    }
  }

  useEffect(() => {
    if (activeTab === "TRAININGS") {
      void loadTrainings();
      const timer = window.setInterval(() => void loadTrainings(), 60_000);
      return () => window.clearInterval(timer);
    }
  }, [activeTab, loadTrainings]);

  // Deep links from dashboard notifications and training calendar.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("tab")?.toLowerCase() === "requested") setActiveTab("REQUESTED");
    const requestFormId = params.get("requestFormId");
    if (requestFormId) void open(requestFormId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function open(id: string) {
    try {
      setDialogError("");
      setDetail(await api<Detail>(`/api/v1/internal/request-form-review/${id}`));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load request details");
    }
  }

  async function beginApproval() {
    if (!detail) return;
    setBusy(true);
    setDialogError("");
    try {
      const options = await api<ApprovalOptions>(`/api/v1/internal/request-form-review/${detail.item.id}/approval-options`);
      setApprovalOptions(options);

      const remainingStudents = options.remainingStudents ?? 0;
      const availableRooms = options.roomRequired ? (options.rooms ?? []).filter((r) => r.is_available !== false) : [];
      const canSingleFit = !options.roomRequired || availableRooms.some((r) => Number(r.capacity) >= remainingStudents);
      const totalAvailableCapacity = availableRooms.reduce((sum, r) => sum + Number(r.capacity), 0);
      const canSplit = !canSingleFit && totalAvailableCapacity >= remainingStudents;

      if (canSplit) {
        setAllocationSelections([
          { key: crypto.randomUUID(), trainerId: "", roomId: "", coTrainerIds: [] },
          { key: crypto.randomUUID(), trainerId: "", roomId: "", coTrainerIds: [] },
        ]);
      } else {
        setAllocationSelections([{ key: crypto.randomUUID(), trainerId: "", roomId: "", coTrainerIds: [] }]);
      }

      setBookId("");
      setApprovalMode("NEW");
      setSelectedTargetTrainingId("");
      setExistingCoTrainerIds([]);
      setApprovalOpen(true);
    } catch (cause) {
      setDialogError(cause instanceof Error ? cause.message : "Could not load approval options");
    } finally {
      setBusy(false);
    }
  }

  async function approve() {
    if (!detail || !approvalOptions) return;

    if (detail.item.form_type === "REGISTRATION" && approvalMode === "EXISTING") {
      if (!selectedTargetTrainingId) return;
      const targetCandidate = approvalOptions.existingClassCandidates?.find(
        (c) => c.id === selectedTargetTrainingId
      );
      if (targetCandidate && !targetCandidate.can_fit) {
        setDialogError("The selected Training room does not have enough capacity for these participants.");
        return;
      }
      setBusy(true);
      setDialogError("");
      try {
        await api<{ item: { allocatedThisAction: number; remainingStudents: number; status: Item["status"] } }>(
          `/api/v1/internal/request-form-review/${detail.item.id}/approve`,
          {
            method: "PATCH",
            body: JSON.stringify({
              mode: "EXISTING",
              targetTrainingId: selectedTargetTrainingId,
              coTrainerIds: existingCoTrainerIds,
            }),
          }
        );
        showToast(
          `${formName(detail.item)} participants joined into ${targetCandidate?.class_code ?? "existing class"} successfully.`
        );
        setApprovalOpen(false);
        setDetail(null);
        await load();
      } catch (cause) {
        setDialogError(cause instanceof Error ? cause.message : "Could not merge into existing class");
      } finally {
        setBusy(false);
      }
      return;
    }

    if (
      !allocationSelections.length ||
      allocationSelections.some((selection) => !selection.trainerId || (approvalOptions.roomRequired && !selection.roomId))
    )
      return;
    setBusy(true);
    setDialogError("");
    try {
      const result = await api<{ item: { allocatedThisAction: number; remainingStudents: number; status: Item["status"] } }>(`/api/v1/internal/request-form-review/${detail.item.id}/approve`, {
        method: "PATCH",
        body: JSON.stringify({
          allocations: allocationSelections.map((selection) => ({
            trainerId: selection.trainerId,
            roomId: approvalOptions.roomRequired ? selection.roomId : null,
            coTrainerIds: selection.coTrainerIds,
          })),
          bookId: bookId || null,
        }),
      });
      const remainingStudents = result.item.remainingStudents;
      showToast(remainingStudents > 0
        ? `${result.item.allocatedThisAction} participants allocated. ${remainingStudents} remain on the Request Form.`
        : `${formName(detail.item)} fully allocated and approved successfully.`);
      setApprovalOpen(false);
      setDetail(null);
      await load();
    } catch (cause) {
      setDialogError(cause instanceof Error ? cause.message : "Could not approve Request Form");
    } finally {
      setBusy(false);
    }
  }

  async function rejectImmediately() {
    if (!detail) return;
    setBusy(true);
    setDialogError("");
    try {
      await api(`/api/v1/internal/request-form-review/${detail.item.id}/return`, {
        method: "PATCH",
        body: JSON.stringify({
          note: "Rejected: No available room or combination of rooms can accommodate the requested capacity for the selected dates and time.",
        }),
      });
      showToast(`${formName(detail.item)} rejected due to unavailable room capacity.`);
      setApprovalOpen(false);
      setDetail(null);
      await load();
    } catch (cause) {
      setDialogError(cause instanceof Error ? cause.message : "Could not reject Request Form");
    } finally {
      setBusy(false);
    }
  }

  async function decline() {
    if (!detail || !note.trim()) return;
    setBusy(true);
    setDialogError("");
    try {
      await api(`/api/v1/internal/request-form-review/${detail.item.id}/return`, {
        method: "PATCH",
        body: JSON.stringify({ note }),
      });
      showToast(`${formName(detail.item)} returned for revision successfully.`);
      setDeclineOpen(false);
      setDetail(null);
      setNote("");
      await load();
    } catch (cause) {
      setDialogError(cause instanceof Error ? cause.message : "Could not return Request Form");
    } finally {
      setBusy(false);
    }
  }

  const course = detail?.courses[0];
  let previewRemaining = approvalOptions?.remainingStudents ?? 0;
  const allocationPreview = allocationSelections.map((selection, index) => {
    const room = approvalOptions?.rooms.find((candidate) => candidate.id === selection.roomId);
    const students = approvalOptions?.roomRequired ? Math.min(room?.capacity ?? 0, previewRemaining) : index === 0 ? previewRemaining : 0;
    previewRemaining -= students;
    return { ...selection, room, students };
  });
  const selectedAllocationStudents = allocationPreview.reduce((sum, allocation) => sum + allocation.students, 0);
  const remainingAfterSelection = Math.max(0, (approvalOptions?.remainingStudents ?? 0) - selectedAllocationStudents);
  const selectedTrainerIds = allocationSelections.map((selection) => selection.trainerId).filter(Boolean);
  const duplicateTrainer = new Set(selectedTrainerIds).size !== selectedTrainerIds.length;
  const selectedRoomIds = allocationSelections.map((selection) => selection.roomId).filter(Boolean);
  const duplicateRoom = new Set(selectedRoomIds).size !== selectedRoomIds.length;
  const selectedTrainers = (approvalOptions?.trainers ?? []).filter((trainer) => selectedTrainerIds.includes(trainer.id));
  const hasTrainerBooking = selectedTrainers.some((trainer) =>
    trainer.booking_conflicts.some((conflict) => conflict.reason !== "TRAINING_CLASS")
  );
  const hasTrainerClassConflict = selectedTrainers.some((trainer) =>
    trainer.booking_conflicts.some((conflict) => conflict.reason === "TRAINING_CLASS")
  );
  const hasTrainerConflict = selectedTrainers.some((trainer) => trainer.unavailable_conflicts.length > 0);
  const trainerOptions = [
    { value: "", label: "Pick a Trainer (& Status)" },
    ...(approvalOptions?.trainers ?? []).map((trainer) => {
      const hasClassConflict = trainer.booking_conflicts.some((conflict) => conflict.reason === "TRAINING_CLASS");
      const hasTemporaryBooking = trainer.booking_conflicts.some((conflict) => conflict.reason !== "TRAINING_CLASS");
      const isUnavailable = (trainer.unavailable_conflicts?.length ?? 0) > 0;
      return {
        value: trainer.id,
        disabled: isUnavailable || hasClassConflict,
        label: (
          <span className="flex items-center justify-between gap-2 w-full">
            <span className="truncate">{trainer.name} | {trainer.status} | Rating: {Number(trainer.rating ?? 0).toFixed(1)}/5</span>
            {(hasTemporaryBooking || isUnavailable || hasClassConflict) && (
              <Badge variant="danger" showDot className="shrink-0 text-[10px] px-2 py-0.5">
                {isUnavailable ? "Unavailable" : hasClassConflict ? "Class conflict" : "Booked (will be replaced)"}
              </Badge>
            )}
          </span>
        ),
      };
    }),
  ];
  const choice = (label: string, selected: boolean) => (
    <Checkbox
      key={label}
      label={label}
      checked={selected}
      disabled
    />
  );

  const trainingStatusOptions = [
    { value: "ALL", label: "All Status" },
    { value: "SCHEDULED", label: "Scheduled" },
    { value: "ONGOING", label: "Running" },
    { value: "COMPLETED", label: "Completed" },
    { value: "CANCELLED", label: "Cancelled" },
    { value: "MERGED", label: "Merged" },
  ];

  const accountOptions = [
    { value: "ALL", label: "All Account" },
    ...accounts.map((acc) => ({ value: acc.id, label: acc.name })),
  ];

  const statusFilterOptions = [
    { value: "ALL", label: "All Status" },
    { value: "WAITING", label: "Waiting" },
    { value: "REVISION", label: "Declined" },
    { value: "APPROVED", label: "Approved" },
    { value: "CANCELLED", label: "Cancelled" },
  ];

  const availableRooms = (approvalOptions?.roomRequired ? approvalOptions.rooms.filter((r) => r.is_available !== false) : []) ?? [];
  const totalAvailableCapacity = availableRooms.reduce((sum, r) => sum + Number(r.capacity), 0);
  const remainingReqStudents = approvalOptions?.remainingStudents ?? 0;
  const canSingleRoomFit = !approvalOptions?.roomRequired || availableRooms.some((r) => Number(r.capacity) >= remainingReqStudents);
  const canSplitFit = !canSingleRoomFit && totalAvailableCapacity >= remainingReqStudents;
  const cannotFit = Boolean(approvalOptions?.roomRequired && (availableRooms.length === 0 || totalAvailableCapacity < remainingReqStudents));

  const roomOptions = [
    { value: "", label: "Pick a Room" },
    ...(approvalOptions?.rooms ?? []).map((r) => {
      const isBooked = r.is_available === false;
      return {
        value: r.id,
        label: (
          <span className="flex items-center justify-between gap-2 w-full">
            <span className="truncate">{r.room_code} · {r.name} · Capacity {r.capacity}</span>
            {isBooked && (
              <Badge variant="danger" showDot className="shrink-0 text-[10px] px-2 py-0.5">
                Booked
              </Badge>
            )}
          </span>
        ),
        disabled: isBooked,
      };
    }),
  ];

  const bookOptions = [
    { value: "", label: "Pick a Book" },
    ...(approvalOptions?.books ?? []).map((book) => ({
      value: book.id,
      label: book.version,
    })),
  ];

  return (
    <AppShell title="Training | List Training">
      <div className="space-y-6">
        <section className="rounded-3xl border border-rose-50 bg-white p-5">
          <div
            className="mb-6 flex w-fit gap-1 rounded-full border border-rose-600 bg-neutral-50 p-1"
            role="tablist"
            aria-label="Training views"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "TRAININGS"}
              onClick={() => {
                setPage(1);
                setError("");
                setActiveTab("TRAININGS");
              }}
              className={`rounded-full px-4 py-2 text-xs font-medium transition-all ${activeTab === "TRAININGS"
                ? "bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-sm"
                : "text-rose-600 hover:bg-rose-50"
                }`}
            >
              All Training List
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "REQUESTED"}
              onClick={() => {
                setPage(1);
                setError("");
                setActiveTab("REQUESTED");
              }}
              className={`rounded-full px-4 py-2 text-xs font-medium transition-all ${activeTab === "REQUESTED"
                ? "bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-sm"
                : "text-rose-600 hover:bg-rose-50"
                }`}
            >
              Requested Training
            </button>
          </div>

          {activeTab === "TRAININGS" ? (
            <>
              <div className="mb-6 flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
                <div>
                  <h1 className="text-3xl font-medium text-gray-600">Training List</h1>
                  <p className="mt-1 text-sm text-zinc-950/60">All approved training will be shown here.</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Input
                    label="Search Training / RF Code"
                    leftIcon="search"
                    value={trainingSearch}
                    onChange={(event) => {
                      setPage(1);
                      setTrainingSearch(event.target.value);
                    }}
                    placeholder="Example: RF-2026-0001"
                  />
                  <DatePicker
                    label="Training Sessions"
                    mode="single"
                    value={trainingSessionDate}
                    onChange={(val) => {
                      setPage(1);
                      setTrainingSessionDate(typeof val === "string" ? val : val[0] || "");
                    }}
                    placeholder="Pick a Date"
                    clearable
                  />
                  <Dropdown
                    label="Status"
                    value={trainingStatus}
                    onChange={(val) => {
                      setPage(1);
                      setTrainingStatus(val);
                    }}
                    options={trainingStatusOptions}
                  />
                </div>
              </div>

              {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-600">{error}</p>}

              {!loading && trainings.length === 0 ? (
                <EmptyState description="No Trainings Found" />
              ) : (
                <>
                  <div className="overflow-x-auto rounded-xl border border-[#E9E9E9]">
                    <table className="w-full min-w-[850px] text-left text-sm">
                      <thead className="bg-neutral-100 text-sm font-normal text-zinc-950/60 border-b border-[#E9E9E9]">
                        <tr>
                          <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Code</th>
                          <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Course & Trainer</th>
                          <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Type</th>
                          <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Date Session</th>
                          <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Room</th>
                          <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Status</th>
                          <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {trainings.map((training) => (
                          <tr
                            key={training.id}
                            className="border-t border-[#E9E9E9] text-zinc-700 transition-colors hover:bg-neutral-50/50"
                          >
                            <td className="whitespace-nowrap px-3 py-3 font-medium text-gray-800">
                              {training.request_form_number}
                            </td>
                            <td className="px-3 py-3">
                              <span className="block font-medium text-rose-600">
                                {training.trainer_name ?? "Trainer not assigned"}
                              </span>
                              <span className="block text-xs text-zinc-600">{training.course_name}</span>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                <span className="text-xs text-zinc-500">
                                  {training.expected_students ?? "-"} Participant
                                  {training.expected_students === 1 ? "" : "s"}
                                </span>
                              </div>
                            </td>
                            <td className="px-3 py-3">{deliveryLabel(training.class_format ?? training.training_type)}</td>
                            <td className="px-3 py-3">
                              <span className="block">
                                {formatDates(datesFromItem({ requested_dates: training.training_dates } as Item))}
                              </span>
                              <span className="text-xs text-zinc-500">
                                {Number(training.session_count ?? 0)} Sessions
                              </span>
                            </td>
                            <td className="px-3 py-3">{training.room_name ?? "-"}</td>
                            <td className="px-3 py-3">
                              {training.is_merged ||
                                (training.status === "CANCELLED" &&
                                  training.trainer_report_note?.includes("Merged into training")) ? (
                                <Badge variant="neutral" showDot>
                                  Merged
                                </Badge>
                              ) : (
                                <Badge
                                  variant={
                                    training.status === "SCHEDULED"
                                      ? "success"
                                      : training.status === "ONGOING"
                                        ? "warning"
                                        : training.status === "CANCELLED"
                                          ? "danger"
                                        : "neutral"
                                  }
                                  showDot
                                >
                                  {training.status === "ONGOING" ? "Running" : training.status === "CANCELLED" ? "Cancelled" : training.status}
                                </Badge>
                              )}
                            </td>
                            <td className="px-3 py-3">
                              <div className="relative inline-flex items-center">
                                <IconButton
                                  label={`View ${training.name}`}
                                  icon="eye"
                                  size="sm"
                                  onClick={() => void openTraining(training.id)}
                                />
                                {Number(training.low_attendance_count ?? 0) > 0 && (
                                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-semibold leading-none text-white shadow-xs ring-2 ring-white pointer-events-none">
                                    {Number(training.low_attendance_count) > 99 ? "99+" : training.low_attendance_count}
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                        {loading && (
                          <tr>
                            <td colSpan={7} className="px-3 py-10 text-center text-zinc-500">
                              Loading Training list…
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-4">
                    <Pagination
                      page={page}
                      totalPages={Math.max(1, Math.ceil(trainingTotal / 8))}
                      pageSize={trainings.length}
                      totalItems={trainingTotal}
                      onPageChange={setPage}
                    />
                  </div>
                </>
              )}
            </>
          ) : (
            <>
              <div className="mb-6 flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
                <div>
                  <h1 className="text-3xl font-medium text-gray-600">Requested Training</h1>
                  <p className="mt-1 text-sm text-zinc-950/60">All requested training from Sales is shown here.</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Input
                    label="Search Requested Course"
                    leftIcon="search"
                    value={search}
                    onChange={(event) => {
                      setPage(1);
                      setSearch(event.target.value);
                    }}
                    placeholder="Example: Data Analytics"
                  />
                  <Dropdown
                    label="Account"
                    value={accountFilter}
                    onChange={(val) => {
                      setPage(1);
                      setAccountFilter(val);
                    }}
                    options={accountOptions}
                  />
                  <Dropdown
                    label="Status"
                    value={statusFilter}
                    onChange={(val) => {
                      setPage(1);
                      setStatusFilter(val);
                    }}
                    options={statusFilterOptions}
                  />
                </div>
              </div>

              {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-600">{error}</p>}

              {!loading && items.length === 0 ? (
                <EmptyState description="No Requested Training Found" />
              ) : (
                <>
                  <div className="overflow-x-auto rounded-xl border border-[#E9E9E9]">
                    <table className="w-full min-w-[900px] text-left text-sm">
                      <thead className="bg-neutral-100 text-sm font-normal text-zinc-950/60 border-b border-[#E9E9E9]">
                        <tr>
                          <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Request Form #</th>
                          <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Quotation</th>
                          <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Account</th>
                          <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Requested Course</th>
                          <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Form Type</th>
                          <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Allocated / Remaining</th>
                          <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Requested Date</th>
                          <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Status</th>
                          <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {items.map((item) => (
                          <tr
                            key={item.id}
                            className={`border-t border-[#E9E9E9] text-zinc-700 transition-colors hover:bg-neutral-50/50 ${item.is_overdue ? "bg-red-50/70" : ""}`}
                          >
                            <td className="whitespace-nowrap px-3 py-3 font-medium text-gray-800">
                              {item.request_form_number}
                            </td>
                            <td className="px-3 py-3">{item.quotation_code ?? "-"}</td>
                            <td className="px-3 py-3">{item.account_name}</td>
                            <td className="px-3 py-3">{item.requested_course ?? "-"}</td>
                            <td className="whitespace-nowrap px-3 py-3">
                              <span className="font-medium">{formName(item)}</span>
                              <span className="ml-1 text-xs text-zinc-500">({deliveryLabel(item.delivery_type)})</span>
                            </td>
                            <td className="px-3 py-3">
                              {item.students == null ? "-" : `${item.allocated_students ?? 0} / ${item.remaining_students ?? item.students} of ${item.students}`}
                            </td>
                            <td className="px-3 py-3">{formatDates(datesFromItem(item))}</td>
                            <td className="px-3 py-3">
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge variant={statusVariant(item.status)} showDot>
                                  {statusLabel(item.status)}
                                </Badge>
                                {item.is_overdue && item.status === "WAITING" && (
                                  <CircleAlert aria-label="SLA overdue" className="size-5 shrink-0 text-red-600" />
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-3">
                              <div className="flex items-center gap-2">
                                <IconButton
                                  label={`View ${formName(item)} details`}
                                  icon="eye"
                                  size="sm"
                                  onClick={() => void open(item.id)}
                                />
                                {item.status === "WAITING" && (
                                  <Button size="sm" onClick={() => void open(item.id)}>
                                    Approval
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                        {loading && (
                          <tr>
                            <td colSpan={9} className="px-3 py-10 text-center text-zinc-500">
                              Loading requested training…
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-4">
                    <Pagination
                      page={page}
                      totalPages={Math.max(1, Math.ceil(total / 8))}
                      pageSize={items.length}
                      totalItems={total}
                      onPageChange={setPage}
                    />
                  </div>
                </>
              )}
            </>
          )}
        </section>
      </div>

      {trainingDetail && (
        <div
          className={`fixed inset-0 z-40 flex justify-end bg-zinc-950/30 backdrop-blur-[1px] ${isTrainingDetailClosing ? "animate-fade-out" : "animate-fade-in"
            }`}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeTrainingDetail();
          }}
        >
          <aside
            aria-label="Training details"
            className={`relative z-50 flex h-full w-full max-w-[420px] flex-col justify-between overflow-hidden border-l border-gray-200 bg-white p-6 shadow-2xl ${isTrainingDetailClosing ? "animate-slide-out-right" : "animate-slide-in-right"
              }`}
          >
            <div className="flex min-h-0 flex-col gap-6">
              <div className="flex items-start gap-3">
                <IconButton
                  label="Back to Training List"
                  icon="close"
                  size="sm"
                  onClick={closeTrainingDetail}
                />
                <div className="flex items-center gap-2">
                  <h2 className="text-2xl font-medium text-gray-600">Manage Training</h2>
                  {isMergedTraining && (
                    <Badge variant="neutral" showDot>
                      Merged
                    </Badge>
                  )}
                </div>
              </div>
              <div
                className="flex rounded-full border border-rose-600 bg-neutral-50 p-1"
                role="tablist"
                aria-label="Training detail sections"
              >
                <button
                  role="tab"
                  aria-selected={trainingDetailTab === "FORM"}
                  onClick={() => setTrainingDetailTab("FORM")}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-full px-2 py-2 text-xs font-medium transition-all ${trainingDetailTab === "FORM"
                    ? "bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-sm"
                    : "text-rose-600"
                    }`}
                >
                  <LordIcon
                    src="file-text"
                    size={20}
                    colors={trainingDetailTab === "FORM" ? "primary:#ffffff,secondary:#ffffff" : "primary:#de1641,secondary:#de1641"}
                  />
                  Form Details
                </button>
                <button
                  role="tab"
                  aria-selected={trainingDetailTab === "PARTICIPANT"}
                  onClick={() => setTrainingDetailTab("PARTICIPANT")}
                  className={`relative flex flex-1 items-center justify-center gap-1.5 rounded-full px-2 py-2 text-xs font-medium transition-all ${trainingDetailTab === "PARTICIPANT"
                    ? "bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-sm"
                    : "text-rose-600"
                    }`}
                >
                  <LordIcon
                    src="users"
                    size={20}
                    colors={trainingDetailTab === "PARTICIPANT" ? "primary:#ffffff,secondary:#ffffff" : "primary:#de1641,secondary:#de1641"}
                  />
                  <span>Participant ({participants.length})</span>
                  {lowAttendanceCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-semibold leading-none text-white shadow-xs ring-2 ring-white">
                      {lowAttendanceCount}
                    </span>
                  )}
                </button>
              </div>
              <div className="min-h-0 space-y-6 overflow-y-auto pr-1">
                <section className="space-y-3">
                  <h3 className="font-medium text-rose-600">Course Detail</h3>
                  <div className="space-y-3 rounded-xl border border-rose-50 bg-[#FFFAFB] p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]">
                    <div className="flex items-center gap-3">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-sm">
                        <LordIcon src="book" size={20} colors="primary:#ffffff,secondary:#ffffff" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-gray-600">
                          {trainingDetail.training.course_name}
                        </p>
                        <p className="flex items-center gap-1 text-xs font-medium text-rose-600">
                          <LordIcon src="users" size={14} colors="primary:#de1641,secondary:#de1641" />
                          {trainingDetail.training.expected_students ?? 0} Students
                        </p>
                      </div>
                      <Badge variant="neutral">Type: {deliveryLabel(trainingDetail.training.training_type)} · {deliveryLabel(trainingDetail.training.class_format ?? "OFFLINE")}</Badge>
                    </div>
                    <div className="w-full p-3 bg-blue-500/20 rounded-xl outline outline-1 outline-offset-[-1px] outline-blue-500 flex flex-col justify-start items-start gap-[3px]">
                      <div className="w-full flex flex-col justify-start items-start gap-6">
                        <div className="w-40 inline-flex justify-start items-center gap-2">
                          <LordIcon src="qr-code" size={20} colors="primary:#3b82f6,secondary:#3b82f6" />
                          <div className="justify-start text-blue-500 text-sm font-medium font-sans">Class Code:</div>
                        </div>
                      </div>
                      <div className="w-full flex flex-col justify-start items-start gap-3">
                        <div className="w-full justify-start text-blue-500 text-2xl font-medium font-sans">
                          {trainingDetail.training.class_code}
                        </div>
                      </div>
                    </div>
                    {isMergedTraining && (
                      <div className="w-full p-3.5 bg-neutral-100/90 rounded-xl border border-neutral-300 flex flex-col justify-start items-start gap-2.5">
                        <div className="flex items-center gap-2 text-zinc-700">
                          <LordIcon src="link" size={18} colors="primary:#4b5563,secondary:#4b5563" />
                          <span className="text-xs font-semibold uppercase tracking-wider text-zinc-600">
                            Merged Training Class
                          </span>
                        </div>
                        <p className="text-xs text-zinc-600 leading-relaxed">
                          This class has been merged into{" "}
                          <strong className="text-gray-900 font-semibold">
                            {trainingDetail.training.merged_into_class_code || "another class"}
                          </strong>
                          {trainingDetail.training.merged_into_training_name
                            ? ` (${trainingDetail.training.merged_into_training_name})`
                            : ""}.
                          Participants were transferred and room &amp; trainer reservations were released.
                        </p>
                        {trainingDetail.training.merged_into_training_id && (
                          <Button
                            variant="primary"
                            size="sm"
                            leftIcon="arrow-right"
                            className="w-full justify-center !text-xs font-medium mt-1"
                            onClick={() => void openTraining(trainingDetail.training.merged_into_training_id!)}
                          >
                            Open Merged Class ({trainingDetail.training.merged_into_class_code})
                          </Button>
                        )}
                      </div>
                    )}
                    <div className="self-stretch h-px bg-zinc-950/10" />
                    <div className="self-stretch flex flex-col justify-start items-start gap-3 text-sm">
                      <div className="self-stretch flex justify-between items-center gap-4">
                        <div className="flex shrink-0 items-center gap-2 text-zinc-950/60">
                          <LordIcon src="clock" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                          <span className="font-sans">Total Session Hours</span>
                        </div>
                        <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right">
                          {sessionSummary.completedHours} Hours
                        </div>
                      </div>
                      {!isChangingTrainer ? (
                        <div className="self-stretch flex justify-between items-start gap-4">
                          <div className="flex shrink-0 items-center gap-2 text-zinc-950/60 pt-0.5">
                            <LordIcon src="avatar-circle" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                            <span className="font-sans">Trainer</span>
                          </div>
                          <div className="flex-1 flex flex-col items-end gap-1 min-w-0">
                            <span className="text-gray-700 font-medium font-sans truncate max-w-[200px]">
                              {trainingDetail.training.trainer_name ?? "-"}
                            </span>
                            {!isMergedTraining && ["SCHEDULED", "ONGOING"].includes(trainingDetail.training.status) && (
                              <button
                                type="button"
                                className="group inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
                                onClick={() => {
                                  setIsChangingTrainer(true);
                                  setTrainerAssignmentId(trainingDetail.training.trainer_id ?? "");
                                  setTrainerAssignmentError("");
                                  setKeepPreviousAsCoTrainer(true);
                                }}
                              >
                                <LordIcon src="pen" size={16} trigger="hover" target="button" colors="primary:#de1641,secondary:#de1641" />
                                Edit
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="self-stretch rounded-xl border border-rose-100 bg-rose-50/30 p-2.5 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-medium text-gray-700">Change Trainer</span>
                            <button
                              type="button"
                              className="text-xs text-gray-500 hover:text-gray-700"
                              onClick={() => {
                                setIsChangingTrainer(false);
                                setTrainerAssignmentId("");
                                setTrainerAssignmentError("");
                              }}
                            >
                              Cancel
                            </button>
                          </div>
                          <Dropdown
                            label="Select Trainer"
                            value={trainerAssignmentId}
                            onChange={setTrainerAssignmentId}
                            options={[
                              { value: "", label: "Pick a Trainer" },
                              ...(trainingDetail.training.trainer_options ?? []).map((t) => ({
                                value: t.id,
                                disabled: t.is_booked,
                                label: (
                                  <span className="flex items-center justify-between gap-2 w-full">
                                    <span className="truncate">{t.name}</span>
                                    {t.is_booked && (
                                      <Badge variant="danger" showDot className="shrink-0 text-[10px] px-2 py-0.5">
                                        Booked
                                      </Badge>
                                    )}
                                  </span>
                                ),
                              })),
                            ]}
                          />
                          <Checkbox
                            label="Keep the previous Trainer as a co-trainer"
                            checked={keepPreviousAsCoTrainer}
                            disabled={!trainingDetail.training.trainer_id}
                            onChange={setKeepPreviousAsCoTrainer}
                          />
                          {trainerAssignmentError && (
                            <p className="text-xs text-red-600 font-medium">{trainerAssignmentError}</p>
                          )}
                          <div className="flex justify-end gap-2 pt-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setIsChangingTrainer(false);
                                setTrainerAssignmentId("");
                                setTrainerAssignmentError("");
                              }}
                              disabled={trainerAssignmentBusy}
                            >
                              Cancel
                            </Button>
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => void changeTrainingTrainer()}
                              disabled={
                                trainerAssignmentBusy ||
                                !trainerAssignmentId ||
                                trainerAssignmentId === trainingDetail.training.trainer_id ||
                                Boolean(trainingDetail.training.trainer_options?.find((t) => t.id === trainerAssignmentId)?.is_booked)
                              }
                            >
                              {trainerAssignmentBusy ? "Saving..." : "Save Trainer"}
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                    <div className="self-stretch h-px bg-zinc-950/10" />
                    {!isChangingCoTrainers ? (
                      <div className="self-stretch flex justify-between items-start gap-4 text-sm">
                        <div className="flex shrink-0 items-center gap-2 text-zinc-950/60 pt-0.5">
                          <LordIcon src="users" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                          <span className="font-sans">Co-Trainers</span>
                        </div>
                        <div className="flex-1 flex flex-col items-end gap-1 min-w-0">
                          {trainingDetail.training.co_trainers?.length ? (
                            trainingDetail.training.co_trainers.map((trainer) => (
                              <span key={trainer.id} className="text-gray-700 font-medium font-sans text-right">{trainer.name}</span>
                            ))
                          ) : <span className="text-gray-500 font-sans">-</span>}
                          {!isMergedTraining && ["SCHEDULED", "ONGOING"].includes(trainingDetail.training.status) && (
                            <button
                              type="button"
                              className="group inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
                              onClick={() => {
                                setCoTrainerSelection(trainingDetail.training.co_trainer_ids ?? []);
                                setCoTrainerError("");
                                setIsChangingCoTrainers(true);
                              }}
                            >
                              <LordIcon src="pen" size={16} trigger="hover" target="button" colors="primary:#de1641,secondary:#de1641" />
                              Edit
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="self-stretch rounded-xl border border-rose-100 bg-rose-50/30 p-2.5 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-gray-700">Manage Co-Trainers</span>
                          <button type="button" className="text-xs text-gray-500 hover:text-gray-700" onClick={() => setIsChangingCoTrainers(false)} disabled={coTrainerBusy}>Cancel</button>
                        </div>
                        <p className="text-[11px] text-zinc-500">Co-trainers can monitor all sessions but cannot edit class records.</p>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {(trainingDetail.training.trainer_options ?? [])
                            .filter((trainer) => trainer.id !== trainingDetail.training.trainer_id)
                            .map((trainer) => {
                              const isSelected = coTrainerSelection.includes(trainer.id);
                              return (
                                <Checkbox
                                  key={trainer.id}
                                  label={trainer.name}
                                  checked={isSelected}
                                  disabled={Boolean(trainer.is_booked && !isSelected)}
                                  onChange={(checked) => setCoTrainerSelection((current) => checked ? [...current, trainer.id] : current.filter((id) => id !== trainer.id))}
                                />
                              );
                            })}
                        </div>
                        {coTrainerError && <p className="text-xs text-red-600 font-medium">{coTrainerError}</p>}
                        <div className="flex justify-end gap-2 pt-1">
                          <Button size="sm" variant="ghost" onClick={() => setIsChangingCoTrainers(false)} disabled={coTrainerBusy}>Cancel</Button>
                          <Button size="sm" variant="primary" onClick={() => void saveTrainingCoTrainers()} disabled={coTrainerBusy}>
                            {coTrainerBusy ? "Saving..." : "Save Co-Trainers"}
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                </section>
                {trainingDetailTab === "FORM" ? (
                  <>
                    {!isPublicTraining && (
                      <section className="space-y-3">
                        <h3 className="font-medium text-rose-600">Training Account</h3>
                        <div className="rounded-xl border border-rose-50 bg-[#FFFAFB] p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB] flex flex-col gap-3">
                          <div className="flex items-center gap-3">
                            <LordIcon src="building" size={20} colors="primary:#de1641,secondary:#de1641" />
                            <div className="min-w-0 flex-1">
                              <p className="font-medium text-gray-600 truncate">{trainingDetail.training.account_name}</p>
                              <p className="text-sm text-zinc-950/60 truncate">{trainingDetail.training.industry_name ?? "-"}</p>
                            </div>
                          </div>
                          <div className="self-stretch h-px bg-zinc-950/10" />
                          <div className="self-stretch flex flex-col justify-start items-start gap-3 text-sm">
                            <div className="self-stretch flex justify-between items-center gap-4">
                              <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                                <LordIcon src="avatar-circle" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                                <span className="font-sans">PIC</span>
                              </div>
                              <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right">
                                {trainingDetail.training.pic_name ?? "-"}
                              </div>
                            </div>
                            <div className="self-stretch flex justify-between items-center gap-4">
                              <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                                <LordIcon src="mail" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                                <span className="font-sans">PIC Email</span>
                              </div>
                              <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right">
                                {trainingDetail.training.pic_email ?? "-"}
                              </div>
                            </div>
                          </div>
                        </div>
                      </section>
                    )}
                    <section className="space-y-3">
                      <h3 className="font-medium text-rose-600">Room</h3>
                      {!isChangingRoom ? (
                        <div className="rounded-xl border border-rose-50 bg-[#FFFAFB] p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB] flex flex-col gap-3">
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <LordIcon src="room" size={20} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                              <div className="min-w-0">
                                <p className="font-medium text-gray-600 truncate">{trainingDetail.training.room_name ?? "External / Online"}</p>
                                <p className="text-sm text-zinc-950/60 truncate">
                                  {trainingDetail.training.training_type.includes("ONLINE") ? "Online Room" : "Physical Room"}
                                </p>
                              </div>
                            </div>
                            {!isMergedTraining && ["SCHEDULED", "ONGOING"].includes(trainingDetail.training.status) && (
                              <button
                                type="button"
                                className="group inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 hover:underline shrink-0 cursor-pointer"
                                onClick={() => {
                                  setIsChangingRoom(true);
                                  setRoomAssignmentId(trainingDetail.training.room_id ?? "");
                                  setRoomAssignmentError("");
                                }}
                              >
                                <LordIcon src="pen" size={16} trigger="hover" target="button" colors="primary:#de1641,secondary:#de1641" />
                                Edit
                              </button>
                            )}
                          </div>
                          <div className="self-stretch h-px bg-zinc-950/10" />
                          <div className="self-stretch flex flex-col justify-start items-start gap-3 text-sm">
                            <div className="self-stretch flex justify-between items-center gap-4">
                              <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                                <LordIcon src="users" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                                <span className="font-sans">Capacity</span>
                              </div>
                              <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right">
                                {trainingDetail.training.room_capacity
                                  ? `${trainingDetail.training.room_capacity} Capacity`
                                  : trainingDetail.training.training_type.includes("ONLINE")
                                    ? "Unlimited (Online)"
                                    : "Client location"}
                              </div>
                            </div>
                            <div className="self-stretch flex justify-between items-center gap-4">
                              <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                                <LordIcon src="calendar-dots" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                                <span className="font-sans">Session</span>
                              </div>
                              <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right" title={resolvedSessionSchedule}>
                                {resolvedSessionSchedule}
                              </div>
                            </div>
                            <div className="self-stretch flex justify-between items-center gap-4">
                              <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                                <LordIcon src="clock" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                                <span className="font-sans">Training Hours</span>
                              </div>
                              <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right">
                                {resolvedTrainingHours}
                              </div>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-3 rounded-xl border border-rose-100 bg-[#FFFAFB] p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]">
                          <Dropdown
                            label="Select Room"
                            value={roomAssignmentId}
                            onChange={setRoomAssignmentId}
                            options={[
                              { value: "", label: "No Room / External / Online" },
                              ...(trainingDetail.training.room_options ?? []).map((r) => ({
                                value: r.id,
                                disabled: r.is_booked,
                                label: (
                                  <span className="flex items-center justify-between gap-2 w-full">
                                    <span className="truncate">{r.name} (Cap: {r.capacity})</span>
                                    {r.is_booked && (
                                      <Badge variant="danger" showDot className="shrink-0 text-[10px] px-2 py-0.5">
                                        Booked
                                      </Badge>
                                    )}
                                  </span>
                                ),
                              })),
                            ]}
                          />
                          {(() => {
                            const selectedRoom = (trainingDetail.training.room_options ?? []).find((r) => r.id === roomAssignmentId);
                            const expected = trainingDetail.training.expected_students ?? 0;
                            if (selectedRoom && selectedRoom.capacity < expected) {
                              return (
                                <p className="text-xs text-amber-700 bg-amber-50 p-2 rounded-lg border border-amber-200">
                                  Note: Selected room capacity ({selectedRoom.capacity}) is less than expected students ({expected}).
                                </p>
                              );
                            }
                            return null;
                          })()}
                          {roomAssignmentError && (
                            <p className="text-xs text-red-600 font-medium">{roomAssignmentError}</p>
                          )}
                          <div className="flex justify-end gap-2">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setIsChangingRoom(false);
                                setRoomAssignmentId("");
                                setRoomAssignmentError("");
                              }}
                              disabled={roomAssignmentBusy}
                            >
                              Cancel
                            </Button>
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => void changeTrainingRoom()}
                              disabled={
                                roomAssignmentBusy ||
                                roomAssignmentId === (trainingDetail.training.room_id ?? "") ||
                                Boolean(trainingDetail.training.room_options?.find((r) => r.id === roomAssignmentId)?.is_booked)
                              }
                            >
                              {roomAssignmentBusy ? "Saving..." : "Save Room"}
                            </Button>
                          </div>
                        </div>
                      )}
                    </section>
                    <section className="space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <LordIcon src="file-text" size={18} colors="primary:#4b5563,secondary:#9ca3af" />
                          <h3 className="font-medium text-gray-600">
                            {isPublicOrRegistration ? "Registration Form" : "Request Form"}
                          </h3>
                        </div>
                        {allTrainingForms.length > 1 && (
                          <span className="text-xs font-medium text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-100">
                            {allTrainingForms.length} Forms Merged
                          </span>
                        )}
                      </div>

                      {allTrainingForms.length > 1 && (
                        <div>
                          <Dropdown
                            label="Select Registration Form"
                            value={String(selectedFormIndex)}
                            onChange={(val) => setSelectedFormIndex(Number(val))}
                            options={allTrainingForms.map((f, idx) => {
                              const rfNum = f.item.request_form_number;
                              const accName = f.account?.name || f.item.account_name || `Form ${idx + 1}`;
                              const studentsCount = f.courses?.[0]?.amount_student != null ? `${f.courses[0].amount_student} pax` : "";
                              return {
                                value: String(idx),
                                label: `${rfNum} · ${accName}${studentsCount ? ` (${studentsCount})` : ""}`,
                              };
                            })}
                          />
                        </div>
                      )}

                      {/* Registration / Request Form Detail Card (Icon on left, title and value) */}
                      <div className="w-full rounded-2xl bg-[#FFFAFB] p-4 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB] border border-rose-50 flex flex-col justify-center items-start gap-3 overflow-hidden">
                        <div className="self-stretch inline-flex justify-between items-center gap-3">
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div className="size-10 px-3 py-2.5 bg-radial-[at_50%_0%] from-red-400 to-rose-600 rounded-full flex justify-center items-center gap-3 shrink-0">
                              <LordIcon src="receipt" size={20} colors="primary:#ffffff,secondary:#ffffff" />
                            </div>
                            <div className="flex-1 inline-flex flex-col justify-center items-start min-w-0">
                              <div className="self-stretch truncate text-gray-700 text-base font-medium font-sans">
                                {activeForm?.item.request_form_number ?? "-"}
                              </div>
                              <div className="self-stretch truncate text-zinc-950/60 text-sm font-medium font-sans">
                                {activeForm?.account?.name || activeForm?.item.account_name || "-"}
                              </div>
                            </div>
                          </div>
                          <Badge variant="success" showDot>
                            {activeForm?.item.status ?? "APPROVED"}
                          </Badge>
                        </div>
                        <div className="self-stretch h-px bg-zinc-950/10" />
                        <div className="self-stretch flex flex-col justify-start items-start gap-3 text-sm">
                          <div className="self-stretch flex justify-between items-center gap-4">
                            <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                              <LordIcon src="building" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                              <span className="font-sans">Account</span>
                            </div>
                            <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right">
                              {activeForm?.account?.name || activeForm?.item.account_name || "-"}
                            </div>
                          </div>
                          {Boolean(activeForm?.item.account_address) && (
                            <div className="self-stretch flex justify-between items-start gap-4">
                              <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                                <LordIcon src="map-pin" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                                <span className="font-sans">Company Address</span>
                              </div>
                              <div className="flex-1 text-gray-700 font-medium font-sans text-right break-words">
                                {activeForm?.item.account_address}
                              </div>
                            </div>
                          )}
                          {Boolean(activeForm?.industry?.name || activeForm?.item.industry_name) && (
                            <div className="self-stretch flex justify-between items-center gap-4">
                              <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                                <LordIcon src="briefcase" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                                <span className="font-sans">Industry</span>
                              </div>
                              <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right">
                                {activeForm?.industry?.name || activeForm?.item.industry_name}
                              </div>
                            </div>
                          )}
                          <div className="self-stretch flex justify-between items-center gap-4">
                            <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                              <LordIcon src="avatar-circle" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                              <span className="font-sans">PIC</span>
                            </div>
                            <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right">
                              {activeForm?.item.pic_name || activeForm?.item.field_pic_name || "-"}
                            </div>
                          </div>
                          <div className="self-stretch flex justify-between items-center gap-4">
                            <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                              <LordIcon src="mail" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                              <span className="font-sans">PIC Email</span>
                            </div>
                            <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right">
                              {activeForm?.item.pic_email || "-"}
                            </div>
                          </div>
                          {Boolean(activeForm?.item.pic_phone_number || activeForm?.item.field_pic_number) && (
                            <div className="self-stretch flex justify-between items-center gap-4">
                              <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                                <LordIcon src="smartphone" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                                <span className="font-sans">PIC Phone</span>
                              </div>
                              <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right">
                                {activeForm?.item.pic_phone_number || activeForm?.item.field_pic_number}
                              </div>
                            </div>
                          )}
                          <div className="self-stretch flex justify-between items-center gap-4">
                            <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                              <LordIcon src="book" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                              <span className="font-sans">Course</span>
                            </div>
                            <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right">
                              {String(activeForm?.courses[0]?.course_name ?? trainingDetail.training.course_name)}
                            </div>
                          </div>
                          <div className="self-stretch flex justify-between items-center gap-4">
                            <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                              <LordIcon src="globe" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                              <span className="font-sans">Language</span>
                            </div>
                            <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right">
                              {String(activeForm?.courses[0]?.language ?? "-")}
                            </div>
                          </div>
                          <div className="self-stretch flex justify-between items-center gap-4">
                            <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                              <LordIcon src="users" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                              <span className="font-sans">Amount Student</span>
                            </div>
                            <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right">
                              {activeForm?.courses[0]?.amount_student != null ? `${String(activeForm.courses[0].amount_student)} Students` : "-"}
                            </div>
                          </div>
                          <div className="self-stretch flex justify-between items-center gap-4">
                            <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                              <LordIcon src="receipt" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                              <span className="font-sans">Quotation</span>
                            </div>
                            <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right">
                              {activeForm?.item.quotation_code || (activeForm?.item.quotation_id ? "Code unavailable" : "Without quotation")}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Attachments */}
                      <div className="space-y-2">
                        {activeForm?.attachments?.length ? (
                          activeForm.attachments.map((asset) => (
                            <a
                              key={asset.id}
                              href={asset.download_url}
                              target="_blank"
                              rel="noreferrer"
                              className="flex items-center justify-between gap-2 rounded-xl border border-rose-50 bg-[#FFFAFB] p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB] transition-colors hover:bg-rose-50/50"
                            >
                              <span className="min-w-0">
                                <span className="block truncate text-sm font-medium text-gray-600">{asset.file_name}</span>
                                <span className="text-xs font-medium text-rose-600">
                                  {(asset.file_size / 1024 / 1024).toFixed(1)} MB
                                </span>
                              </span>
                              <LordIcon src="arrow-right" size={16} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                            </a>
                          ))
                        ) : (
                          <p className="text-sm text-zinc-500">
                            No {isPublicOrRegistration ? "Registration Form" : "Request Form"} attachment
                          </p>
                        )}
                      </div>
                    </section>
                    <section className="space-y-3">
                      <h3 className="font-medium text-rose-600">Book</h3>
                      {isMergedTraining ? (
                        <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-xs text-zinc-500">
                          This class has been merged into{" "}
                          <strong className="text-zinc-700 font-medium">
                            {trainingDetail.training.merged_into_class_code ?? "the target class"}
                          </strong>
                          . Books and course materials are assigned in the active merged class.
                        </div>
                      ) : (trainingDetail.training.book_id || trainingDetail.training.syllabus_id) && !isChangingBook ? (
                        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-50 bg-[#FFFAFB] p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <LordIcon src="book" size={18} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                            <span className="truncate text-sm font-medium text-gray-700">
                              {trainingDetail.training.book_label ?? trainingDetail.training.syllabus_label ?? "Book"}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {(trainingDetail.training.book_id || trainingDetail.training.syllabus_id) && (
                              <a
                                href={`/admin/book-reader?bookId=${encodeURIComponent(trainingDetail.training.book_id ?? trainingDetail.training.syllabus_id!)}&title=${encodeURIComponent(trainingDetail.training.book_label ?? trainingDetail.training.syllabus_label ?? "Book")}`}
                                target="_blank"
                                rel="noreferrer"
                                title="View Book"
                                aria-label="View Book"
                                className="group inline-flex items-center justify-center p-1 rounded-md text-rose-600 hover:bg-rose-50 hover:text-rose-700 transition-colors"
                              >
                                <LordIcon src="eye" size={16} trigger="hover" target="a" colors="primary:#de1641,secondary:#de1641" />
                              </a>
                            )}
                            {!isMergedTraining && ["SCHEDULED", "ONGOING"].includes(trainingDetail.training.status) && (
                              <button
                                type="button"
                                className="group inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
                                onClick={() => {
                                  setIsChangingBook(true);
                                  setBookAssignmentId(trainingDetail.training.book_id ?? "");
                                }}
                              >
                                <LordIcon src="pen" size={16} trigger="hover" target="button" colors="primary:#de1641,secondary:#de1641" />
                                Edit
                              </button>
                            )}
                          </div>
                        </div>
                      ) : ["SCHEDULED", "ONGOING"].includes(trainingDetail.training.status) ? (
                        <div className="space-y-3">
                          {(trainingDetail.training.book_options ?? []).length ? (
                            <>
                              <Dropdown
                                label={isChangingBook ? "Select a Different Book" : "Add a Book from this Course"}
                                value={bookAssignmentId}
                                onChange={setBookAssignmentId}
                                options={[{ value: "", label: "Pick a Book" }, ...(trainingDetail.training.book_options ?? []).map((option) => ({ value: option.id, label: option.label }))]}
                              />
                              {(() => {
                                const selectedOption = (trainingDetail.training.book_options ?? []).find((option) => option.id === bookAssignmentId);
                                if (selectedOption?.file_url) {
                                  return (
                                    <div className="flex justify-end">
                                      <a
                                        href={selectedOption.file_url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 hover:underline"
                                      >
                                        <LordIcon src="download" size={14} colors="primary:#de1641,secondary:#de1641" />
                                        Download {selectedOption.label}
                                      </a>
                                    </div>
                                  );
                                }
                                return null;
                              })()}
                              <div className="flex items-center gap-2">
                                {isChangingBook && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => {
                                      setIsChangingBook(false);
                                      setBookAssignmentError("");
                                    }}
                                    disabled={bookAssignmentBusy}
                                  >
                                    Cancel
                                  </Button>
                                )}
                                <Button
                                  variant="primary"
                                  size="sm"
                                  disabled={bookAssignmentBusy || !bookAssignmentId}
                                  onClick={async () => {
                                    await assignTrainingBook();
                                    setIsChangingBook(false);
                                  }}
                                >
                                  {bookAssignmentBusy ? "Saving…" : isChangingBook ? "Save Book" : "Assign Book"}
                                </Button>
                              </div>
                            </>
                          ) : (
                            <p className="rounded-xl bg-neutral-50 p-3 text-sm text-zinc-500">
                              No Book is attached to this Course yet. Add it to the Course, then reopen this Training to assign it.
                            </p>
                          )}
                          {bookAssignmentError && <p role="alert" className="rounded-lg bg-red-50 p-2 text-sm text-red-600">{bookAssignmentError}</p>}
                        </div>
                      ) : (
                        <p className="rounded-xl bg-neutral-50 p-3 text-sm text-zinc-500">No Book was assigned to this Training.</p>
                      )}
                    </section>
                    {activeForm?.item.form_type !== "REGISTRATION" && (
                      <section className="space-y-2">
                        <h3 className="font-medium text-rose-600">Room Rental</h3>
                        <div className="rounded-xl border border-rose-50 bg-neutral-50 p-3 text-sm text-zinc-600">
                          {activeForm?.courses[0]?.room_rental
                            ? (activeForm?.courses[0]?.room_pc === "WITH" ? "With PC" : "Without PC")
                            : "No room rental"}
                        </div>
                      </section>
                    )}
                    {activeForm?.item.form_type !== "REGISTRATION" && (
                      <section className="space-y-2">
                        <h3 className="font-medium text-rose-600">Special Instructions</h3>
                        <div className="whitespace-pre-line rounded-xl border border-rose-50 bg-neutral-50 p-3 text-sm text-zinc-600">
                          {String(activeForm?.courses[0]?.special_instruction ?? "-")
                            .split("\n")
                            .map(displayRequestChecklistInstruction)
                            .join("\n")}
                        </div>
                      </section>
                    )}
                  </>
                ) : (
                  <section className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <h3 className="font-medium text-rose-600">All Participant ({participants.length})</h3>
                      </div>
                      <button
                        className="text-xs font-medium text-rose-600 hover:underline"
                        onClick={() => setTrainingDetailTab("FORM")}
                      >
                        Form Details
                      </button>
                    </div>

                    {isMergedTraining && (
                      <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3">
                        <div className="flex items-start gap-2.5">
                          <LordIcon src="info" size={17} colors="primary:#2563eb,secondary:#2563eb" className="mt-0.5 shrink-0" />
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="text-xs font-medium text-blue-900">Students Transferred</p>
                            <p className="text-[11px] text-blue-800/90 leading-relaxed">
                              Participants from this class were transferred to class{" "}
                              <span className="text-blue-950 font-medium">
                                {trainingDetail.training.merged_into_class_code || "the target class"}
                              </span>
                              .
                            </p>
                            {trainingDetail.training.merged_into_training_id && (
                              <button
                                type="button"
                                onClick={() => void openTraining(trainingDetail.training.merged_into_training_id!)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline pt-0.5"
                              >
                                Open Merged Class ({trainingDetail.training.merged_into_class_code}) &rarr;
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {!isMergedTraining && isPublicTraining && registeredStudentEmails.length > 0 && (
                      <div className="rounded-xl border border-amber-200/90 bg-amber-50/70 p-3">
                        <div className="flex items-start gap-2.5">
                          <LordIcon src="bell" size={17} colors="primary:#d97706,secondary:#b45309" className="mt-0.5 shrink-0" />
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex items-center justify-between">
                              <p className="text-xs font-medium text-amber-900">Registration Email Reminder</p>
                              <span className="text-[11px] font-medium text-amber-800">
                                {participants.filter((p) => registeredStudentEmails.some((e) => e.toLowerCase() === p.email?.toLowerCase())).length}/{registeredStudentEmails.length} Enrolled
                              </span>
                            </div>
                            <p className="text-[11px] text-amber-800/90 leading-relaxed">
                              Remember to add students with the emails registered on the form:
                            </p>
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {registeredStudentEmails.map((email, idx) => {
                                const isEnrolled = participants.some((p) => p.email?.toLowerCase() === email.toLowerCase());
                                return (
                                  <span
                                    key={idx}
                                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${isEnrolled
                                      ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                                      : "bg-white/90 text-amber-900 border border-amber-300 shadow-xs"
                                      }`}
                                  >
                                    <span className="truncate max-w-[200px]">{email}</span>
                                    {isEnrolled ? (
                                      <LordIcon src="check" size={12} colors="primary:#059669,secondary:#059669" className="shrink-0" />
                                    ) : (
                                      <span className="text-amber-500 font-medium">·</span>
                                    )}
                                  </span>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="space-y-2.5">
                      {sortedParticipants.length ? (
                        sortedParticipants.map((person, index) => {
                          const hasSessions = (person.total_sessions ?? 0) > 0;
                          const isLow = Boolean(
                            person.is_low_attendance ||
                            (hasSessions && (person.attendance_percentage ?? 0) < 50)
                          );
                          return (
                            <div
                              key={person.id}
                              className={`rounded-2xl transition-all ${isLow
                                ? "border-2 border-red-300 bg-red-50/80 p-3 shadow-xs"
                                : "border border-rose-50 bg-[#FFFAFB] p-3"
                                }`}
                            >
                              <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                  <span
                                    className={`flex size-10 shrink-0 items-center justify-center rounded-full ${isLow
                                      ? "bg-red-500 text-white font-medium"
                                      : `bg-gradient-to-br ${[
                                        "from-cyan-300 to-sky-500",
                                        "from-indigo-400 to-indigo-700",
                                        "from-green-400 to-green-600",
                                        "from-purple-400 to-fuchsia-600",
                                        "from-amber-400 to-orange-500",
                                      ][index % 5]} text-white`
                                      } text-sm font-medium`}
                                  >
                                    {person.name
                                      .split(/\s+/)
                                      .map((part) => part[0])
                                      .slice(0, 2)
                                      .join("")
                                      .toUpperCase()}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5">
                                      <p className={`truncate text-sm ${isLow ? "font-semibold text-red-700" : "font-medium text-gray-700"}`}>
                                        {person.name}
                                      </p>
                                      {isLow && (
                                        <LordIcon src="alert" size={15} colors="primary:#ef4444,secondary:#ef4444" className="shrink-0" />
                                      )}
                                    </div>
                                    <p className="truncate text-xs text-zinc-950/60">{person.email ?? "Email unavailable"}</p>
                                    {person.company_role && (
                                      <p className="truncate text-[11px] text-zinc-400">{person.company_role}</p>
                                    )}
                                  </div>
                                </div>
                                {hasSessions && (
                                  <div className="shrink-0 flex flex-col items-end gap-1">
                                    {isLow ? (
                                      <Badge variant="danger" showDot>
                                        &lt; 50% ({person.attendance_percentage}%)
                                      </Badge>
                                    ) : (
                                      <Badge variant="success" showDot>
                                        {person.attendance_percentage}%
                                      </Badge>
                                    )}
                                    <span className="text-[11px] font-medium text-zinc-500">
                                      {person.attended_sessions}/{person.total_sessions} Sessions
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })
                      ) : (
                        <p className="rounded-xl bg-neutral-50 p-4 text-center text-sm text-zinc-500">
                          No participants added yet.
                        </p>
                      )}
                    </div>
                  </section>
                )}
              </div>
            </div>
            <div className="pt-4 flex flex-col gap-2">
              {isMergedTraining ? (
                <Button
                  className="w-full"
                  variant="primary"
                  leftIcon="arrow-right"
                  disabled={!trainingDetail.training.merged_into_training_id}
                  onClick={() => {
                    if (trainingDetail.training.merged_into_training_id) {
                      void openTraining(trainingDetail.training.merged_into_training_id);
                    }
                  }}
                >
                  Open Merged Class {trainingDetail.training.merged_into_class_code ? `(${trainingDetail.training.merged_into_class_code})` : ""}
                </Button>
              ) : (
                <>
                  <Button
                    className="w-full"
                    leftIcon="users"
                    disabled={participantBusy}
                    onClick={() => void beginManageParticipants()}
                  >
                    {participantBusy ? "Loading Students…" : "Manage Participant"}
                  </Button>
                  {trainingDetail.training.status === "SCHEDULED" && (
                    <Button
                      className="w-full"
                      variant="danger"
                      leftIcon="trash"
                      onClick={() => {
                        setCancelTrainingError("");
                        setCancelTrainingOpen(true);
                      }}
                    >
                      Cancel Training
                    </Button>
                  )}
                </>
              )}
            </div>
          </aside>
        </div>
      )}

      {participantModalOpen && trainingDetail && (
        <Modal
          open
          onClose={() => {
            if (!participantBusy) setParticipantModalOpen(false);
          }}
          className="flex max-h-[92vh] w-full max-w-[902px] flex-col gap-6 overflow-hidden"
        >
          <div className="flex items-start justify-between">
            <h2 className="text-2xl font-medium text-gray-600">Manage Participant</h2>
            <IconButton
              label="Close"
              icon="close"
              size="sm"
              onClick={() => !participantBusy && setParticipantModalOpen(false)}
            />
          </div>
          <div className="flex items-end gap-3">
            {isPublicTraining ? <div className="w-48 shrink-0">
              <Dropdown
                label="Account Filter"
                value={participantAccountFilter}
                onChange={(val) => {
                  setParticipantAccountFilter(val);
                  setParticipantDropdownOpen(true);
                }}
                options={participantAccountOptions}
              />
            </div> : <p className="w-48 shrink-0 rounded-xl bg-neutral-50 px-3 py-2.5 text-sm text-gray-600">Account: {trainingDetail.training.account_name}</p>}
            <div className="flex-1">
              <Input
                label="Participant From Student Master Data"
                leftIcon="search"
                autoComplete="off"
                value={participantSearch}
                onFocus={() => setParticipantDropdownOpen(true)}
                onChange={(event) => {
                  setParticipantSearch(event.target.value);
                  setParticipantDropdownOpen(true);
                }}
                placeholder="Search & Pick a Student"
              />
              {participantDropdownOpen && (
                <div className="relative">
                  <div className="absolute inset-x-0 top-1 z-10 max-h-52 overflow-y-auto rounded-xl border border-rose-100 bg-white p-1 shadow-lg">
                    {participantOptions
                      .filter(
                        (student) =>
                          !participantIds.includes(student.id) &&
                          (participantAccountFilter === "ALL" || student.account_name === participantAccountFilter) &&
                          (!participantSearch.trim() ||
                            `${student.name} ${student.email} ${student.account_name}`
                              .toLowerCase()
                              .includes(participantSearch.toLowerCase()))
                      )
                      .slice(0, 50)
                      .map((student) => (
                        <button
                          key={student.id}
                          type="button"
                          className="w-full rounded-lg px-3 py-2 text-left hover:bg-rose-50"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            setParticipantIds((ids) => [...ids, student.id]);
                            if (trainingDetail.training.class_format === "HYBRID") setParticipantModes((modes) => ({ ...modes, [student.id]: "" }));
                            setParticipantSearch("");
                          }}
                        >
                          <span className="block text-sm font-medium">{student.name}</span>
                          <span className="block text-xs text-zinc-500">
                            {student.email} · {student.account_name}
                          </span>
                        </button>
                      ))}
                    {participantOptions.filter(
                      (student) =>
                        !participantIds.includes(student.id) &&
                        (participantAccountFilter === "ALL" || student.account_name === participantAccountFilter) &&
                        (!participantSearch.trim() ||
                          `${student.name} ${student.email} ${student.account_name}`
                            .toLowerCase()
                            .includes(participantSearch.toLowerCase()))
                    ).length === 0 && (
                        <p className="px-3 py-2 text-sm text-zinc-500">No students found.</p>
                      )}
                  </div>
                </div>
              )}
            </div>
            <Button
              size="icon"
              variant="primary"
              leftIcon="plus"
              aria-label={participantDropdownOpen ? "Close Student options" : "Open Student options"}
              aria-expanded={participantDropdownOpen}
              onClick={() => setParticipantDropdownOpen((open) => !open)}
              className="!size-10 shrink-0"
            />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <p className="mb-2 text-sm text-gray-600">Student Preview</p>
            <div className="grid grid-cols-[1fr_1fr_1.2fr_0.8fr_0.9fr_0.8fr_3rem] gap-2 rounded-xl bg-neutral-100 p-3 text-xs font-medium text-gray-600">
              <span>NAME</span>
              <span>ACCOUNT NAME</span>
              <span>EMAIL</span>
              <span>ROLE</span>
              <span>ATTENDANCE</span>
              <span>{trainingDetail.training.class_format === "HYBRID" ? "PARTICIPATION TYPE" : ""}</span>
              <span>ACTION</span>
            </div>
            <div>
              {participantIds.map((id) => {
                const student = participantOptions.find((option) => option.id === id);
                if (!student) return null;
                const existingPart = participants.find((p) => p.student_id === id || p.email === student.email);
                const hasSessions = (existingPart?.total_sessions ?? 0) > 0;
                const hasAttendance = Boolean(existingPart && ((existingPart.attended_sessions ?? 0) > 0 || (existingPart.absent_sessions ?? 0) > 0));
                const isLow = Boolean(
                  existingPart?.is_low_attendance ||
                  (hasSessions && (existingPart?.attendance_percentage ?? 0) < 50)
                );
                return (
                  <div
                    key={id}
                    className={`grid grid-cols-[1fr_1fr_1.2fr_0.8fr_0.9fr_0.8fr_3rem] items-center gap-2 border-b border-[#E9E9E9] p-3 text-xs ${isLow ? "bg-red-50/70 text-red-950 font-medium" : "text-zinc-700"
                      }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="break-words font-medium">{student.name}</span>
                      {isLow && (
                        <LordIcon src="alert" size={13} colors="primary:#ef4444,secondary:#ef4444" className="shrink-0" />
                      )}
                    </div>
                    <span className="break-words">{student.account_name}</span>
                    <span className="break-all">{student.email}</span>
                    <span className="break-words">{student.company_role || "-"}</span>
                    <div>
                      {existingPart && hasSessions ? (
                        isLow ? (
                          <Badge variant="danger" showDot>
                            &lt; 50% ({existingPart.attendance_percentage}%)
                          </Badge>
                        ) : (
                          <Badge variant="success" showDot>
                            {existingPart.attendance_percentage}%
                          </Badge>
                        )
                      ) : (
                        <span className="text-zinc-400 text-xs">-</span>
                      )}
                    </div>
                    {trainingDetail.training.class_format === "HYBRID" ? (
                      <Dropdown
                        ariaLabel={`Participation Type for ${student.name}`}
                        placeholder="Select Participation Type"
                        value={participantModes[id] ?? ""}
                        onChange={(value) => setParticipantModes((modes) => ({ ...modes, [id]: value as "ONLINE" | "OFFLINE" | "" }))}
                        options={[{ value: "OFFLINE", label: "Offline" }, { value: "ONLINE", label: "Online" }]}
                        containerClassName="min-w-0 w-full"
                        className="!rounded-full !px-2 !py-1.5 text-xs"
                      />
                    ) : <span className="text-zinc-400">-</span>}
                    <IconButton
                      label={hasAttendance ? `Cannot remove ${student.name} (has attendance records)` : `Remove ${student.name}`}
                      icon="trash"
                      variant="destructive"
                      size="sm"
                      disabled={hasAttendance}
                      onClick={() => { setParticipantIds((ids) => ids.filter((value) => value !== id)); setParticipantModes((modes) => { const next = { ...modes }; delete next[id]; return next; }); }}
                    />
                  </div>
                );
              })}
            </div>
          </div>
          {participantError && (
            <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-600">
              {participantError}
            </p>
          )}
          <div className="flex justify-end gap-3 border-t border-zinc-200 pt-4">
            <Button variant="ghost" disabled={participantBusy} onClick={() => setParticipantModalOpen(false)}>
              Cancel
            </Button>
            <Button disabled={participantBusy || Boolean(trainingDetail.training.class_format === "HYBRID" && participantIds.some((id) => !participantModes[id]))} onClick={() => void saveParticipants()}>
              {participantBusy ? "Saving…" : "Save Participant"}
            </Button>
          </div>
        </Modal>
      )}

      {cancelTrainingOpen && trainingDetail && (
        <Modal
          open
          onClose={() => {
            if (!cancelTrainingBusy) setCancelTrainingOpen(false);
          }}
          className="w-full max-w-md space-y-5"
        >
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-2xl font-medium text-gray-600">Cancel Training</h2>
            <IconButton
              label="Close"
              icon="close"
              size="sm"
              disabled={cancelTrainingBusy}
              onClick={() => setCancelTrainingOpen(false)}
            />
          </div>
          <InfoBox variant="destructive" title="This action cannot be undone">
            {isPublicTraining
              ? "All batches in this split Training and every connected Request/Registration Form will be cancelled. Trainer and Room schedules are released, and Students can be scheduled for another class."
              : "All batches in this split Training and its connected Request Form will be cancelled. Trainer and Room schedules are released, and Students can be scheduled for another class."}
            {" "}To schedule again, Sales must submit a new form.
          </InfoBox>
          {cancelTrainingError && (
            <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-600">
              {cancelTrainingError}
            </p>
          )}
          <div className="flex justify-end gap-3">
            <Button variant="ghost" disabled={cancelTrainingBusy} onClick={() => setCancelTrainingOpen(false)}>
              Keep Training
            </Button>
            <Button variant="danger" disabled={cancelTrainingBusy} onClick={() => void cancelTrainingGroup()}>
              {cancelTrainingBusy ? "Cancelling…" : "Confirm Cancellation"}
            </Button>
          </div>
        </Modal>
      )}

      {detail && (
        <Modal
          open
          onClose={() => {
            if (!busy) setDetail(null);
          }}
          className="max-h-[92vh] w-full max-w-[902px] overflow-hidden flex flex-col p-6"
        >
          <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto pr-1">
            <header className="flex shrink-0 items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <h2 className="text-2xl font-medium text-gray-600">{formName(detail.item)} Details</h2>
                <Badge variant={statusVariant(detail.item.status)} showDot>
                  {statusLabel(detail.item.status)}
                </Badge>
              </div>
              <IconButton label="Close details" icon="close" size="sm" onClick={() => setDetail(null)} />
            </header>

            {detail.item.training_id && (
              <div className="rounded-xl border border-rose-50 bg-[#FFFAFB] px-3.5 py-2.5 text-sm text-gray-600 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]">
                Training ID:{" "}
                <span className="font-medium text-gray-900">{detail.item.training_id}</span>
              </div>
            )}

            {detail.item.review_note && (
              <p className="rounded-xl border border-red-500 bg-red-50 p-3 text-sm text-red-600">
                Revision note: {detail.item.review_note}
              </p>
            )}

            {/* 2 Columns: Quotation / Account Details on the LEFT, Form Details on the RIGHT */}
            < div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start" >
              {/* LEFT COLUMN: Quotation / Account Details */}
              < section className="space-y-4 rounded-3xl border border-gray-200 p-4" >
                <div className="flex items-center gap-2">
                  <LordIcon src="building" size={19} colors="primary:#4b5563,secondary:#9ca3af" />
                  <h3 className="font-medium text-slate-900">
                    {detail.item.quotation_id ? "Quotation Details" : "Account Details"}
                  </h3>
                </div>

                <div className="flex flex-col gap-4 rounded-xl border border-rose-50 bg-neutral-50 p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]">
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-sm">
                      <LordIcon src={detail.item.quotation_id ? "receipt" : "building"} size={20} colors="primary:#ffffff,secondary:#ffffff" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-gray-700 text-base">
                        {detail.item.quotation_code || detail.item.account_name}
                      </p>
                      <p className="truncate text-sm font-medium text-zinc-950/60">
                        {detail.item.quotation_id ? detail.item.account_name : (detail.item.industry_name ?? "-")}
                      </p>
                    </div>
                    {detail.item.quotation_id && (
                      <Badge variant="success" showDot>Approved</Badge>
                    )}
                  </div>

                  <div className="border-t border-zinc-950/20" />

                  <div className="space-y-3 text-sm">
                    {detail.item.account_address && (
                      <div className="flex justify-between items-start gap-4">
                        <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                          <LordIcon src="building" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                          <span>Company Address</span>
                        </div>
                        <span className="flex-1 text-right font-medium text-gray-700 break-words">{detail.item.account_address}</span>
                      </div>
                    )}

                    {detail.item.account_fax_number && (
                      <div className="flex justify-between items-center gap-4">
                        <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                          <LordIcon src="telephone" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                          <span>Fax Number</span>
                        </div>
                        <span className="flex-1 text-right font-medium text-gray-700 truncate">{detail.item.account_fax_number}</span>
                      </div>
                    )}

                    <div className="flex justify-between items-center gap-4">
                      <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                        <LordIcon src="avatar-circle" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                        <span>PIC</span>
                      </div>
                      <span className="flex-1 text-right font-medium text-gray-700 truncate">{detail.item.pic_name || "-"}</span>
                    </div>

                    <div className="flex justify-between items-center gap-4">
                      <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                        <LordIcon src="mail" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                        <span>PIC Email</span>
                      </div>
                      <span className="flex-1 text-right font-medium text-gray-700 truncate">{detail.item.pic_email ?? "-"}</span>
                    </div>

                    {detail.item.pic_phone_number && (
                      <div className="flex justify-between items-center gap-4">
                        <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                          <LordIcon src="smartphone" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                          <span>PIC Number</span>
                        </div>
                        <span className="flex-1 text-right font-medium text-gray-700 truncate">{detail.item.pic_phone_number}</span>
                      </div>
                    )}

                    {(() => {
                      const customPicMatch = detail.courses
                        .flatMap((c) => String((c as Record<string, unknown>).special_instruction ?? "").split("\n"))
                        .find((l) => /^(?:Field )?PIC Name:\s*(.+)$/i.test(l.trim()));
                      const customPicNumMatch = detail.courses
                        .flatMap((c) => String((c as Record<string, unknown>).special_instruction ?? "").split("\n"))
                        .find((l) => /^(?:Field )?PIC Number:\s*(.+)$/i.test(l.trim()));
                      const fieldName = (detail.item as Record<string, unknown>).field_pic_name ??
                        (customPicMatch ? customPicMatch.replace(/^(?:Field )?PIC Name:\s*/i, "").trim() : null);
                      const fieldNum = (detail.item as Record<string, unknown>).field_pic_number ??
                        (customPicNumMatch ? customPicNumMatch.replace(/^(?:Field )?PIC Number:\s*/i, "").trim() : null);
                      if (!fieldName && !fieldNum) return null;
                      return (
                        <>
                          {fieldName ? (
                            <div className="flex justify-between items-center gap-4">
                              <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                                <LordIcon src="avatar-circle" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                                <span>Field PIC</span>
                              </div>
                              <span className="flex-1 text-right font-medium text-gray-700 truncate">{String(fieldName)}</span>
                            </div>
                          ) : null}
                          {fieldNum ? (
                            <div className="flex justify-between items-center gap-4">
                              <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                                <LordIcon src="smartphone" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                                <span>Field PIC Number</span>
                              </div>
                              <span className="flex-1 text-right font-medium text-gray-700 truncate">{String(fieldNum)}</span>
                            </div>
                          ) : null}
                        </>
                      );
                    })()}


                    <div className="flex justify-between items-center gap-4">
                      <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                        <LordIcon src="book" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                        <span>Course</span>
                      </div>
                      <span className="flex-1 text-right font-medium text-gray-700 truncate">
                        {detail.courses.map((item) => String(item.course_name)).join(", ") || "-"}
                      </span>
                    </div>

                    <div className="flex justify-between items-center gap-4">
                      <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                        <LordIcon src="figures" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                        <span>Course Type</span>
                      </div>
                      <span className="flex-1 text-right font-medium text-gray-700 truncate">
                        {detail.item.quotation_class_type
                          ? deliveryLabel(detail.item.quotation_class_type)
                          : detail.courses.map((c) => deliveryLabel(String(c.delivery_type))).join(", ") || "-"}
                      </span>
                    </div>

                    <div className="flex justify-between items-center gap-4">
                      <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                        <LordIcon src="monitor" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                        <span>Class Format</span>
                      </div>
                      <span className="flex-1 text-right font-medium text-gray-700 truncate">
                        {detail.courses.map((course) => deliveryLabel(course.class_format ?? "OFFLINE")).join(", ") || "-"}
                      </span>
                    </div>

                    <div className="flex justify-between items-center gap-4">
                      <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                        <LordIcon src="users" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                        <span>Amount Student</span>
                      </div>
                      <span className="flex-1 text-right font-medium text-gray-700">
                        {detail.courses.reduce((sum, c) => sum + Number((c as Record<string, unknown>).amount_student ?? 0), 0) || "-"}
                      </span>
                    </div>
                    {detail.courses.length === 1 && (
                      <div className="flex justify-between items-center gap-4">
                        <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                          <LordIcon src="users" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                          <span>Allocated / Remaining</span>
                        </div>
                        <span className="flex-1 text-right font-medium text-gray-700">
                          {Number((detail.courses[0] as Record<string, unknown>).allocated_student ?? 0)} / {Math.max(0, Number((detail.courses[0] as Record<string, unknown>).amount_student ?? 0) - Number((detail.courses[0] as Record<string, unknown>).allocated_student ?? 0))}
                        </span>
                      </div>
                    )}
                    {(() => {
                      const observerMatch = detail.courses
                        .flatMap((c) => String((c as Record<string, unknown>).special_instruction ?? "").split("\n"))
                        .find((l) => /^Amount Observer:\s*(\d+)$/i.test(l.trim()));
                      const observerCount = (detail.courses[0] as Record<string, unknown>)?.amount_observer ??
                        (observerMatch ? observerMatch.replace(/^Amount Observer:\s*/i, "").trim() : null);
                      if (!observerCount) return null;
                      return (
                        <div className="flex justify-between items-center gap-4">
                          <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                            <LordIcon src="users" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                            <span>Amount Observer</span>
                          </div>
                          <span className="flex-1 text-right font-medium text-gray-700">
                            {String(observerCount)}
                          </span>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </section>

              {/* RIGHT COLUMN: Form Details */}
              <section className="space-y-4 rounded-3xl border border-gray-200 p-4">
                <div className="flex items-center gap-2">
                  <LordIcon src="file-text" size={19} colors="primary:#4b5563,secondary:#9ca3af" />
                  <h3 className="font-medium text-slate-900">{formName(detail.item)}</h3>
                </div>

                {/* Attachments */}
                <div className="space-y-2">
                  {detail.attachments.length ? (
                    detail.attachments.map((a) => (
                      <div
                        key={a.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-rose-50 bg-neutral-50 p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <LordIcon src="file-text" size={20} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                          <div className="min-w-0">
                            <span className="block truncate font-medium text-gray-600 text-base">{a.file_name}</span>
                            <small className="block font-medium text-rose-600 text-sm">
                              {(a.file_size / 1024 / 1024).toFixed(1)} MB
                            </small>
                          </div>
                        </div>
                        <a
                          href={a.download_url}
                          target="_blank"
                          rel="noreferrer"
                          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-sm hover:opacity-95 transition-opacity"
                        >
                          <LordIcon src="arrow-right" size={18} colors="primary:#ffffff,secondary:#ffffff" />
                        </a>
                      </div>
                    ))
                  ) : (
                    <p className="rounded-xl border border-rose-50 bg-neutral-50 p-3 text-xs text-zinc-500">
                      No attachment uploaded
                    </p>
                  )}
                </div>

                {/* Course Details Card */}
                {detail.courses.map((requestedCourse) => (
                  <div
                    key={`course-${String(requestedCourse.id)}`}
                    className="rounded-xl border border-rose-50 bg-neutral-50 p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-gray-600 text-base">{String(requestedCourse.course_name)}</p>
                        <p className="text-sm font-medium text-rose-600">{String(requestedCourse.language)}</p>
                      </div>
                      <span className="shrink-0 text-right text-xs font-medium text-zinc-950/60">
                        {dateRange(requestedCourse)}
                      </span>
                    </div>
                  </div>
                ))}

                {/* Room Rental (RF Only) */}
                {
                  detail.item.form_type !== "REGISTRATION" && detail.courses.map((requestedCourse) => (
                    <div key={`room-${String(requestedCourse.id)}`} className="space-y-2">
                      <h4 className="text-base font-medium text-rose-600">Room Rental</h4>
                      <div className="space-y-3 rounded-xl border border-rose-50 bg-neutral-50 p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]">
                        {requestedCourse.room_rental === null ? (
                          <p className="text-sm text-zinc-500">Not specified</p>
                        ) : requestedCourse.room_rental ? (
                          <div className="flex flex-wrap gap-x-5 gap-y-2">
                            {choice("With PC", requestedCourse.room_pc === "WITH")}
                            {choice("Without PC", requestedCourse.room_pc === "WITHOUT")}
                          </div>
                        ) : (
                          <p className="text-sm text-zinc-500">No room rental</p>
                        )}
                      </div>
                    </div>
                  ))
                }

                {detail.item.form_type === "REGISTRATION" ? (
                  <>
                    {(() => {
                      const students = detail.courses.flatMap((course) =>
                        parseRegistrationStudents((course as Record<string, unknown>).special_instruction)
                      );
                      if (!students.length) return null;
                      return (
                        <div className="space-y-2">
                          <h4 className="text-base font-medium text-rose-600">Students</h4>
                          <div className="rounded-xl border border-rose-50 bg-neutral-50 p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]">
                            <ul className="space-y-2">
                              {students.map((student) => (
                                <li key={student.number} className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm text-zinc-700">
                                  <span className="row-span-2 text-xs font-semibold text-rose-600">Student {student.number}</span>
                                  <span className="font-medium text-gray-800">{student.name || "-"}</span>
                                  <span className="text-zinc-600">{student.email || "-"}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      );
                    })()}
                    {detail.courses.map((course) => {
                      const hours = parseTrainingHours((course as Record<string, unknown>).special_instruction);
                      if (!hours) return null;
                      return (
                        <div key={`hours-${String(course.id)}`} className="space-y-2">
                          <h4 className="text-base font-medium text-rose-600">Training Hours</h4>
                          <div className="rounded-xl border border-rose-50 bg-neutral-50 p-3 text-sm text-zinc-700 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]">
                            {hours}
                          </div>
                        </div>
                      );
                    })}
                  </>
                ) : null}

                {/* Special Instructions */}
                {detail.item.form_type !== "REGISTRATION" && <div className="space-y-2">
                  <h4 className="text-base font-medium text-rose-600">Special Instructions</h4>
                  <div className="rounded-xl border border-rose-50 bg-neutral-50 p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]">
                    {(() => {
                      const allInstructions = [
                        ...new Set(
                          detail.courses
                            .flatMap((c) => String((c as Record<string, unknown>).special_instruction ?? "").split("\n"))
                            .map((l) => l.trim())
                            .filter(
                              (l) =>
                                Boolean(l) &&
                                !/^Amount Observer:/i.test(l) &&
                                !/^(?:Field )?PIC (Name|Number):/i.test(l) &&
                                !/^Student Emails:|^Student Names:/i.test(l) &&
                                !/^Student (?:Name )?\d+:/i.test(l)
                            )
                        ),
                      ];
                      if (allInstructions.length === 0) {
                        return <p className="text-xs text-zinc-500 font-sans">No special instructions added.</p>;
                      }
                      return (
                        <ul className="space-y-1.5">
                          {allInstructions.map((instruction, idx) => (
                            <li key={idx} className="flex items-start gap-2 text-sm text-zinc-700">
                              <span className="text-rose-600 font-bold select-none">•</span>
                              <span>{displayRequestChecklistInstruction(instruction)}</span>
                            </li>
                          ))}
                        </ul>
                      );
                    })()}
                  </div>
                </div>}
              </section>
            </div>
          </div>

          {
            dialogError && !approvalOpen && !declineOpen && (
              <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-600">
                {dialogError}
              </p>
            )
          }

          <div className="mt-6 flex items-center justify-end gap-3 border-t border-zinc-950/10 pt-5">
            {detail.item.status === "WAITING" ? (
              <>
                <Button
                  variant="destructive"
                  rightIcon="cross-circle"
                  className="bg-red-500/10 text-red-500 hover:bg-red-500/20"
                  disabled={busy}
                  onClick={() => {
                    setDialogError("");
                    setNote("");
                    setDeclineOpen(true);
                  }}
                >
                  Decline Request
                </Button>
                <Button
                  variant="primary"
                  rightIcon="check-circle"
                  disabled={busy}
                  onClick={() => void beginApproval()}
                >
                  {busy ? "Loading…" : "Approve Request"}
                </Button>
              </>
            ) : (
              <Button variant="ghost" onClick={() => setDetail(null)}>
                Close
              </Button>
            )}
          </div>
        </Modal >
      )
      }

      {
        approvalOpen && detail && course && approvalOptions && (
          <Modal
            open
            onClose={() => {
              if (!busy) setApprovalOpen(false);
            }}
            className="max-h-[92vh] w-full max-w-md md:max-w-lg space-y-6 overflow-y-auto font-sans p-6 rounded-3xl outline outline-1 outline-offset-[-1px] outline-rose-50 bg-white"
          >
            {/* Header */}
            <div className="self-stretch inline-flex justify-between items-start">
              <h2 className="text-gray-600 text-2xl font-medium font-sans">Approve Request</h2>
              <IconButton label="Close" icon="close" size="sm" onClick={() => setApprovalOpen(false)} />
            </div>

            {/* Course Summary Card */}
            <div className="self-stretch p-3 bg-neutral-50 rounded-xl outline outline-1 outline-offset-[-1px] outline-rose-50 flex flex-col justify-center items-start gap-3">
              <div className="self-stretch inline-flex justify-start items-center gap-3">
                <div className="size-10 px-3 py-2.5 bg-radial-[at_50%_0%] from-amber-400 to-orange-500 rounded-full flex justify-center items-center gap-3 shrink-0 shadow-sm">
                  <LordIcon src="book" size={20} colors="primary:#ffffff,secondary:#ffffff" />
                </div>
                <div className="flex-1 min-w-0 flex flex-col justify-start items-start gap-0.5">
                  <div className="self-stretch truncate text-gray-600 text-sm font-medium font-sans">
                    {String(course.course_name ?? course.proposed_course_name ?? "Course")}
                  </div>
                  <div className="self-stretch inline-flex items-center gap-1">
                    <LordIcon src="users" size={14} colors="primary:#de1641,secondary:#de1641" />
                    <span className="text-rose-600 text-xs font-medium font-sans">
                      {approvalOptions.remainingStudents} Students
                    </span>
                  </div>
                </div>
                <div className="px-3 py-1 bg-gray-200 rounded-full outline outline-1 outline-offset-[-1px] outline-zinc-950/60 flex justify-center items-center shrink-0">
                  <span className="text-zinc-950/60 text-xs font-medium font-sans">
                    Type: {deliveryLabel(course.delivery_type)}
                  </span>
                </div>
              </div>
              <div className="self-stretch h-px bg-zinc-950/20" />
              <div className="self-stretch inline-flex items-center gap-2">
                <LordIcon src="calendar-dots" size={18} colors="primary:#4b5563,secondary:#9ca3af" className="shrink-0" />
                <div className="text-sm font-medium font-sans">
                  <span className="text-zinc-950/60">Date: </span>
                  <span className="text-gray-600">{dateRange(course)}</span>
                </div>
              </div>
            </div>

            {detail?.item.form_type === "REGISTRATION" ? (
              <>
                {(() => {
                  const students = parseRegistrationStudents(course.special_instruction);
                  if (!students.length) return null;
                  return (
                    <div className="self-stretch p-3 bg-neutral-50 rounded-xl outline outline-1 outline-offset-[-1px] outline-rose-50 flex flex-col gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-rose-600 font-sans">
                        <LordIcon src="users" size={15} colors="primary:#de1641,secondary:#de1641" />
                        <span>Students ({students.length})</span>
                      </div>
                      <div className="space-y-2">
                        {students.map((student) => (
                          <div key={student.number} className="rounded-lg border border-rose-100 bg-white px-3 py-2 text-xs font-sans">
                            <div className="font-semibold text-rose-600">Student {student.number}</div>
                            <div className="font-medium text-gray-800">{student.name || "-"}</div>
                            <div className="text-zinc-600">{student.email || "-"}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
                {parseTrainingHours(course.special_instruction) && (
                  <div className="self-stretch p-3 bg-neutral-50 rounded-xl outline outline-1 outline-offset-[-1px] outline-rose-50">
                    <div className="text-xs font-medium text-rose-600 font-sans">Training Hours</div>
                    <div className="mt-1 text-sm text-gray-700 font-sans">{parseTrainingHours(course.special_instruction)}</div>
                  </div>
                )}
              </>
            ) : (
              (() => {
                const studentEmails = parseRegistrationStudents(course.special_instruction)
                  .map((student) => student.email)
                  .filter(Boolean);
                if (!studentEmails.length) return null;
                return (
                  <div className="self-stretch p-3 bg-neutral-50 rounded-xl outline outline-1 outline-offset-[-1px] outline-rose-50 flex flex-col gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-rose-600 font-sans">
                      <LordIcon src="mail" size={15} colors="primary:#de1641,secondary:#de1641" />
                      <span>Student Emails ({studentEmails.length} notes):</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {studentEmails.map((email, idx) => (
                        <span key={idx} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-xs text-gray-700 border border-rose-100 shadow-2xs font-sans">
                          <span className="text-[10px] font-semibold text-rose-500">#{idx + 1}</span>
                          <span className="font-medium text-gray-800">{email}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })()
            )}

            {detail?.item.form_type === "REGISTRATION" && (
              <div className="rounded-2xl border border-rose-100 bg-neutral-50/70 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <LordIcon src="check-list" size={16} colors="primary:#de1641,secondary:#de1641" />
                    <span className="text-sm font-medium text-gray-800 font-sans">
                      Approval Option *
                    </span>
                  </div>
                </div>
                <p className="text-xs text-zinc-500 font-sans">
                  Choose whether to schedule a new Public class or merge these registered students into an existing class.
                </p>
                <div className="flex items-center gap-6 pt-1">
                  <Checkbox
                    label={
                      <span className={`text-sm font-sans transition-colors ${approvalMode === "NEW" ? "text-rose-600 font-medium" : "text-zinc-400 font-normal"}`}>
                        New Training
                      </span>
                    }
                    checked={approvalMode === "NEW"}
                    onChange={() => {
                      setApprovalMode("NEW");
                      setSelectedTargetTrainingId("");
                    }}
                  />
                  <Checkbox
                    label={
                      <span className={`text-sm font-sans transition-colors ${approvalMode === "EXISTING" ? "text-rose-600 font-medium" : "text-zinc-400 font-normal"}`}>
                        Existing Training
                      </span>
                    }
                    checked={approvalMode === "EXISTING"}
                    onChange={() => {
                      setApprovalMode("EXISTING");
                    }}
                  />
                </div>
              </div>
            )}

            {detail?.item.form_type === "REGISTRATION" && approvalMode === "EXISTING" ? (
              <div className="space-y-4">
                {(!approvalOptions.existingClassCandidates || approvalOptions.existingClassCandidates.length === 0) ? (
                  <div className="space-y-4">
                    <InfoBox variant="destructive" title="No Existing Training Available">
                      There are currently no active scheduled or ongoing Public classes for this course. Please switch to &quot;New Training&quot; to schedule a new class.
                    </InfoBox>
                    <div className="flex justify-end items-center gap-3 pt-2">
                      <Button variant="ghost" disabled={busy} onClick={() => setApprovalOpen(false)}>
                        Cancel
                      </Button>
                      <Button
                        variant="primary"
                        onClick={() => {
                          setApprovalMode("NEW");
                          setSelectedTargetTrainingId("");
                        }}
                      >
                        Switch to New Training
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <Dropdown
                      label="Select Target Public Training *"
                      value={selectedTargetTrainingId}
                      onChange={(value) => {
                        setSelectedTargetTrainingId(value);
                        setExistingCoTrainerIds([]);
                      }}
                      options={[
                        { value: "", label: "Pick an Existing Public Training" },
                        ...approvalOptions.existingClassCandidates.map((cand) => {
                          const isOnline = cand.training_type.includes("ONLINE");
                          const capLabel = isOnline
                            ? `Online · ${cand.expected_students} students`
                            : `Room: ${cand.room_name ?? "None"} · Cap: ${cand.expected_students}/${cand.room_capacity ?? "?"} (${cand.can_fit ? "Fits" : "Over Capacity"})`;
                          return {
                            value: cand.id,
                            disabled: !cand.can_fit,
                            label: (
                              <span className="flex items-center justify-between gap-2 w-full">
                                <span className="truncate">{cand.class_code} · {cand.name}</span>
                                <Badge
                                  variant={cand.can_fit ? "neutral" : "danger"}
                                  className="shrink-0 text-[10px] px-2 py-0.5"
                                >
                                  {capLabel}
                                </Badge>
                              </span>
                            ),
                          };
                        }),
                      ]}
                    />

                    {(() => {
                      const selectedCand = approvalOptions.existingClassCandidates?.find((c) => c.id === selectedTargetTrainingId);
                      if (!selectedCand) return null;

                      const isOnline = selectedCand.training_type.includes("ONLINE");
                      const currentStudents = selectedCand.expected_students;
                      const addingStudents = approvalOptions.remainingStudents;
                      const totalAfterMerge = currentStudents + addingStudents;
                      const roomCapacity = selectedCand.room_capacity;

                      return (
                        <div className="rounded-xl border border-rose-50 bg-[#FFFAFB] p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB] flex flex-col gap-3 font-sans">
                          {/* Header: Class Code, Name, and Status Badge */}
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-blue-500 text-lg font-medium font-sans truncate">{selectedCand.class_code}</div>
                              <p className="text-xs text-zinc-600 truncate">{selectedCand.name}</p>
                            </div>
                            <Badge variant={selectedCand.status === "ONGOING" ? "success" : "neutral"} className="text-xs shrink-0">
                              {selectedCand.status}
                            </Badge>
                          </div>

                          <div className="self-stretch h-px bg-zinc-950/10" />

                          {/* Candidate Details with LordIcon, title, and value like other cards */}
                          <div className="self-stretch flex flex-col justify-start items-start gap-3 text-sm">
                            <div className="self-stretch flex justify-between items-center gap-4">
                              <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                                <LordIcon src="avatar-circle" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                                <span className="font-sans">Trainer</span>
                              </div>
                              <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right">
                                {selectedCand.trainer_name || "Unassigned"}
                              </div>
                            </div>

                            <div className="self-stretch flex justify-between items-center gap-4">
                              <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                                <LordIcon src="room" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                                <span className="font-sans">Room</span>
                              </div>
                              <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right">
                                {selectedCand.room_name || (isOnline ? "Online Platform" : "None")}
                              </div>
                            </div>

                            <div className="self-stretch flex justify-between items-center gap-4">
                              <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                                <LordIcon src="calendar-dots" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                                <span className="font-sans">Schedule Dates</span>
                              </div>
                              <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right" title={formatDates(datesFromItem({ requested_dates: selectedCand.training_dates } as Item)) || selectedCand.training_dates || "-"}>
                                {formatDates(datesFromItem({ requested_dates: selectedCand.training_dates } as Item)) || selectedCand.training_dates || "-"}
                              </div>
                            </div>

                            <div className="self-stretch flex justify-between items-center gap-4">
                              <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                                <LordIcon src="receipt" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                                <span className="font-sans">Training Type</span>
                              </div>
                              <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right">
                                {selectedCand.training_type}
                              </div>
                            </div>
                          </div>

                          <div className="rounded-xl border border-rose-100 bg-white p-3 space-y-2">
                            <div className="text-xs font-medium text-gray-700">Add Co-Trainers (Optional)</div>
                            <p className="text-[11px] text-zinc-500">Selected co-trainers can monitor this class but cannot edit its records.</p>
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              {approvalOptions.trainers
                                .filter((trainer) => trainer.id !== selectedCand.trainer_id && !selectedCand.co_trainer_ids.includes(trainer.id))
                                .map((trainer) => (
                                  <Checkbox
                                    key={trainer.id}
                                    label={trainer.name}
                                    checked={existingCoTrainerIds.includes(trainer.id)}
                                    onChange={(checked) => setExistingCoTrainerIds((current) => checked ? [...current, trainer.id] : current.filter((id) => id !== trainer.id))}
                                  />
                                ))}
                            </div>
                          </div>

                          {/* Room Capacity InfoBox Verification */}
                          {!isOnline && roomCapacity != null ? (
                            <InfoBox
                              variant={selectedCand.can_fit ? "success" : "destructive"}
                              icon={selectedCand.can_fit ? "check-circle" : "cross-circle"}
                              title="Room Capacity:"
                              action={
                                <span className={`text-[16px] font-medium leading-none ${selectedCand.can_fit ? "text-emerald-600" : "text-red-600"}`}>
                                  {selectedCand.can_fit ? "Capacity OK" : "Capacity Exceeded"}
                                </span>
                              }
                              className="mt-1"
                            >
                              <div className="space-y-2 pt-1">
                                <div className="flex items-center justify-between text-xs text-zinc-600">
                                  <span>
                                    {selectedCand.class_code} ({currentStudents} student{currentStudents === 1 ? "" : "s"}) + ({addingStudents} student{addingStudents === 1 ? "" : "s"}) = <span className="font-medium text-gray-800">{totalAfterMerge} students</span>
                                  </span>
                                  <span>
                                    Room Capacity: <span className="font-medium text-gray-800">{roomCapacity} seats</span>
                                  </span>
                                </div>

                                <div className="self-stretch h-px bg-zinc-950/10" />

                                {selectedCand.can_fit ? (
                                  <p className="text-xs text-emerald-800 font-medium">
                                    {selectedCand.remaining_capacity} seats remaining in {selectedCand.room_name} after joining.
                                  </p>
                                ) : (
                                  <p className="text-xs text-red-700 font-medium">
                                    Exceeds capacity by {totalAfterMerge - roomCapacity} students! Cannot merge into this Training room.
                                  </p>
                                )}
                              </div>
                            </InfoBox>
                          ) : (
                            <InfoBox
                              variant="default"
                              icon="info"
                              title="Room Capacity:"
                              action={
                                <span className="text-[16px] font-medium text-blue-600 leading-none">
                                  Capacity OK
                                </span>
                              }
                              className="mt-1"
                            >
                              <div className="space-y-2 pt-1">
                                <div className="flex items-center justify-between text-xs text-zinc-600">
                                  <span>
                                    {selectedCand.class_code} ({currentStudents} student{currentStudents === 1 ? "" : "s"}) + ({addingStudents} student{addingStudents === 1 ? "" : "s"}) = <span className="font-medium text-gray-800">{totalAfterMerge} students</span>
                                  </span>
                                  <span>Unlimited (Online)</span>
                                </div>
                                <div className="self-stretch h-px bg-zinc-950/10" />
                                <p className="text-xs text-blue-700 font-medium">
                                  Online classes have no physical room limit. All participants can join.
                                </p>
                              </div>
                            </InfoBox>
                          )}
                        </div>
                      );
                    })()}

                    {dialogError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-600 font-sans">{dialogError}</p>}

                    <div className="flex justify-end items-center gap-3 pt-2">
                      <Button variant="ghost" disabled={busy} onClick={() => setApprovalOpen(false)}>
                        Cancel
                      </Button>
                      <Button
                        variant="primary"
                        rightIcon="check"
                        disabled={
                          busy ||
                          !selectedTargetTrainingId ||
                          !approvalOptions.existingClassCandidates?.find((c) => c.id === selectedTargetTrainingId)?.can_fit
                        }
                        onClick={() => void approve()}
                      >
                        {busy ? "Merging…" : "Approve & Join Class"}
                      </Button>
                    </div>
                  </>
                )}
              </div>
            ) : cannotFit ? (
              <div className="space-y-4">
                <InfoBox variant="destructive" title="No Room Available">
                  There are no active rooms or combined room capacity that can accommodate {approvalOptions.remainingStudents} students for the requested schedule ({dateRange(course)}). This Request Form cannot be approved and will be rejected.
                </InfoBox>
                {dialogError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-600 font-sans">{dialogError}</p>}
                <div className="flex justify-end items-center gap-3 pt-2">
                  <Button variant="ghost" disabled={busy} onClick={() => setApprovalOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    variant="destructive"
                    leftIcon="close"
                    disabled={busy}
                    onClick={() => void rejectImmediately()}
                  >
                    {busy ? "Rejecting…" : "Reject Request"}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {/* CONDITION 2: SPLIT TRAINING NOTICE (NO SINGLE ROOM FITS, BUT COMBINED FITS) */}
                {canSplitFit && (
                  <InfoBox variant="destructive" title="Room Capacity Notice">
                    No single available room can accommodate {approvalOptions.remainingStudents} students. The request has been split across multiple rooms to fit the capacity. Please assign an additional trainer and room below.
                  </InfoBox>
                )}

                {/* Training Allocations */}
                {canSplitFit ? (
                  <div className="space-y-4">
                    {allocationPreview.map((allocation, index) => (
                      <div key={allocation.key} className="space-y-3 rounded-2xl border border-rose-50 bg-neutral-50/50 p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium text-gray-600 font-sans">
                            {index === 0 ? "Course Trainer *" : "Additional Separated Training *"}
                          </span>
                          <span className="text-xs font-medium text-rose-600 font-sans">
                            For {allocation.students} Students
                          </span>
                        </div>
                        <Dropdown
                          label={index === 0 ? "Course Trainer *" : "Additional Course Trainer *"}
                          value={allocation.trainerId}
                          onChange={(value) => setAllocationSelections((current) => current.map((row) => row.key === allocation.key ? { ...row, trainerId: value, coTrainerIds: row.coTrainerIds.filter((id) => id !== value) } : row))}
                          options={trainerOptions}
                        />
                        <div className="rounded-xl border border-rose-50 bg-white p-3">
                          <p className="mb-2 text-xs font-medium text-gray-600">Co-trainer (optional)</p>
                          <div className="grid max-h-32 grid-cols-1 gap-2 overflow-y-auto">
                            {approvalOptions.trainers.filter((trainer) => trainer.id !== allocation.trainerId).map((trainer) => (
                              <Checkbox
                                key={trainer.id}
                                label={trainer.name}
                                checked={allocation.coTrainerIds.includes(trainer.id)}
                                disabled={Boolean((trainer.booking_conflicts.length || trainer.unavailable_conflicts.length) && !allocation.coTrainerIds.includes(trainer.id))}
                                onChange={(checked) => setAllocationSelections((current) => current.map((row) => row.key === allocation.key ? { ...row, coTrainerIds: checked ? [...row.coTrainerIds, trainer.id] : row.coTrainerIds.filter((id) => id !== trainer.id) } : row))}
                              />
                            ))}
                          </div>
                        </div>
                        {approvalOptions.roomRequired ? (
                          <Dropdown
                            label={index === 0 ? `Pick a Room (For ${allocation.students} Students) *` : `Additional Room (For ${allocation.students} Students) *`}
                            value={allocation.roomId}
                            onChange={(value) => setAllocationSelections((current) => current.map((row) => row.key === allocation.key ? { ...row, roomId: value } : row))}
                            options={roomOptions}
                          />
                        ) : (
                          <p className="rounded-xl bg-neutral-50 p-3 text-xs text-zinc-600 font-sans">
                            Room selection is not required for this location.
                          </p>
                        )}
                        {index > 0 && (
                          <div className="flex justify-end">
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={busy}
                              onClick={() => setAllocationSelections((current) => current.filter((row) => row.key !== allocation.key))}
                              className="!text-red-600 hover:!bg-red-50 text-xs"
                            >
                              Remove this Training
                            </Button>
                          </div>
                        )}
                      </div>
                    ))}
                    {approvalOptions.roomRequired && remainingAfterSelection > 0 && (
                      <Button
                        variant="ghost"
                        disabled={busy || allocationSelections.some((selection) => !selection.trainerId || !selection.roomId)}
                        onClick={() => setAllocationSelections((current) => [...current, { key: crypto.randomUUID(), trainerId: "", roomId: "", coTrainerIds: [] }])}
                        className="font-sans text-xs"
                      >
                        + Add separated Training
                      </Button>
                    )}
                  </div>
                ) : (
                  /* SINGLE TRAINING ALLOCATION */
                  <div className="space-y-4">
                    <Dropdown
                      label="Course Trainer *"
                      value={allocationSelections[0]?.trainerId ?? ""}
                      onChange={(value) => setAllocationSelections((current) => current.map((row, idx) => idx === 0 ? { ...row, trainerId: value, coTrainerIds: row.coTrainerIds.filter((id) => id !== value) } : row))}
                      options={trainerOptions}
                    />
                    <div className="rounded-xl border border-rose-50 bg-neutral-50 p-3">
                      <p className="mb-2 text-xs font-medium text-gray-600">Co-trainer (optional)</p>
                      <div className="grid max-h-32 grid-cols-1 gap-2 overflow-y-auto">
                        {approvalOptions.trainers.filter((trainer) => trainer.id !== allocationSelections[0]?.trainerId).map((trainer) => (
                          <Checkbox
                            key={trainer.id}
                            label={trainer.name}
                            checked={allocationSelections[0]?.coTrainerIds.includes(trainer.id) ?? false}
                            disabled={Boolean((trainer.booking_conflicts.length || trainer.unavailable_conflicts.length) && !allocationSelections[0]?.coTrainerIds.includes(trainer.id))}
                            onChange={(checked) => setAllocationSelections((current) => current.map((row, idx) => idx === 0 ? { ...row, coTrainerIds: checked ? [...row.coTrainerIds, trainer.id] : row.coTrainerIds.filter((id) => id !== trainer.id) } : row))}
                          />
                        ))}
                      </div>
                    </div>
                    {approvalOptions.roomRequired ? (
                      <Dropdown
                        label={`Pick a Room (For ${approvalOptions.remainingStudents} Students) *`}
                        value={allocationSelections[0]?.roomId ?? ""}
                        onChange={(value) => setAllocationSelections((current) => current.map((row, idx) => idx === 0 ? { ...row, roomId: value } : row))}
                        options={roomOptions}
                      />
                    ) : (
                      <p className="rounded-xl bg-neutral-50 p-3 text-xs text-zinc-600 font-sans">
                        Room selection is not required for this location.
                      </p>
                    )}
                  </div>
                )}

                {/* Course-bound Book */}
                <div className="space-y-4">
                  <div>
                    <Dropdown
                      label="Book"
                      value={bookId}
                      onChange={(value) => setBookId(value)}
                      options={bookOptions}
                    />
                    {(() => {
                      const bookList = approvalOptions.books ?? approvalOptions.syllabuses ?? [];
                      const selectedBook = bookList.find((s) => s.id === bookId);
                      if (selectedBook?.file_url) {
                        return (
                          <div className="mt-1.5 flex justify-end">
                            <a
                              href={selectedBook.file_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 hover:underline"
                            >
                              <LordIcon src="download" size={14} colors="primary:#de1641,secondary:#de1641" />
                              Download {selectedBook.version}
                            </a>
                          </div>
                        );
                      }
                      return null;
                    })()}
                    {(approvalOptions.books ?? approvalOptions.syllabuses ?? []).length === 0 && (
                      <span className="mt-1 block text-xs text-red-600 font-sans">
                        No book is attached to this Course. You can add one to the scheduled Training later.
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-500 font-sans">
                    All Practice Files attached to this Course will be added to each Training created from this Request Form.
                  </p>
                </div>

                {/* Info Notice Box */}
                <InfoBox title="Room Availability">
                  Rooms are checked against Training sessions and standalone bookings for the selected session times. All conflicts block approval.
                </InfoBox>

                {/* Validation Warnings */}
                {duplicateTrainer && (
                  <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-700 font-sans">
                    Each simultaneous Training needs a different Trainer.
                  </p>
                )}
                {duplicateRoom && (
                  <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-700 font-sans">
                    Each simultaneous Training needs a different Room.
                  </p>
                )}
                {hasTrainerConflict && (
                  <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-700 font-sans">
                    A selected Trainer is marked unavailable on one of the requested dates.
                  </p>
                )}
                {hasTrainerClassConflict && (
                  <InfoBox variant="destructive" title="Trainer Schedule Conflict">
                    The selected Trainer already has a Training session that overlaps with the requested date and time. Choose another Trainer.
                  </InfoBox>
                )}
                {hasTrainerBooking && (
                  <InfoBox title="Temporary Trainer Booking">
                    The selected Trainer has a standalone booking on a requested date. Approving this form will replace that booking with the Training schedule.
                  </InfoBox>
                )}
                {remainingAfterSelection > 0 && selectedAllocationStudents > 0 && !canSplitFit && (
                  <InfoBox variant="destructive" title="Incomplete Allocation">
                    These Room capacities allocate {selectedAllocationStudents} of {approvalOptions.remainingStudents} remaining students. {remainingAfterSelection} will stay in the inbox for a later allocation.
                  </InfoBox>
                )}

                {dialogError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-600 font-sans">{dialogError}</p>}

                {/* Footer Actions */}
                <div className="flex justify-end items-center gap-3 pt-2">
                  <Button variant="ghost" disabled={busy} onClick={() => setApprovalOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    rightIcon="check"
                    disabled={
                      busy ||
                      (Boolean(bookId) && !approvalOptions.books.some((book) => book.id === bookId)) ||
                      !allocationSelections.length ||
                      allocationSelections.some((selection) => !selection.trainerId || (approvalOptions.roomRequired && (!selection.roomId || !approvalOptions.rooms.some((room) => room.id === selection.roomId)))) ||
                      selectedAllocationStudents <= 0 ||
                      duplicateTrainer ||
                      duplicateRoom ||
                      hasTrainerConflict ||
                      hasTrainerClassConflict
                    }
                    onClick={() => void approve()}
                  >
                    {busy ? "Saving…" : "Approve Request"}
                  </Button>
                </div>
              </div>
            )}
          </Modal>
        )
      }

      {
        declineOpen && detail && (
          <Modal
            open
            onClose={() => {
              if (!busy) setDeclineOpen(false);
            }}
            className="w-full max-w-md space-y-6"
          >
            <div className="flex items-start justify-between">
              <h2 className="text-2xl font-medium text-gray-600">Decline Reason</h2>
              <IconButton label="Close" icon="close" size="sm" onClick={() => setDeclineOpen(false)} />
            </div>
            <label className="block text-sm text-gray-600">
              Give Decline Reason *
              <textarea
                className="mt-1 min-h-24 w-full rounded-xl border border-rose-600 bg-neutral-50 px-3 py-2.5 outline-none focus:ring-2 focus:ring-rose-100 font-sans text-sm"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Because…"
                maxLength={4000}
              />
            </label>
            {dialogError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-600">{dialogError}</p>}
            <div className="flex justify-end gap-3">
              <Button variant="ghost" disabled={busy} onClick={() => setDeclineOpen(false)}>
                Cancel
              </Button>
              <Button disabled={busy} onClick={() => void decline()}>
                {busy ? "Saving…" : "Confirm Decline"}
              </Button>
            </div>
          </Modal>
        )
      }
    </AppShell >
  );
}
