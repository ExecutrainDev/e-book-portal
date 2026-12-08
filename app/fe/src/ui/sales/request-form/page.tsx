"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@mis/ui/badge";
import { Button, AddButton } from "@mis/ui/button";
import { Checkbox } from "@mis/ui/checkbox";
import { DatePicker } from "@mis/ui/date-picker";
import { DeleteConfirmationModal } from "@mis/ui/delete-confirmation-modal";
import { Dropdown } from "@mis/ui/dropdown";
import { EmptyState } from "@mis/ui/empty-state";
import { IconButton } from "@mis/ui/icon-button";
import { Modal } from "@mis/ui/modal";
import { Input } from "@mis/ui/input";
import { DropBox } from "@mis/ui/drop-box";
import { NumberInput } from "@mis/ui/number-input";
import { LordIcon } from "@mis/ui/lord-icon";
import { Pagination } from "@mis/ui/pagination";
import { RadioButton } from "@mis/ui/radio-button";
import { TimePicker } from "@mis/ui/time-picker";
import { useToast } from "@mis/ui/toast";
import { useApi } from "@/hooks/use-api";
import { formatDate } from "@/lib/date-format";
import { beginSalesMailboxConnection } from "@/lib/auth/quotation-mailbox-callback";
import { WithdrawConfirmation } from "./dialog/withdraw-confirmation";

type Account = { id: string; name: string; address?: string | null; fax_number?: string | null };
type Pic = { id: string; name: string; email: string; phone_number?: string | null };
type Course = { id: string; name: string; duration_minutes: number };
type Quote = {
  id: string;
  quotation_code: string;
  class_type: "PUBLIC" | "PRIVATE" | "INHOUSE" | "ONLINE_PUBLIC" | "ONLINE_PRIVATE";
  account_name: string;
  pic_name: string;
};
type QuotePreview = {
  quote: {
    account_id: string;
    pic_profile_id: string;
    quotation_code: string;
    class_type: string;
    account_name: string;
    account_address?: string;
    account_fax_number?: string;
    pic_name: string;
    pic_email: string;
    pic_phone_number?: string;
  };
  lines: Array<{
    course_id: string;
    amount_student: number;
    class_type: string;
    course_name: string;
  }>;
};
type Session = { date: string };
type DetailCourse = {
  courseId: string;
  proposedCourseName: string;
  amountStudent: number;
  amountObserver?: number | null;
  studentNames?: string[];
  studentEmails?: string[];
  deliveryType: string;
  classFormat: "ONLINE" | "OFFLINE" | "INHOUSE" | "HYBRID";
  serviceType: string;
  language: string;
  trainingHours?: string;
  roomRental: boolean | null;
  roomPc: string | null;
  roomServices: string[];
  locationType: "INTERNAL" | "CLIENT" | "ONLINE";
  locationName: string;
  locationAddress: string;
  specialInstruction: string;
  sessions: Session[];
};
type Row = {
  id: string;
  request_form_number: string;
  training_id?: string | null;
  form_type?: "REQUEST" | "REGISTRATION";
  status: "DRAFT" | "WAITING" | "REVISION" | "APPROVED" | "CANCELLED";
  invoice_issued?: boolean;
  account_name: string;
  pic_name: string;
  quotation_code: string | null;
  course_count: number;
  attachment_count: number;
  review_note: string | null;
  po_reference: string | null;
  requested_course: string | null;
  delivery_type: string | null;
  students: number | null;
  requested_dates: string | null;
};

function displayRequestChecklistInstruction(value: string): string {
  return value.replace(
    /^Has (Souvenir|Hardcopy Certificate|Hardcopy Manual Book|Training Report):\s*Yes$/i,
    "$1"
  );
}
type Details = {
  item: Row & {
    quotation_id: string | null;
    account_id: string;
    pic_profile_id: string;
    pic_email?: string;
    pic_phone_number?: string | null;
    account_address?: string | null;
    account_fax_number?: string | null;
    quotation_class_type?: string | null;
    training_title?: string | null;
    industry_name?: string | null;
    field_pic_name?: string | null;
    field_pic_number?: string | null;
    field_pic_is_same_as_pic?: boolean;
  };
  courses: Array<Record<string, unknown>>;
  attachments: Array<{ id: string; file_name: string; file_size: number; download_url: string }>;
};

const statusLabel = (status: Row["status"]) =>
  ({ DRAFT: "Draft", WAITING: "Waiting", REVISION: "Declined", APPROVED: "Approved", CANCELLED: "Cancelled" })[status];

const statusVariant = (status: Row["status"]) =>
  status === "APPROVED"
    ? ("success" as const)
    : status === "WAITING"
      ? ("warning" as const)
      : status === "REVISION" || status === "CANCELLED"
        ? ("danger" as const)
        : ("neutral" as const);

const deliveryTypeLabel = (type: string) =>
  (
    ({
      ONLINE: "Online",
      OFFLINE: "Offline",
      HYBRID: "Hybrid",
      PUBLIC: "Public",
      PRIVATE: "Private",
      INHOUSE: "In-house",
      ONLINE_PRIVATE: "Online Private",
      ONLINE_PUBLIC: "Online Public",
    }) as Record<string, string>
  )[type] ?? type;

function formatSessionDates(dates: string[]) {
  const sorted = [...new Set(dates.filter(Boolean))].sort();
  if (!sorted.length) return "-";
  return sorted.map(formatDate).join(", ");
}

const choice = (label: string, selected: boolean) => (
  <Checkbox key={label} label={label} checked={selected} disabled />
);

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
            <LordIcon
              src="building"
              size={17}
              colors="primary:#de1641,secondary:#de1641"
              className="shrink-0"
            />
            <span className="font-sans">Company Address</span>
          </div>
          <div className="flex-1 text-gray-700 font-medium font-sans text-right break-words">
            {accountAddress || "-"}
          </div>
        </div>
        <div className="self-stretch flex justify-between items-center gap-4">
          <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
            <LordIcon
              src="telephone"
              size={17}
              colors="primary:#de1641,secondary:#de1641"
              className="shrink-0"
            />
            <span className="font-sans">Fax Number</span>
          </div>
          <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right">
            {accountFaxNumber || "-"}
          </div>
        </div>
        <div className="self-stretch h-px bg-zinc-950/10" />
        <div className="self-stretch flex justify-between items-center gap-4">
          <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
            <LordIcon
              src="avatar-circle"
              size={17}
              colors="primary:#de1641,secondary:#de1641"
              className="shrink-0"
            />
            <span className="font-sans">PIC</span>
          </div>
          <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right">
            {picName || "-"}
          </div>
        </div>
        <div className="self-stretch flex justify-between items-center gap-4">
          <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
            <LordIcon
              src="mail"
              size={17}
              colors="primary:#de1641,secondary:#de1641"
              className="shrink-0"
            />
            <span className="font-sans">PIC Email</span>
          </div>
          <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right">
            {picEmail || "-"}
          </div>
        </div>
        <div className="self-stretch flex justify-between items-center gap-4">
          <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
            <LordIcon
              src="smartphone"
              size={17}
              colors="primary:#de1641,secondary:#de1641"
              className="shrink-0"
            />
            <span className="font-sans">PIC Number</span>
          </div>
          <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right">
            {picPhoneNumber || "-"}
          </div>
        </div>
        <div className="self-stretch h-px bg-zinc-950/10" />
        <div className="self-stretch flex justify-between items-center gap-4">
          <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
            <LordIcon
              src="book"
              size={17}
              colors="primary:#de1641,secondary:#de1641"
              className="shrink-0"
            />
            <span className="font-sans">Course</span>
          </div>
          <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right">
            {courseName || "-"}
          </div>
        </div>
        <div className="self-stretch flex justify-between items-center gap-4">
          <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
            <LordIcon
              src="figures"
              size={17}
              colors="primary:#de1641,secondary:#de1641"
              className="shrink-0"
            />
            <span className="font-sans">Class Category</span>
          </div>
          <div className="flex-1 truncate text-gray-700 font-medium font-sans text-right">
            {courseType || "-"}
          </div>
        </div>
        <div className="self-stretch flex justify-between items-center gap-4">
          <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
            <LordIcon
              src="users"
              size={17}
              colors="primary:#de1641,secondary:#de1641"
              className="shrink-0"
            />
            <span className="font-sans">Amount Student</span>
          </div>
          <div className="flex-1 text-gray-700 font-medium font-sans text-right">
            {amountStudent || "-"}
          </div>
        </div>
        <div className="self-stretch flex justify-between items-center gap-4">
          <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
            <LordIcon
              src="calendar-dots"
              size={17}
              colors="primary:#de1641,secondary:#de1641"
              className="shrink-0"
            />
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

const emptyCourse = (): DetailCourse => ({
  courseId: "",
  proposedCourseName: "",
  amountStudent: 1,
  amountObserver: null,
  studentNames: [""],
  studentEmails: [""],
  deliveryType: "PRIVATE",
  classFormat: "OFFLINE",
  serviceType: "STANDARD",
  language: "Indonesia",
  trainingHours: "08:30 - 17:00 WIB",
  roomRental: null,
  roomPc: null,
  roomServices: [],
  locationType: "INTERNAL",
  locationName: "",
  locationAddress: "",
  specialInstruction: "",
  sessions: [],
});

export default function RequestFormPage({
  mode = "REQUEST",
}: {
  mode?: "REQUEST" | "REGISTRATION";
}) {
  const router = useRouter();
  const api = useApi();
  const { showToast } = useToast();
  const [mailboxGate, setMailboxGate] = useState<"checking" | "connecting" | "ready" | "error">(
    mode === "REGISTRATION" ? "ready" : "checking"
  );
  const [mailboxGateError, setMailboxGateError] = useState("");
  const mailboxGateStarted = useRef(false);
  const [items, setItems] = useState<Row[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [pics, setPics] = useState<Pic[]>([]);
  const [status, setStatus] = useState("ALL");
  const [deliveryType, setDeliveryType] = useState("ALL");
  const [accountFilter, setAccountFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState(false);
  const [selected, setSelected] = useState<Details | null>(null);
  const [withdrawConfirmationOpen, setWithdrawConfirmationOpen] = useState(false);
  const [deletingDraft, setDeletingDraft] = useState<Details | null>(null);
  const [editingId, setEditingId] = useState("");
  const [sourceTab, setSourceTab] = useState<"QUOTATION" | "MANUAL">("MANUAL");
  const [quotationId, setQuotationId] = useState("");
  const [quotePreview, setQuotePreview] = useState<QuotePreview | null>(null);
  const [accountId, setAccountId] = useState("");
  const [picId, setPicId] = useState("");
  const [sameAsPicField, setSameAsPicField] = useState(true);
  const [customPicName, setCustomPicName] = useState("");
  const [customPicNumber, setCustomPicNumber] = useState("");
  const [lines, setLines] = useState<DetailCourse[]>([emptyCourse()]);
  const [notes, setNotes] = useState<string[]>([]);
  const [hasSouvenir, setHasSouvenir] = useState(false);
  const [hasHardcopyCertificate, setHasHardcopyCertificate] = useState(false);
  const [hasHardcopyManualBook, setHasHardcopyManualBook] = useState(false);
  const [hasTrainingReport, setHasTrainingReport] = useState(false);
  const [hasPreAssessment, setHasPreAssessment] = useState(false);
  const [hasPrePostTest, setHasPrePostTest] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [existingAttachments, setExistingAttachments] = useState<
    Array<{ id: string; file_name: string; file_size: number; download_url: string }>
  >([]);

  useEffect(() => {
    if (mode === "REGISTRATION") return;
    let active = true;
    void api<{ mode: "smtp" | "microsoft"; mailbox: string | null }>("/api/v1/internal/quotations/mailbox")
      .then((mailboxStatus) => {
        if (!active) return;
        if (mailboxStatus.mode === "smtp" || mailboxStatus.mailbox) {
          setMailboxGate("ready");
          return;
        }
        if (mailboxGateStarted.current) return;
        mailboxGateStarted.current = true;
        setMailboxGate("connecting");
        void beginSalesMailboxConnection(api, "/sales/request-form").catch((cause) => {
          if (!active) return;
          setMailboxGateError(cause instanceof Error ? cause.message : "Could not start Microsoft mailbox connection");
          setMailboxGate("error");
        });
      })
      .catch((cause) => {
        if (!active) return;
        setMailboxGateError(cause instanceof Error ? cause.message : "Could not verify Microsoft mailbox connection");
        setMailboxGate("error");
      });
    return () => { active = false; };
  }, [api, mode]);

  const formName = mode === "REGISTRATION" ? "Registration Form" : "Request Form";
  const deliveryOptions: Array<[string, string]> =
    mode === "REGISTRATION"
      ? [
          ["OFFLINE", "Offline"],
          ["ONLINE", "Online"],
          ["HYBRID", "Hybrid"],
        ]
      : [
          ["ONLINE", "Online"],
          ["OFFLINE", "Offline"],
          ["INHOUSE", "In-house"],
          ["HYBRID", "Hybrid"],
        ];

  const trainingTitle = [
    ...new Set(
      lines
        .map((line) =>
          line.courseId === "OTHER"
            ? line.proposedCourseName.trim()
            : courses.find((course) => course.id === line.courseId)?.name
        )
        .filter(Boolean)
    ),
  ].join(" + ");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: "8",
        status,
        deliveryType,
        accountId: accountFilter,
        search,
        formType: mode,
      });
      const [list, opts] = await Promise.all([
        api<{ items: Row[]; total: number }>(`/api/v1/internal/request-forms?${params}`),
        api<{ accounts: Account[]; courses: Course[]; quotations: Quote[] }>(
          `/api/v1/internal/request-forms/options?formType=${mode}`
        ),
      ]);
      setItems(list.items);
      setTotal(list.total);
      setAccounts(opts.accounts);
      setCourses(opts.courses);
      setQuotes(opts.quotations);
    } catch (e) {
      setError(e instanceof Error ? e.message : `Could not load ${formName}s`);
    } finally {
      setLoading(false);
    }
  }, [api, page, status, deliveryType, accountFilter, search, mode, formName]);

  useEffect(() => {
    if (mailboxGate !== "ready") return;
    void load();
  }, [load, mailboxGate]);

  useEffect(() => {
    if (!accountId || quotationId) {
      setPics([]);
      return;
    }
    void api<{ items: Pic[] }>(`/api/v1/internal/request-forms/accounts/${accountId}/pics`)
      .then((v) => setPics(v.items))
      .catch(() => setPics([]));
  }, [api, accountId, quotationId]);

  function openNew() {
    setEditingId("");
    setSourceTab("MANUAL");
    setQuotationId("");
    setQuotePreview(null);
    setAccountId("");
    setPicId("");
    setSameAsPicField(true);
    setCustomPicName("");
    setCustomPicNumber("");
    setNotes([]);
    setHasSouvenir(false);
    setHasHardcopyCertificate(false);
    setHasHardcopyManualBook(false);
    setHasTrainingReport(false);
    setHasPreAssessment(false);
    setHasPrePostTest(false);
    setLines([
      {
        ...emptyCourse(),
        deliveryType: mode === "REGISTRATION" ? "PUBLIC" : "PRIVATE",
        locationType: "INTERNAL",
      },
    ]);
    setFiles([]);
    setExistingAttachments([]);
    setError("");
    setEditor(true);
  }

  async function openEdit(id: string) {
    try {
      const value = await api<Details>(`/api/v1/internal/request-forms/${id}`);
      setEditingId(id);
      setSourceTab(value.item.quotation_id ? "QUOTATION" : "MANUAL");
      setQuotationId(value.item.quotation_id ?? "");
      if (value.item.quotation_id) {
        const preview = await api<QuotePreview>(
          `/api/v1/internal/request-forms/quotations/${value.item.quotation_id}/preview?formType=${mode}`
        );
        setQuotePreview(preview);
      } else {
        setQuotePreview(null);
      }
      setAccountId(value.item.account_id);
      setPicId(value.item.pic_profile_id);
      const rawInstructions = String(value.courses[0]?.special_instruction ?? "")
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      let loadedSouvenir = false;
      let loadedCert = false;
      let loadedBook = false;
      let loadedReport = false;
      let loadedTrainingHours = "08:30 - 17:00 WIB";
      let loadedAmountObserver: number | null = null;
      let loadedPicName = value.item.field_pic_is_same_as_pic ? "" : value.item.field_pic_name ?? "";
      let loadedPicNumber = value.item.field_pic_is_same_as_pic ? "" : value.item.field_pic_number ?? "";
      let loadedPre = false;
      let loadedPrePost = false;
      const loadedCustomNotes: string[] = [];
      const loadedStudentNames: string[] = [];
      const loadedStudentEmails: string[] = [];
      let inStudentEmailsSection = false;

      for (const line of rawInstructions) {
        if (/^Has Souvenir:\s*(Yes|No)/i.test(line)) {
          loadedSouvenir = /Yes/i.test(line);
        } else if (/^Has Hardcopy Certificate:\s*(Yes|No)/i.test(line)) {
          loadedCert = /Yes/i.test(line);
        } else if (/^Has Hardcopy Manual Book:\s*(Yes|No)/i.test(line)) {
          loadedBook = /Yes/i.test(line);
        } else if (/^Has Training Report:\s*(Yes|No)/i.test(line)) {
          loadedReport = /Yes/i.test(line);
        } else if (/^Amount Observer:\s*(\d+)$/i.test(line)) {
          const match = line.match(/^Amount Observer:\s*(\d+)$/i);
          if (match) loadedAmountObserver = Number(match[1]);
        } else if (/^Training Hours:\s*(.+)$/i.test(line)) {
          const match = line.match(/^Training Hours:\s*(.+)$/i);
          if (match) loadedTrainingHours = match[1].trim();
        } else if (
          /^(Training Hours \(08\.30\s*-\s*17\.00 WIB\)|Waktu Pelaksanaan \(08\.30\s*-\s*17\.00 WIB\)|Execution Time 08\.30-17\.00 WIB):\s*(Yes|No)/i.test(
            line
          )
        ) {
          if (/Yes/i.test(line)) loadedTrainingHours = "08:30 - 17:00 WIB";
        } else if (/^(?:Field )?PIC Name:\s*(.+)$/i.test(line)) {
          const match = line.match(/^(?:Field )?PIC Name:\s*(.+)$/i);
          if (!loadedPicName && match) loadedPicName = match[1].trim();
        } else if (/^(?:Field )?PIC Number:\s*(.+)$/i.test(line)) {
          const match = line.match(/^(?:Field )?PIC Number:\s*(.+)$/i);
          if (!loadedPicNumber && match) loadedPicNumber = match[1].trim();
        } else if (
          /^(Pre-Training Assessment(?: \(Level 1 Evaluation\))?|Ada Pre-Training Assessment \(Evaluasi Level 1\)):\s*(Yes|No)/i.test(
            line
          )
        ) {
          loadedPre = /Yes/i.test(line);
        } else if (
          /^(Pre & Post Test(?: \(Level 2 Evaluation\))?|Ada Pre dan Post Test \(Evaluasi Level 2\)):\s*(Yes|No)/i.test(
            line
          )
        ) {
          loadedPrePost = /Yes/i.test(line);
        } else if (/^Student Names:|^Student Emails:/i.test(line)) {
          inStudentEmailsSection = true;
        } else if (/^Student Name \d+:/i.test(line)) {
          const match = line.match(/^Student Name \d+:\s*(.*)$/i);
          loadedStudentNames.push(match?.[1] === "-" ? "" : match?.[1] ?? "");
        } else if (/^Student \d+(?:\s*\(Primary\))?:\s*(.*)$/i.test(line)) {
          const match = line.match(/^Student \d+(?:\s*\(Primary\))?:\s*(.*)$/i);
          const email = match ? match[1].trim() : "";
          loadedStudentEmails.push(email === "-" ? "" : email);
        } else {
          inStudentEmailsSection = false;
          loadedCustomNotes.push(line);
        }
      }

      setHasSouvenir(loadedSouvenir);
      setHasHardcopyCertificate(loadedCert);
      setHasHardcopyManualBook(loadedBook);
      setHasTrainingReport(loadedReport);
      setHasPreAssessment(loadedPre);
      setHasPrePostTest(loadedPrePost);
      setNotes(loadedCustomNotes);
      if (loadedPicName || loadedPicNumber) {
        setSameAsPicField(false);
        setCustomPicName(loadedPicName);
        setCustomPicNumber(loadedPicNumber);
      } else {
        setSameAsPicField(true);
        setCustomPicName("");
        setCustomPicNumber("");
      }
      setLines(
        value.courses.slice(0, 1).map((c) => {
          const studentCount = Number(c.amount_student) || 1;
          return {
            courseId: c.proposed_course_name ? "OTHER" : String(c.course_id ?? ""),
            proposedCourseName: String(c.proposed_course_name ?? ""),
            amountStudent: studentCount,
            studentNames: Array.from(
              { length: studentCount },
              (_, i) => loadedStudentNames[i] ?? ""
            ),
            studentEmails: Array.from(
              { length: studentCount },
              (_, i) => loadedStudentEmails[i] ?? ""
            ),
            amountObserver:
              (c as Record<string, unknown>).amount_observer !== undefined &&
              (c as Record<string, unknown>).amount_observer !== null
                ? Number((c as Record<string, unknown>).amount_observer)
                : loadedAmountObserver,
            deliveryType: String(c.delivery_type),
            classFormat: String(c.class_format ?? (String(c.delivery_type).startsWith("ONLINE") ? "ONLINE" : c.delivery_type === "INHOUSE" && c.location_type === "CLIENT" ? "INHOUSE" : "OFFLINE")) as DetailCourse["classFormat"],
            serviceType: String(c.service_type || "STANDARD"),
            language: String(c.language || "Indonesia"),
            trainingHours: loadedTrainingHours || "08:30 - 17:00 WIB",
            roomRental: c.room_rental === null ? null : Boolean(c.room_rental),
            roomPc: c.room_pc ? String(c.room_pc) : null,
            roomServices: Array.isArray(c.room_services) ? (c.room_services as string[]) : [],
            locationType: c.location_type
              ? (String(c.location_type) as DetailCourse["locationType"])
              : "INTERNAL",
            locationName: String(c.location_name ?? ""),
            locationAddress: String(c.location_address ?? ""),
            specialInstruction: String(c.special_instruction ?? ""),
            sessions: (c.sessions as Array<Record<string, string>>).map((s) => ({
              date: String(s.date).slice(0, 10),
            })),
          };
        })
      );
      setFiles([]);
      setExistingAttachments(value.attachments ?? []);
      setEditor(true);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not open Request Form");
    }
  }

  function updateLine(index: number, change: Partial<DetailCourse>) {
    setLines((current) => current.map((line, i) => (i === index ? { ...line, ...change } : line)));
  }

  function updateCourseDeliveryType(index: number, value: DetailCourse["classFormat"]) {
    const isOnline = value === "ONLINE";
    const isClient = value === "INHOUSE";
    updateLine(index, {
      classFormat: value,
      locationType: isOnline ? "ONLINE" : isClient ? "CLIENT" : "INTERNAL",
      locationName: isOnline || !isClient ? "" : lines[index].locationName,
      locationAddress: isOnline || !isClient ? "" : lines[index].locationAddress,
    });
  }

  function toggleQuotationCourse(courseId: string) {
    const quotationLine = quotePreview?.lines.find((line) => line.course_id === courseId);
    if (!quotationLine || !quotePreview) return;
    setLines([
      {
        ...emptyCourse(),
        courseId,
        amountStudent: Number(quotationLine.amount_student) || 1,
        deliveryType: quotePreview.quote.class_type,
        classFormat: quotePreview.quote.class_type.startsWith("ONLINE") ? "ONLINE" : quotePreview.quote.class_type === "INHOUSE" ? "INHOUSE" : "OFFLINE",
        locationType: quotePreview.quote.class_type.startsWith("ONLINE") ? "ONLINE" : quotePreview.quote.class_type === "INHOUSE" ? "CLIENT" : "INTERNAL",
        locationName: "",
        locationAddress: "",
      },
    ]);
    setError("");
  }

  async function uploadFiles(formId: string) {
    for (const file of files) {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error(`Cannot read ${file.name}`));
        reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
        reader.readAsDataURL(file);
      });
      await api(`/api/v1/internal/request-forms/${formId}/attachments`, {
        method: "POST",
        body: JSON.stringify({ fileName: file.name, contentBase64: base64 }),
      });
    }
  }

  async function save(submit: boolean) {
    setBusy(true);
    setError("");
    const wasEditing = Boolean(editingId);
    const uploadedCount = files.length;
    const totalAttachments = files.length + existingAttachments.length;
    if (mode === "REGISTRATION" && totalAttachments === 0) {
      setError("Please upload a Registration Attachment");
      setBusy(false);
      return;
    }
    if (sourceTab === "MANUAL") {
      if (!accountId) {
        setError("Please select an Account");
        setBusy(false);
        return;
      }
      if (
        mode === "REQUEST" &&
        lines.some((line) => line.courseId === "OTHER" && !line.proposedCourseName.trim())
      ) {
        setError("Please enter the new Course name");
        setBusy(false);
        return;
      }
      if (mode === "REQUEST" && !picId) {
        setError("Please select a PIC");
        setBusy(false);
        return;
      }
      if (mode === "REQUEST" && !sameAsPicField) {
        if (!customPicName.trim()) {
          setError("Please enter a Field PIC Name");
          setBusy(false);
          return;
        }
        if (!customPicNumber.trim()) {
          setError("Please enter a Field PIC Number");
          setBusy(false);
          return;
        }
      }
      if (mode === "REGISTRATION") {
        for (const line of lines) {
          const count = line.amountStudent || 1;
          const names = line.studentNames ?? [];
          const emails = line.studentEmails ?? [];
          for (let i = 0; i < count; i++) {
            if (!(names[i] ?? "").trim()) {
              setError(count > 1 ? `Please enter Student Name ${i + 1}` : "Please enter Student Name");
              setBusy(false);
              return;
            }
            const email = (emails[i] ?? "").trim();
            if (!email) {
              setError(
                count > 1
                  ? `Please enter Student Email ${i + 1}`
                  : "Please enter Student Email"
              );
              setBusy(false);
              return;
            }
          }
        }
      }
    }
    try {
      const body = {
        formType: mode,
        quotationId: sourceTab === "QUOTATION" ? quotationId || null : null,
        accountId,
        picId,
        fieldPicName: sourceTab === "MANUAL" && !sameAsPicField ? customPicName.trim() : undefined,
        fieldPicNumber:
          sourceTab === "MANUAL" && !sameAsPicField ? customPicNumber.trim() : undefined,
        trainingTitle,
        courses: lines.map((line) => {
          const isOnline = line.classFormat === "ONLINE";
          const isClient = line.classFormat === "INHOUSE";
          const locationType = isOnline ? "ONLINE" : isClient ? "CLIENT" : "INTERNAL";
          const {
            studentNames: _studentNames,
            studentEmails: _studentEmails,
            ...restLine
          } = line;
          return {
            ...restLine,
            classFormat: line.classFormat,
            courseId: line.courseId === "OTHER" ? null : line.courseId,
            proposedCourseName:
              line.courseId === "OTHER" ? line.proposedCourseName.trim() : undefined,
            amountStudent: Number(line.amountStudent) || 1,
            amountObserver:
              line.amountObserver !== undefined && line.amountObserver !== null
                ? Number(line.amountObserver)
                : null,
            serviceType: mode === "REGISTRATION" ? "STANDARD" : line.serviceType || "STANDARD",
            roomRental: mode === "REGISTRATION" ? false : line.roomRental,
            roomPc: mode === "REGISTRATION" || !line.roomRental ? null : line.roomPc,
            roomServices: [],
            locationType,
            locationName: locationType === "CLIENT" ? line.locationName || "" : "",
            locationAddress:
              locationType === "CLIENT" ? line.locationAddress || "Client Location" : "",
            ...(() => {
              const checklistLines =
                mode === "REQUEST"
                  ? ([
                      hasSouvenir ? "Has Souvenir: Yes" : null,
                      hasHardcopyCertificate ? "Has Hardcopy Certificate: Yes" : null,
                      hasHardcopyManualBook ? "Has Hardcopy Manual Book: Yes" : null,
                      hasTrainingReport ? "Has Training Report: Yes" : null,
                      line.trainingHours ? `Training Hours: ${line.trainingHours}` : null,
                      line.amountObserver !== undefined &&
                      line.amountObserver !== null &&
                      Number(line.amountObserver) > 0
                        ? `Amount Observer: ${line.amountObserver}`
                        : null,
                      hasPreAssessment ? "Pre-Training Assessment: Yes" : null,
                      hasPrePostTest ? "Pre & Post Test: Yes" : null,
                    ].filter(Boolean) as string[])
                  : ([
                      line.trainingHours ? `Training Hours: ${line.trainingHours}` : null,
                      ...(mode === "REGISTRATION" && line.studentEmails?.length
                        ? [
                            "Student Names:",
                            ...Array.from(
                              { length: line.amountStudent || 1 },
                              (_, idx) => `Student Name ${idx + 1}: ${line.studentNames?.[idx]?.trim() || "-"}`
                            ),
                            "Student Emails:",
                            ...Array.from(
                              { length: line.amountStudent || 1 },
                              (_, idx) => `Student ${idx + 1}: ${line.studentEmails?.[idx]?.trim() || "-"}`
                            ),
                          ]
                        : []),
                    ].filter(Boolean) as string[]);
              const allNotes = [
                ...checklistLines,
                ...(mode === "REQUEST" ? notes.filter((note) => note.trim()) : []),
              ];
              return allNotes.length ? { specialInstruction: allNotes.join("\n") } : {};
            })(),
          };
        }),
      };
      const value = editingId
        ? await api<Details>(`/api/v1/internal/request-forms/${editingId}`, {
            method: "PUT",
            body: JSON.stringify(body),
          })
        : await api<Details>("/api/v1/internal/request-forms", {
            method: "POST",
            body: JSON.stringify(body),
          });
      setEditingId(value.item.id);
      await uploadFiles(value.item.id);
      if (submit)
        await api(`/api/v1/internal/request-forms/${value.item.id}/submit`, {
          method: "POST",
          body: "{}",
        });
      const successMessage = submit
        ? `${formName} submitted to Admin successfully.`
        : wasEditing
          ? `${formName} draft updated successfully.`
          : `${formName} draft saved successfully.`;
      const attachmentMessage = uploadedCount > 0
        ? ` ${uploadedCount} attachment${uploadedCount === 1 ? "" : "s"} uploaded.`
        : "";
      showToast(`${successMessage}${attachmentMessage}`);
      setEditor(false);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : `Could not save ${formName}`);
    } finally {
      setBusy(false);
    }
  }

  async function deleteDraft() {
    if (!deletingDraft) return;
    setBusy(true);
    try {
      await api(`/api/v1/internal/request-forms/${deletingDraft.item.id}`, { method: "DELETE" });
      showToast(`${formName} draft deleted successfully.`);
      setDeletingDraft(null);
      setSelected(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete draft");
      setDeletingDraft(null);
    } finally {
      setBusy(false);
    }
  }

  async function withdrawSelected() {
    if (!selected || selected.item.status !== "WAITING") return;
    setBusy(true);
    setError("");
    try {
      await api(`/api/v1/internal/request-forms/${selected.item.id}/withdraw`, {
        method: "POST",
        body: "{}",
      });
      showToast(`${formName} withdrawn to Draft successfully.`);
      setWithdrawConfirmationOpen(false);
      setSelected(null);
      await load();
    } catch (e) {
      setWithdrawConfirmationOpen(false);
      setSelected(null);
      setError(e instanceof Error ? e.message : "Could not withdraw Request Form");
    } finally {
      setBusy(false);
    }
  }

  async function showDetails(id: string) {
    try {
      setSelected(await api<Details>(`/api/v1/internal/request-forms/${id}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load details");
    }
  }

  function handleCloseDetails() {
    setSelected(null);
  }

  function addFiles(selectedFiles: File[]) {
    const allowed = /\.(pdf|doc|docx)$/i;
    const invalid = selectedFiles.find((file) =>
      file.size > 10 * 1024 * 1024 || (mode === "REGISTRATION" && !allowed.test(file.name))
    );
    if (invalid) {
      setError(mode === "REGISTRATION"
        ? `${invalid.name}: only Word/PDF files up to 10 MB each are allowed.`
        : `${invalid.name}: files must be no larger than 10 MB each.`);
      return;
    }
    setError("");
    setFiles((current) => [
      ...current,
      ...selectedFiles.filter(
        (file) =>
          !current.some((existing) => existing.name === file.name && existing.size === file.size)
      ),
    ]);
  }

  // Filter quotations matching current mode
  const filteredQuotes = quotes.filter((q) =>
    mode === "REGISTRATION"
      ? q.class_type === "PUBLIC" || q.class_type === "ONLINE_PUBLIC"
      : q.class_type === "PRIVATE" ||
        q.class_type === "INHOUSE" ||
        q.class_type === "ONLINE_PRIVATE"
  );

  const attachmentUpload = (
    <div className="flex flex-col gap-1 text-sm">
      <DropBox
        label={mode === "REGISTRATION" ? "Registration Attachment *" : "RF Attachment"}
        description={
          mode === "REQUEST"
            ? "Any file format, maximum 10 MB each."
            : "Word or PDF, maximum 10 MB each."
        }
        multiple
        accept={mode === "REQUEST" ? undefined : ".pdf,.doc,.docx"}
        onFilesChange={addFiles}
        showFilePreview={false}
        dropMessage={
          <span className="text-sm text-gray-600 font-sans">
            Drag / Drop files here or{" "}
            <span className="text-rose-600 font-medium">Choose files from Computer</span>
          </span>
        }
      />
      {existingAttachments.map((file, index) => (
        <span key={file.id} className="flex items-center justify-between gap-2 text-xs text-rose-600">
          <span className="truncate">{file.file_name}</span>
          <IconButton
            size="sm"
            variant="danger"
            icon="trash"
            label={`Remove ${file.file_name}`}
            onClick={async (event) => {
              event.preventDefault();
              if (editingId) {
                try {
                  await api(`/api/v1/internal/request-forms/${editingId}/attachments/${file.id}`, {
                    method: "DELETE",
                  });
                  setExistingAttachments((current) => current.filter((_, fileIndex) => fileIndex !== index));
                } catch (e) {
                  setError(e instanceof Error ? e.message : "Could not delete attachment");
                }
              }
            }}
          />
        </span>
      ))}
      {files.map((file, index) => (
        <span key={`${file.name}-${file.size}-${index}`} className="flex items-center justify-between gap-2 text-xs text-rose-600">
          <span className="truncate">{file.name}</span>
          <IconButton
            size="sm"
            variant="danger"
            icon="trash"
            label={`Remove ${file.name}`}
            onClick={(event) => {
              event.preventDefault();
              setFiles((current) => current.filter((_, fileIndex) => fileIndex !== index));
            }}
          />
        </span>
      ))}
    </div>
  );

  if (mailboxGate !== "ready") {
    return (
      <div className="min-h-screen bg-neutral-50 p-6 flex items-center justify-center">
        <section className="w-full max-w-lg rounded-3xl border border-rose-50 bg-white p-6 text-center">
          <h1 className="text-2xl font-medium text-gray-700">Connect your Outlook account</h1>
          <p className="mt-2 text-sm text-zinc-600">
            {mailboxGateError || (mailboxGate === "connecting"
              ? "Redirecting you to Microsoft sign-in…"
              : "Checking your mailbox connection…")}
          </p>
          {mailboxGate === "error" && (
            <Button
              className="mt-5"
              onClick={() => {
                mailboxGateStarted.current = false;
                setMailboxGateError("");
                setMailboxGate("checking");
                void beginSalesMailboxConnection(api, "/sales/request-form").catch((cause) => {
                  setMailboxGateError(cause instanceof Error ? cause.message : "Could not start Microsoft mailbox connection");
                  setMailboxGate("error");
                });
              }}
            >
              Connect Microsoft 365
            </Button>
          )}
        </section>
      </div>
    );
  }

  return (
    <AppShell title={`Main | ${formName}`}>
      <div className="flex flex-col gap-6">
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-rose-50 bg-white p-5">
          <div className="max-w-3xl">
            <h1 className="text-3xl font-medium text-gray-600">{formName}</h1>
            <p className="mt-1 text-sm text-zinc-950/60">
              {mode === "REGISTRATION"
                ? "Manage registration forms for public courses."
                : "Manage request forms for private and in-house courses."}{" "}
              Send completed forms to the admin.
            </p>
          </div>
          <AddButton onClick={openNew}>Add {formName}</AddButton>
        </section>
        <section className="flex flex-col gap-6 rounded-3xl border border-rose-50 bg-white p-5">
          <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
            <Input
              label="Search Quotation Code"
              leftIcon="search"
              placeholder="Example: QTN-0926-001"
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              containerClassName="w-full xl:max-w-60"
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Dropdown
                label="Class Format"
                value={deliveryType}
                onChange={(val) => {
                  setPage(1);
                  setDeliveryType(val);
                }}
                options={[
                  { label: "All Type", value: "ALL" },
                  ...deliveryOptions.map(([val, label]) => ({ label, value: val })),
                ]}
                containerClassName="min-w-40"
              />
              <Dropdown
                label="Account"
                searchable
                value={accountFilter}
                onChange={(val) => {
                  setPage(1);
                  setAccountFilter(val);
                }}
                options={[
                  { label: "All Account", value: "ALL" },
                  ...accounts.map((account) => ({ label: account.name, value: account.id })),
                ]}
                containerClassName="min-w-40"
              />
              <Dropdown
                label="Status"
                value={status}
                onChange={(val) => {
                  setPage(1);
                  setStatus(val);
                }}
                options={[
                  { label: "All Status", value: "ALL" },
                  { label: "Draft", value: "DRAFT" },
                  { label: "Waiting", value: "WAITING" },
                  { label: "Revision", value: "REVISION" },
                  { label: "Approved", value: "APPROVED" },
                  { label: "Cancelled", value: "CANCELLED" },
                ]}
                containerClassName="min-w-40"
              />
            </div>
          </div>
          {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-600">{error}</p>}
          {!loading && items.length === 0 ? (
            <EmptyState
              description={`No ${formName}s Found`}
              onAdd={openNew}
              addLabel={`Add ${formName}`}
            />
          ) : (
            <>
              <div className="overflow-x-auto rounded-xl border border-[#E9E9E9]">
                <table className="table-fixed w-full min-w-[960px] text-left text-sm">
                  <thead className="bg-neutral-100 text-sm font-normal text-zinc-950/60 border-b border-[#E9E9E9]">
                    <tr>
                      <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">NO.</th>
                      <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Account</th>
                      <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">
                        Requested Course
                      </th>
                      <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Type</th>
                      <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Students</th>
                      <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">
                        Requested Date
                      </th>
                      <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Status</th>
                      <th className="w-44 whitespace-nowrap px-6 py-3 font-normal text-zinc-950/60 uppercase">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item) => (
                      <tr
                        key={item.id}
                        className="border-t border-[#E9E9E9] text-zinc-700 transition-colors hover:bg-neutral-50/50"
                      >
                        <td className="whitespace-nowrap px-3 py-3 font-medium text-gray-800">
                          {item.quotation_code ?? "-"}
                        </td>
                        <td className="px-3 py-3 font-medium">
                          {item.account_name}
                          <div className="text-xs font-normal text-zinc-950/50">
                            {item.pic_name}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          {item.requested_course ?? `${item.course_count} course(s)`}
                        </td>
                        <td className="px-3 py-3">
                          {item.delivery_type ? deliveryTypeLabel(item.delivery_type) : "-"}
                        </td>
                        <td className="px-3 py-3">{item.students ?? "-"}</td>
                        <td className="px-3 py-3">
                          {formatSessionDates(item.requested_dates?.split(",") ?? [])}
                        </td>
                        <td className="px-3 py-3">
                          <Badge variant={item.invoice_issued ? "warning" : statusVariant(item.status)} showDot>
                            {item.invoice_issued ? "Issued" : statusLabel(item.status)}
                          </Badge>
                        </td>
                        <td className="w-44 whitespace-nowrap px-6 py-2">
                          <div className="flex items-center gap-1">
                            <IconButton
                              label={`View ${formName}`}
                              icon="eye"
                              size="sm"
                              onClick={() => void showDetails(item.id)}
                            />
                            {(item.status === "DRAFT" || item.status === "REVISION") && (
                              <IconButton
                                label="Edit form"
                                icon="pencil-line"
                                size="sm"
                                onClick={() => void openEdit(item.id)}
                              />
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {loading && (
                      <tr>
                        <td colSpan={8} className="px-3 py-10 text-center text-zinc-500">
                          Loading {formName}s…
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="mt-4 w-full">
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
        </section>
      </div>

      {/* Create / Edit Modal */}
      {editor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 font-sans">
          <div className="max-h-[92vh] w-full max-w-[920px] overflow-y-auto rounded-3xl border border-rose-50 bg-white p-5 font-sans">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-2xl font-medium text-gray-600">
                {editingId ? `Edit ${formName}` : `Create ${formName}`}
              </h2>
              <IconButton label="Close" size="sm" icon="cross" onClick={() => setEditor(false)} />
            </div>
            {error && <p className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-600">{error}</p>}
            <div className="grid gap-6 lg:h-[560px] lg:grid-cols-2">
              {/* Left Column: Quotation / Manual Details */}
              <div className="flex flex-col space-y-5 overflow-y-auto rounded-2xl border border-rose-100/70 bg-neutral-50/40 p-4">
                <div className="flex items-center gap-2 border-b border-rose-100/80 pb-2.5">
                  <div className="size-8 rounded-full bg-radial-[at_50%_0%] from-red-400 to-rose-600 flex items-center justify-center text-white shrink-0 shadow-xs">
                    <LordIcon src="receipt" size={16} colors="primary:#ffffff,secondary:#ffffff" />
                  </div>
                  <h3 className="text-sm font-medium text-gray-800 font-sans">Quotation Details</h3>
                </div>
                <div className="flex gap-2 rounded-full border border-rose-600 bg-neutral-50 p-1">
                  <Button
                    type="button"
                    size="sm"
                    variant={sourceTab === "MANUAL" ? "primary" : "ghost"}
                    disabled={Boolean(editingId)}
                    className="flex-1"
                    onClick={() => {
                      setSourceTab("MANUAL");
                      setQuotationId("");
                      setQuotePreview(null);
                      setAccountId("");
                      setPicId("");
                      setSameAsPicField(true);
                      setCustomPicName("");
                      setCustomPicNumber("");
                      setLines([
                        {
                          ...emptyCourse(),
                          deliveryType: mode === "REGISTRATION" ? "PUBLIC" : "PRIVATE",
                          locationType: "INTERNAL",
                        },
                      ]);
                    }}
                  >
                    Without Quotation
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={sourceTab === "QUOTATION" ? "primary" : "ghost"}
                    disabled={Boolean(editingId)}
                    className="flex-1"
                    onClick={() => {
                      setSourceTab("QUOTATION");
                      setQuotationId("");
                      setQuotePreview(null);
                      setAccountId("");
                      setPicId("");
                      setSameAsPicField(true);
                      setCustomPicName("");
                      setCustomPicNumber("");
                      setLines([
                        {
                          ...emptyCourse(),
                          deliveryType: mode === "REGISTRATION" ? "PUBLIC" : "PRIVATE",
                          locationType: "INTERNAL",
                        },
                      ]);
                    }}
                  >
                    With Quotation
                  </Button>
                </div>

                {sourceTab === "QUOTATION" && (
                  <Dropdown
                    label="Pick approved Quotation"
                    disabled={Boolean(editingId && quotationId)}
                    searchable
                    placeholder="Pick a Quotation Number"
                    value={quotationId}
                    onChange={async (q) => {
                      setQuotationId(q);
                      if (q) {
                        try {
                          const preview = await api<QuotePreview>(
                            `/api/v1/internal/request-forms/quotations/${q}/preview?formType=${mode}`
                          );
                          setQuotePreview(preview);
                          setAccountId(preview.quote.account_id);
                          setPicId(preview.quote.pic_profile_id);
                          setLines(
                            preview.lines.slice(0, 1).map((line) => ({
                              ...emptyCourse(),
                              courseId: line.course_id,
                              amountStudent: Number(line.amount_student) || 1,
                              deliveryType: preview.quote
                                .class_type as DetailCourse["deliveryType"],
                              locationType: preview.quote.class_type.startsWith("ONLINE")
                                ? "ONLINE"
                                : preview.quote.class_type === "INHOUSE"
                                  ? "CLIENT"
                                  : "INTERNAL",
                            }))
                          );
                        } catch (err) {
                          setError(
                            err instanceof Error ? err.message : "Could not load quotation preview"
                          );
                        }
                      } else {
                        setQuotePreview(null);
                        setAccountId("");
                        setPicId("");
                        setSameAsPicField(true);
                        setCustomPicName("");
                        setCustomPicNumber("");
                        setLines([emptyCourse()]);
                      }
                    }}
                    options={filteredQuotes.map((q) => ({
                      label: `${q.quotation_code} — ${q.account_name} / ${q.pic_name ?? "No PIC"}`,
                      value: q.id,
                    }))}
                  />
                )}

                {sourceTab === "QUOTATION" &&
                  (quotationId ? (
                    <section className="space-y-3">
                      <h4 className="text-base font-medium text-gray-600">Quotation Preview</h4>
                      <QuotationPreviewCard
                        quotationCode={
                          quotePreview?.quote.quotation_code ??
                          quotes.find((q) => q.id === quotationId)?.quotation_code ??
                          "-"
                        }
                        accountName={
                          quotePreview?.quote.account_name ??
                          quotes.find((q) => q.id === quotationId)?.account_name ??
                          "-"
                        }
                        accountAddress={
                          quotePreview?.quote.account_address ??
                          accounts.find((a) => a.id === accountId)?.address ??
                          "-"
                        }
                        accountFaxNumber={
                          quotePreview?.quote.account_fax_number ??
                          accounts.find((a) => a.id === accountId)?.fax_number ??
                          "-"
                        }
                        picName={
                          quotePreview?.quote.pic_name ??
                          quotes.find((q) => q.id === quotationId)?.pic_name ??
                          "-"
                        }
                        picEmail={quotePreview?.quote.pic_email ?? "-"}
                        picPhoneNumber={
                          quotePreview?.quote.pic_phone_number ??
                          pics.find((p) => p.id === picId)?.phone_number ??
                          "-"
                        }
                        courseName={
                          quotePreview?.lines.find((l) => l.course_id === lines[0]?.courseId)
                            ?.course_name ??
                          quotePreview?.lines.map((l) => l.course_name).join(", ") ??
                          "-"
                        }
                        courseType={deliveryTypeLabel(quotePreview?.quote.class_type ?? "")}
                        amountStudent={
                          lines[0]?.amountStudent ??
                          quotePreview?.lines.reduce(
                            (sum, l) => sum + Number(l.amount_student),
                            0
                          ) ??
                          "-"
                        }
                        requestedDate={
                          lines[0]?.sessions.length
                            ? formatSessionDates(lines[0].sessions.map((s) => s.date))
                            : "-"
                        }
                      />

                      {quotePreview && quotePreview.lines.length > 1 && (
                        <fieldset className="space-y-2 rounded-xl border border-rose-50 p-3">
                          <legend className="px-1 text-sm font-medium text-gray-600">
                            Choose one Course for this {formName}{" "}
                            <span className="text-[#de1641] font-semibold">*</span>
                          </legend>
                          <div className="flex flex-col gap-2">
                            {quotePreview.lines.map((line) => (
                              <RadioButton
                                key={line.course_id}
                                name="quotation-course"
                                checked={lines.some(
                                  (selectedLine) => selectedLine.courseId === line.course_id
                                )}
                                onChange={() => toggleQuotationCourse(line.course_id)}
                                label={
                                  <span>
                                    <span className="font-medium text-gray-700">
                                      {line.course_name}
                                    </span>
                                    <span className="block text-xs text-zinc-950/60">
                                      {line.amount_student} students
                                    </span>
                                  </span>
                                }
                              />
                            ))}
                          </div>
                        </fieldset>
                      )}
                    </section>
                  ) : (
                    <div className="flex flex-1 flex-col">
                      <EmptyState
                        size="sm"
                        icon="file-calculator"
                        iconSize={64}
                        iconColors="primary:#3a3347,secondary:#ebe6ef,tertiary:#de1641,quaternary:#2ca58d"
                        description={`Pick a quotation for this ${formName.toLowerCase()}.`}
                        className="flex-1 !h-auto min-h-[260px] border-dashed bg-neutral-50/50"
                      />
                    </div>
                  ))}

                {sourceTab === "MANUAL" && (
                  <>
                    <Dropdown
                      label="Account"
                      required
                      searchable
                      placeholder="Pick an Account"
                      value={accountId}
                      onChange={(val) => {
                        setAccountId(val);
                        setPicId("");
                        setSameAsPicField(true);
                        setCustomPicName("");
                        setCustomPicNumber("");
                      }}
                      options={accounts.map((a) => ({ label: a.name, value: a.id }))}
                    />
                    {(() => {
                      const selectedAccount = accounts.find((a) => a.id === accountId);
                      if (!selectedAccount) return null;
                      return (
                        <div className="grid grid-cols-1 gap-2 rounded-xl border border-rose-100 bg-[#FFFAFB] p-3 text-xs sm:grid-cols-2 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]">
                          <div className="flex items-start gap-2">
                            <LordIcon
                              src="building"
                              size={16}
                              colors="primary:#de1641,secondary:#de1641"
                              className="mt-0.5 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <span className="block text-zinc-950/60 font-sans">
                                Company Address
                              </span>
                              <span className="font-medium text-gray-700 font-sans break-words">
                                {selectedAccount.address || "-"}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-start gap-2">
                            <LordIcon
                              src="telephone"
                              size={16}
                              colors="primary:#de1641,secondary:#de1641"
                              className="mt-0.5 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <span className="block text-zinc-950/60 font-sans">Fax Number</span>
                              <span className="font-medium text-gray-700 font-sans">
                                {selectedAccount.fax_number || "-"}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                    <Dropdown
                      label="PIC"
                      required={mode === "REQUEST"}
                      searchable
                      placeholder={accountId ? "Pick a PIC" : "Select an Account first"}
                      disabled={!accountId}
                      value={picId}
                      onChange={(val) => setPicId(val)}
                      options={pics.map((p) => ({
                        label: `${p.name} — ${p.email}`,
                        value: p.id,
                      }))}
                    />
                    {(() => {
                      const selectedPic = pics.find((p) => p.id === picId);
                      if (!selectedPic) return null;
                      return (
                        <div className="flex items-start gap-2 rounded-xl border border-rose-100 bg-[#FFFAFB] p-3 text-xs outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]">
                          <LordIcon
                            src="smartphone"
                            size={16}
                            colors="primary:#de1641,secondary:#de1641"
                            className="mt-0.5 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <span className="block text-zinc-950/60 font-sans">
                              PIC Number (Telp No.)
                            </span>
                            <span className="font-medium text-gray-700 font-sans">
                              {selectedPic.phone_number || "-"}
                            </span>
                          </div>
                        </div>
                      );
                    })()}

                    <div className="flex flex-col gap-3">
                      <div className="flex items-center pt-1">
                        <Checkbox
                          checked={sameAsPicField}
                          onChange={setSameAsPicField}
                          label="Same as PIC field"
                        />
                      </div>
                      {!sameAsPicField && (
                        <div className="flex flex-col gap-3">
                          <Input
                            label="Field PIC Name"
                            required={mode === "REQUEST"}
                            placeholder="Enter Field PIC Name"
                            value={customPicName}
                            onChange={(e) => setCustomPicName(e.target.value)}
                          />
                          <Input
                            label="Field PIC Number"
                            required={mode === "REQUEST"}
                            placeholder="Enter Field PIC Number"
                            value={customPicNumber}
                            onChange={(e) => setCustomPicNumber(e.target.value)}
                          />
                        </div>
                      )}
                    </div>

                    <section className="space-y-4">
                      <h4 className="text-base font-medium text-gray-600">Course Detail</h4>
                      {lines.map((line, index) => (
                        <div
                          className="space-y-3 rounded-xl border border-rose-50 bg-neutral-50 p-3"
                          key={index}
                        >
                          <Dropdown
                            label="Course Title"
                            required
                            searchable
                            placeholder="Pick a Course"
                            value={line.courseId}
                            onChange={(val) =>
                              updateLine(index, {
                                courseId: val,
                                proposedCourseName: val === "OTHER" ? line.proposedCourseName : "",
                              })
                            }
                            options={[
                              ...courses.map((c) => ({ label: c.name, value: c.id })),
                              ...(mode === "REQUEST" ? [{ label: "Other", value: "OTHER" }] : []),
                            ]}
                          />
                          {mode === "REQUEST" && line.courseId === "OTHER" && (
                            <Input
                              label="New Course Name *"
                              required
                              maxLength={150}
                              placeholder="Enter Course Name"
                              value={line.proposedCourseName}
                              onChange={(event) =>
                                updateLine(index, { proposedCourseName: event.target.value })
                              }
                            />
                          )}

                          <NumberInput
                            label="Amount Student"
                            required
                            min={1}
                            value={line.amountStudent}
                            onChange={(e) => {
                              const rawVal = e.target.value;
                              const nextAmount =
                                rawVal === "" ? 1 : Math.max(1, parseInt(rawVal, 10) || 1);
                              const existing = line.studentEmails ?? [];
                              const existingNames = line.studentNames ?? [];
                              const updatedEmails = Array.from(
                                { length: nextAmount },
                                (_, i) => existing[i] ?? ""
                              );
                              const updatedNames = Array.from(
                                { length: nextAmount },
                                (_, i) => existingNames[i] ?? ""
                              );
                              updateLine(index, {
                                amountStudent: nextAmount,
                                studentNames: updatedNames,
                                studentEmails: updatedEmails,
                              });
                            }}
                          />

                          {mode === "REGISTRATION" && (
                            <div className="space-y-2.5 rounded-xl border border-rose-100 bg-white p-3 shadow-2xs">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-1.5">
                                  <LordIcon
                                    src="mail"
                                    size={16}
                                    colors="primary:#de1641,secondary:#de1641"
                                  />
                                  <span className="text-sm font-medium text-gray-700 font-sans">
                                    Student Email
                                  </span>
                                </div>
                                <span className="text-xs text-zinc-500 font-sans">
                                  {line.amountStudent || 1}{" "}
                                  {(line.amountStudent || 1) === 1 ? "student" : "students"}
                                </span>
                              </div>
                              <div className="space-y-2">
                                {Array.from({
                                  length: Math.max(1, line.amountStudent || 1),
                                }).map((_, emailIdx) => (
                                    <div key={emailIdx} className="space-y-2">
                                      <Input
                                        required
                                        label={(line.amountStudent || 1) > 1 ? `Student Name ${emailIdx + 1} *` : "Student Name *"}
                                        placeholder={`Enter student ${emailIdx + 1} name`}
                                        value={line.studentNames?.[emailIdx] ?? ""}
                                        onChange={(event) => {
                                          const currentNames = Array.from(
                                            { length: Math.max(1, line.amountStudent || 1) },
                                            (_, i) => line.studentNames?.[i] ?? ""
                                          );
                                          currentNames[emailIdx] = event.target.value;
                                          updateLine(index, { studentNames: currentNames });
                                        }}
                                      />
                                      <Input
                                        type="email"
                                        required
                                        label={(line.amountStudent || 1) > 1 ? `Student Email ${emailIdx + 1} *` : "Student Email *"}
                                        placeholder={`student${emailIdx + 1}@example.com`}
                                        value={line.studentEmails?.[emailIdx] ?? ""}
                                        onChange={(event) => {
                                          const currentEmails = Array.from(
                                            { length: Math.max(1, line.amountStudent || 1) },
                                            (_, i) => line.studentEmails?.[i] ?? ""
                                          );
                                          currentEmails[emailIdx] = event.target.value;
                                          updateLine(index, { studentEmails: currentEmails });
                                        }}
                                      />
                                    </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {mode === "REQUEST" && (
                            <NumberInput
                              label="Amount Observer (optional)"
                              min={0}
                              value={line.amountObserver ?? ""}
                              onChange={(e) =>
                                updateLine(index, {
                                  amountObserver:
                                    e.target.value === ""
                                      ? null
                                      : Math.max(0, parseInt(e.target.value, 10) || 0),
                                })
                              }
                            />
                          )}

                          {/* For Registration Form: Public vs Online Public */}
                          {mode === "REGISTRATION" && (
                            <div className="flex flex-col gap-1.5">
                              <span className="text-sm font-medium text-gray-600 font-sans">
                                Class Type{" "}
                                <span className="text-[#de1641] font-semibold ml-0.5">*</span>
                              </span>
                              <div className="flex flex-wrap gap-4">
                                <Checkbox
                                  checked={line.deliveryType === "PUBLIC" && line.classFormat !== "HYBRID"}
                                  onChange={(checked) => {
                                    if (checked) {
                                      updateLine(index, {
                                        deliveryType: "PUBLIC",
                                        classFormat: "OFFLINE",
                                        locationType: "INTERNAL",
                                      });
                                    }
                                  }}
                                  label="Public"
                                />
                                <Checkbox
                                  checked={line.deliveryType === "ONLINE_PUBLIC"}
                                  onChange={(checked) => {
                                    if (checked) {
                                      updateLine(index, {
                                        deliveryType: "ONLINE_PUBLIC",
                                        classFormat: "ONLINE",
                                        locationType: "ONLINE",
                                      });
                                    }
                                  }}
                                  label="Online Public"
                                />
                                <Checkbox
                                  checked={line.classFormat === "HYBRID"}
                                  onChange={(checked) => {
                                    if (checked) updateLine(index, { deliveryType: "PUBLIC", classFormat: "HYBRID", locationType: "INTERNAL" });
                                  }}
                                  label="Hybrid"
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </section>
                  </>
                )}
              </div>

              {/* Right Column: Form Inputs */}
              <div className="flex flex-col space-y-5 overflow-y-auto rounded-2xl border border-rose-100/70 bg-neutral-50/40 p-4">
                <div className="flex items-center gap-2 border-b border-rose-100/80 pb-2.5">
                  <div className="size-8 rounded-full bg-radial-[at_50%_0%] from-red-400 to-rose-600 flex items-center justify-center text-white shrink-0 shadow-xs">
                    <LordIcon
                      src="file-text"
                      size={16}
                      colors="primary:#ffffff,secondary:#ffffff"
                    />
                  </div>
                  <h3 className="text-sm font-medium text-gray-800 font-sans">{formName}</h3>
                </div>
                {/* Registration attachment stays here; Request Form attachment is placed after Room Rental below. */}
                {mode === "REGISTRATION" && (
                <div className="flex flex-col gap-1 text-sm">
                  <DropBox
                    label="Registration Attachment *"
                    description="Word or PDF, maximum 10 MB each."
                    multiple
                    accept=".pdf,.doc,.docx"
                    onFilesChange={addFiles}
                    showFilePreview={false}
                    dropMessage={
                      <span className="text-sm text-gray-600 font-sans">
                        Drag / Drop files here or{" "}
                        <span className="text-rose-600 font-medium">
                          Choose files from Computer
                        </span>
                      </span>
                    }
                  />
                  {existingAttachments.map((file, index) => (
                    <span
                      key={file.id}
                      className="flex items-center justify-between gap-2 text-xs text-rose-600"
                    >
                      <span className="truncate">{file.file_name}</span>
                      <IconButton
                        size="sm"
                        variant="danger"
                        icon="trash"
                        label={`Remove ${file.file_name}`}
                        onClick={async (event) => {
                          event.preventDefault();
                          if (editingId) {
                            try {
                              await api(
                                `/api/v1/internal/request-forms/${editingId}/attachments/${file.id}`,
                                { method: "DELETE" }
                              );
                              setExistingAttachments((current) =>
                                current.filter((_, fileIndex) => fileIndex !== index)
                              );
                            } catch (e) {
                              setError(
                                e instanceof Error ? e.message : "Could not delete attachment"
                              );
                            }
                          }
                        }}
                      />
                    </span>
                  ))}
                  {files.map((file, index) => (
                    <span
                      key={`${file.name}-${file.size}-${index}`}
                      className="flex items-center justify-between gap-2 text-xs text-rose-600"
                    >
                      <span className="truncate">{file.name}</span>
                      <IconButton
                        size="sm"
                        variant="danger"
                        icon="trash"
                        label={`Remove ${file.name}`}
                        onClick={(event) => {
                          event.preventDefault();
                          setFiles((current) =>
                            current.filter((_, fileIndex) => fileIndex !== index)
                          );
                        }}
                      />
                    </span>
                  ))}
                </div>

                )}
                {/* Isian yang berlaku untuk setiap course */}
                {lines.map((line, index) => (
                  <article
                    key={index}
                    className="space-y-4 rounded-2xl border border-rose-100 bg-white p-4 shadow-2xs"
                  >
                    {mode === "REQUEST" && line.locationType === "ONLINE" && (
                      <p className="text-sm text-zinc-950/60 font-sans">
                        Online training does not require a physical location.
                      </p>
                    )}

                    <DatePicker
                      label="Requested Date"
                      required
                      disablePast
                      placeholder="Pick a Date / Time"
                      mode="multiple"
                      value={line.sessions.map((session) => session.date)}
                      onChange={(dates) =>
                        updateLine(index, {
                          sessions: (Array.isArray(dates) ? dates : dates ? [dates] : []).map(
                            (date) => ({ date })
                          ),
                        })
                      }
                    />

                    <TimePicker
                      label="Training Hours"
                      required
                      value={line.trainingHours || "08:30 - 17:00 WIB"}
                      onChange={(timeVal) => updateLine(index, { trainingHours: timeVal })}
                    />

                    <Dropdown
                      label="Language"
                      required
                      value={line.language}
                      onChange={(value) => updateLine(index, { language: value })}
                      options={[
                        { label: "Indonesia", value: "Indonesia" },
                        { label: "English", value: "English" },
                      ]}
                    />

                    {mode === "REQUEST" && (
                      <div className="space-y-3">
                        <div className="flex flex-col gap-1.5">
                          <span className="text-sm font-medium text-gray-600 font-sans">
                            Class Category{" "}
                            <span className="text-[#de1641] font-semibold ml-0.5">*</span>
                          </span>
                          <div className="flex flex-wrap gap-4">
                            {(["STANDARD", "CUSTOMIZED", "CEO"] as const).map((value) => (
                              <Checkbox
                                key={value}
                                checked={line.serviceType === value}
                                onChange={(checked) => {
                                  updateLine(index, { serviceType: checked ? value : "" });
                                }}
                                label={
                                  value === "CUSTOMIZED"
                                    ? "Customized"
                                    : value === "STANDARD"
                                      ? "Standard"
                                      : value
                                }
                              />
                            ))}
                          </div>
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <span className="text-sm font-medium text-gray-600 font-sans">
                            Class Format{" "}
                            <span className="text-[#de1641] font-semibold ml-0.5">*</span>
                          </span>
                          <div className="flex flex-wrap gap-4">
                            {([
                              ["ONLINE", "Online"],
                              ["OFFLINE", "Offline"],
                              ["INHOUSE", "In-house"],
                              ["HYBRID", "Hybrid"],
                            ] as Array<[DetailCourse["classFormat"], string]>).map(([value, label]) => (
                              <Checkbox
                                key={value}
                                checked={line.classFormat === value}
                                onChange={(checked) => {
                                  if (checked) {
                                    updateCourseDeliveryType(index, value);
                                  }
                                }}
                                label={label}
                              />
                            ))}
                          </div>
                          {line.classFormat === "INHOUSE" && (
                            <Input
                              label="Location Training"
                              required
                              maxLength={500}
                              value={[line.locationName, line.locationAddress]
                                .filter(Boolean)
                                .join(" · ")}
                              onChange={(event) =>
                                updateLine(index, {
                                  locationName: "",
                                  locationAddress: event.target.value,
                                })
                              }
                              placeholder="Training location name and address"
                            />
                          )}
                        </div>
                      </div>
                    )}
                  </article>
                ))}
                {/* Training Requirements Checklist (RF Only) */}
                {mode === "REQUEST" && (
                  <section className="space-y-3 rounded-2xl border border-rose-100 bg-neutral-50/70 p-4">
                    <div className="flex items-center gap-2 border-b border-rose-100/80 pb-2.5">
                      <div className="size-8 rounded-full bg-radial-[at_50%_0%] from-red-400 to-rose-600 flex items-center justify-center text-white shrink-0 shadow-xs">
                        <LordIcon
                          src="clipboard"
                          size={16}
                          colors="primary:#ffffff,secondary:#ffffff"
                        />
                      </div>
                      <h4 className="text-sm font-medium text-gray-800 font-sans">
                        Training Requirements Checklist
                      </h4>
                    </div>

                    <div className="flex flex-col divide-y divide-rose-50 text-sm">
                      {/* Has Souvenir? */}
                      <div className="py-2.5">
                        <Checkbox
                          checked={hasSouvenir}
                          onChange={setHasSouvenir}
                          label="Souvenir"
                        />
                      </div>

                      {/* Has Hardcopy Certificate? */}
                      <div className="py-2.5">
                        <Checkbox
                          checked={hasHardcopyCertificate}
                          onChange={setHasHardcopyCertificate}
                          label="Hardcopy Certificate"
                        />
                      </div>

                      {/* Has Hardcopy Manual Book? */}
                      <div className="py-2.5">
                        <Checkbox
                          checked={hasHardcopyManualBook}
                          onChange={setHasHardcopyManualBook}
                          label="Hardcopy Manual Book"
                        />
                      </div>

                      {/* Has Training Report? */}
                      <div className="py-2.5">
                        <Checkbox
                          checked={hasTrainingReport}
                          onChange={setHasTrainingReport}
                          label="Training Report"
                        />
                      </div>

                      {/* Pre-Training Assessment? */}
                      <div className="py-2.5">
                        <Checkbox
                          checked={hasPreAssessment}
                          onChange={setHasPreAssessment}
                          label="Pre-Training Assessment"
                        />
                      </div>

                      {/* Pre & Post Test? */}
                      <div className="py-2.5">
                        <Checkbox
                          checked={hasPrePostTest}
                          onChange={setHasPrePostTest}
                          label="Pre & Post Test"
                        />
                      </div>

                      {/* Room Rental follows the pre/post test options. */}
                      <div className="flex flex-col gap-2 py-2.5">
                        <Checkbox checked={Boolean(lines[0]?.roomRental)} onChange={(checked) => setLines((current) => current.map((l, i) => i === 0 ? { ...l, roomRental: checked, roomPc: checked ? l.roomPc || "WITH" : null, roomServices: [] } : l))} label="Room Rental" />
                        {Boolean(lines[0]?.roomRental) && <div className="ml-6 mt-1 flex flex-wrap items-center gap-4 rounded-xl border border-rose-100 bg-white p-3"><span className="text-xs font-medium text-rose-600 font-sans">Room Rental Options:</span><Checkbox checked={lines[0]?.roomPc === "WITH"} onChange={(checked) => { if (checked) setLines((current) => current.map((l, i) => i === 0 ? { ...l, roomPc: "WITH" } : l)); }} label="With PC" /><Checkbox checked={lines[0]?.roomPc === "WITHOUT"} onChange={(checked) => { if (checked) setLines((current) => current.map((l, i) => i === 0 ? { ...l, roomPc: "WITHOUT" } : l)); }} label="Without PC" /></div>}
                      </div>
                    </div>
                  </section>
                )}


                {mode === "REQUEST" && attachmentUpload}

                {/* Request Form only: optional notes. */}
                {mode === "REQUEST" && <>
                <div className="flex flex-col gap-3 rounded-2xl border border-rose-100 bg-white p-4 shadow-2xs">
                  <div className="flex justify-between items-center">
                    <span className="text-sm font-medium text-gray-700 font-sans">
                      Special Instructions / Notes (Optional)
                    </span>
                    <AddButton
                      size="sm"
                      className="!text-sm text-sm"
                      onClick={() => setNotes((current) => [...current, ""])}
                    >
                      Add Notes
                    </AddButton>
                  </div>
                  <div className="h-px bg-zinc-950/10" />
                  {notes.length === 0 ? (
                    <div className="w-full rounded-xl border border-dashed border-rose-200 bg-neutral-50/70 p-3 text-center text-xs text-zinc-500 font-sans">
                      No special instructions / notes added for this {formName.toLowerCase()}.
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3">
                      {notes.map((note, index) => (
                        <div className="flex items-end gap-2" key={index}>
                          <div className="flex-1">
                            <Input
                              label={`Notes #${index + 1}`}
                              value={note}
                              placeholder="Add a note"
                              onChange={(event) =>
                                setNotes((current) =>
                                  current.map((value, noteIndex) =>
                                    noteIndex === index ? event.target.value : value
                                  )
                                )
                              }
                            />
                          </div>
                          <IconButton
                            size="sm"
                            variant="danger"
                            icon="trash"
                            label={`Remove note ${index + 1}`}
                            onClick={() =>
                              setNotes((current) =>
                                current.filter((_, noteIndex) => noteIndex !== index)
                              )
                            }
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                </>}
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-3">
              <Button variant="ghost" onClick={() => setEditor(false)}>
                Cancel
              </Button>
              <Button variant="soft" disabled={busy} onClick={() => void save(false)}>
                {busy ? "Saving…" : "Save Draft"}
              </Button>
              <Button
                disabled={busy}
                onClick={() => void save(true)}
                leftIcon={editingId ? "pencil-line" : "plus"}
              >
                {busy ? "Submitting…" : "Submit to Admin"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Details Modal */}
      {selected && (
        <Modal
          open={Boolean(selected)}
          onClose={handleCloseDetails}
          className="max-h-[92vh] w-full max-w-[902px] overflow-hidden flex flex-col p-6"
        >
          <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto pr-1">
            <header className="flex shrink-0 items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <h2 className="text-2xl font-medium text-gray-600">{formName} Details</h2>
                <Badge variant={selected.item.invoice_issued ? "warning" : statusVariant(selected.item.status)} showDot>
                  {selected.item.invoice_issued ? "Issued" : statusLabel(selected.item.status)}
                </Badge>
              </div>
              <IconButton
                label="Close details"
                size="sm"
                icon="cross"
                onClick={handleCloseDetails}
              />
            </header>

            {selected.item.training_id && (
              <div className="rounded-xl border border-rose-50 bg-[#FFFAFB] px-3.5 py-2.5 text-sm text-gray-600 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]">
                Training ID:{" "}
                <span className="font-medium text-gray-900">{selected.item.training_id}</span>
              </div>
            )}

            {selected.item.review_note && (
              <p className="rounded-xl border border-red-500 bg-red-50 p-3 text-sm text-red-600">
                Revision note: {selected.item.review_note}
              </p>
            )}

            {/* 2 Columns: Quotation / Account Details on the LEFT, Form Details on the RIGHT */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
              {/* LEFT COLUMN: Quotation / Account Details */}
              <section className="space-y-4 rounded-3xl border border-gray-200 p-4">
                <div className="flex items-center gap-2">
                  <LordIcon src="building" size={19} colors="primary:#4b5563,secondary:#9ca3af" />
                  <h3 className="font-medium text-slate-900">
                    {selected.item.quotation_id ? "Quotation Details" : "Account Details"}
                  </h3>
                </div>

                <div className="flex flex-col gap-4 rounded-xl border border-rose-50 bg-neutral-50 p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]">
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-sm">
                      <LordIcon
                        src={selected.item.quotation_id ? "receipt" : "building"}
                        size={20}
                        colors="primary:#ffffff,secondary:#ffffff"
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-gray-700 text-base">
                        {selected.item.quotation_code || selected.item.account_name}
                      </p>
                      <p className="truncate text-sm font-medium text-zinc-950/60">
                        {selected.item.quotation_id
                          ? selected.item.account_name
                          : (selected.item.industry_name ?? "-")}
                      </p>
                    </div>
                    {selected.item.quotation_id && (
                      <Badge variant="success" showDot>
                        Approved
                      </Badge>
                    )}
                  </div>

                  <div className="border-t border-zinc-950/20" />

                  <div className="space-y-3 text-sm">
                    {selected.item.account_address && (
                      <div className="flex justify-between items-start gap-4">
                        <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                          <LordIcon
                            src="building"
                            size={17}
                            colors="primary:#de1641,secondary:#de1641"
                            className="shrink-0"
                          />
                          <span>Company Address</span>
                        </div>
                        <span className="flex-1 text-right font-medium text-gray-700 break-words">
                          {selected.item.account_address}
                        </span>
                      </div>
                    )}

                    {selected.item.account_fax_number && (
                      <div className="flex justify-between items-center gap-4">
                        <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                          <LordIcon
                            src="telephone"
                            size={17}
                            colors="primary:#de1641,secondary:#de1641"
                            className="shrink-0"
                          />
                          <span>Fax Number</span>
                        </div>
                        <span className="flex-1 text-right font-medium text-gray-700 truncate">
                          {selected.item.account_fax_number}
                        </span>
                      </div>
                    )}

                    <div className="flex justify-between items-center gap-4">
                      <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                        <LordIcon
                          src="avatar-circle"
                          size={17}
                          colors="primary:#de1641,secondary:#de1641"
                          className="shrink-0"
                        />
                        <span>PIC</span>
                      </div>
                      <span className="flex-1 text-right font-medium text-gray-700 truncate">
                        {selected.item.pic_name || "-"}
                      </span>
                    </div>

                    <div className="flex justify-between items-center gap-4">
                      <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                        <LordIcon
                          src="mail"
                          size={17}
                          colors="primary:#de1641,secondary:#de1641"
                          className="shrink-0"
                        />
                        <span>PIC Email</span>
                      </div>
                      <span className="flex-1 text-right font-medium text-gray-700 truncate">
                        {selected.item.pic_email ?? "-"}
                      </span>
                    </div>

                    {selected.item.pic_phone_number && (
                      <div className="flex justify-between items-center gap-4">
                        <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                          <LordIcon
                            src="smartphone"
                            size={17}
                            colors="primary:#de1641,secondary:#de1641"
                            className="shrink-0"
                          />
                          <span>PIC Number</span>
                        </div>
                        <span className="flex-1 text-right font-medium text-gray-700 truncate">
                          {selected.item.pic_phone_number}
                        </span>
                      </div>
                    )}

                    {(() => {
                      const customPicMatch = selected.courses
                        .flatMap((c) => String(c.special_instruction ?? "").split("\n"))
                        .find((l) => /^(?:Field )?PIC Name:\s*(.+)$/i.test(l.trim()));
                      const customPicNumMatch = selected.courses
                        .flatMap((c) => String(c.special_instruction ?? "").split("\n"))
                        .find((l) => /^(?:Field )?PIC Number:\s*(.+)$/i.test(l.trim()));
                      const fieldName =
                        selected.item.field_pic_name ??
                        (customPicMatch
                          ? customPicMatch.replace(/^(?:Field )?PIC Name:\s*/i, "").trim()
                          : selected.item.pic_name ?? null);
                      const fieldNum =
                        selected.item.field_pic_number ??
                        (customPicNumMatch
                          ? customPicNumMatch.replace(/^(?:Field )?PIC Number:\s*/i, "").trim()
                          : selected.item.pic_phone_number ?? null);
                      if (!fieldName && !fieldNum) return null;
                      return (
                        <>
                          {fieldName ? (
                            <div className="flex justify-between items-center gap-4">
                              <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                                <LordIcon
                                  src="avatar-circle"
                                  size={17}
                                  colors="primary:#de1641,secondary:#de1641"
                                  className="shrink-0"
                                />
                                <span>Field PIC</span>
                              </div>
                              <span className="flex-1 text-right font-medium text-gray-700 truncate">
                                {String(fieldName)}
                              </span>
                            </div>
                          ) : null}
                          {fieldNum ? (
                            <div className="flex justify-between items-center gap-4">
                              <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                                <LordIcon
                                  src="smartphone"
                                  size={17}
                                  colors="primary:#de1641,secondary:#de1641"
                                  className="shrink-0"
                                />
                                <span>Field PIC Number</span>
                              </div>
                              <span className="flex-1 text-right font-medium text-gray-700 truncate">
                                {String(fieldNum)}
                              </span>
                            </div>
                          ) : null}
                        </>
                      );
                    })()}

                    <div className="flex justify-between items-center gap-4">
                      <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                        <LordIcon
                          src="book"
                          size={17}
                          colors="primary:#de1641,secondary:#de1641"
                          className="shrink-0"
                        />
                        <span>Course</span>
                      </div>
                      <span className="flex-1 text-right font-medium text-gray-700 truncate">
                        {selected.courses.map((c) => String(c.course_name)).join(", ") || "-"}
                      </span>
                    </div>

                    <div className="flex justify-between items-center gap-4">
                      <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                        <LordIcon src="figures" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                        <span>Course Type</span>
                      </div>
                      <span className="flex-1 text-right font-medium text-gray-700 truncate">
                        {selected.item.quotation_class_type
                          ? deliveryTypeLabel(selected.item.quotation_class_type)
                          : selected.courses.map((c) => deliveryTypeLabel(String(c.delivery_type))).join(", ") || "-"}
                      </span>
                    </div>

                    <div className="flex justify-between items-center gap-4">
                      <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                        <LordIcon src="monitor" size={17} colors="primary:#de1641,secondary:#de1641" className="shrink-0" />
                        <span>Class Format</span>
                      </div>
                      <span className="flex-1 text-right font-medium text-gray-700 truncate">
                        {selected.courses.map((c) => deliveryTypeLabel(String(c.class_format ?? "OFFLINE"))).join(", ") || "-"}
                      </span>
                    </div>

                    <div className="flex justify-between items-center gap-4">
                      <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                        <LordIcon
                          src="users"
                          size={17}
                          colors="primary:#de1641,secondary:#de1641"
                          className="shrink-0"
                        />
                        <span>Amount Student</span>
                      </div>
                      <span className="flex-1 text-right font-medium text-gray-700">
                        {selected.courses.reduce(
                          (sum, c) => sum + Number(c.amount_student ?? 0),
                          0
                        ) || "-"}
                      </span>
                    </div>
                    {(() => {
                      const observerMatch = selected.courses
                        .flatMap((c) => String(c.special_instruction ?? "").split("\n"))
                        .find((l) => /^Amount Observer:\s*(\d+)$/i.test(l.trim()));
                      const observerCount =
                        (selected.courses[0] as Record<string, unknown>)?.amount_observer ??
                        (observerMatch
                          ? observerMatch.replace(/^Amount Observer:\s*/i, "").trim()
                          : null);
                      if (!observerCount) return null;
                      return (
                        <div className="flex justify-between items-center gap-4">
                          <div className="w-36 flex shrink-0 items-center gap-2 text-zinc-950/60">
                            <LordIcon
                              src="users"
                              size={17}
                              colors="primary:#de1641,secondary:#de1641"
                              className="shrink-0"
                            />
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
                  <h3 className="font-medium text-slate-900">{formName}</h3>
                </div>

                {/* Attachments */}
                <div className="space-y-2">
                  {selected.attachments.length ? (
                    selected.attachments.map((a) => (
                      <div
                        key={a.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-rose-50 bg-neutral-50 p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <LordIcon
                            src="file-text"
                            size={20}
                            colors="primary:#de1641,secondary:#de1641"
                            className="shrink-0"
                          />
                          <div className="min-w-0">
                            <span className="block truncate font-medium text-gray-600 text-base">
                              {a.file_name}
                            </span>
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
                          <LordIcon
                            src="arrow-right"
                            size={18}
                            colors="primary:#ffffff,secondary:#ffffff"
                          />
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
                {selected.courses.map((course) => (
                  <div
                    key={`course-${String(course.id)}`}
                    className="rounded-xl border border-rose-50 bg-neutral-50 p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-gray-600 text-base">
                          {String(course.course_name)}
                        </p>
                        <p className="text-sm font-medium text-rose-600">
                          {String(course.language)}
                        </p>
                      </div>
                      <span className="shrink-0 text-right text-xs font-medium text-zinc-950/60">
                        {formatSessionDates(
                          (course.sessions as Array<Record<string, string>>).map((session) =>
                            String(session.date).slice(0, 10)
                          )
                        )}
                      </span>
                    </div>
                  </div>
                ))}

                {/* Class Type */}
                {selected.courses.map((course) => (
                  <div key={`class-type-${String(course.id)}`} className="space-y-2">
                    <h4 className="text-base font-medium text-rose-600">Class Type</h4>
                    <div className="flex flex-wrap gap-x-6 gap-y-2 rounded-xl border border-rose-50 bg-neutral-50 p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]">
                      {mode === "REGISTRATION"
                        ? [
                            choice("Public", String(course.delivery_type) === "PUBLIC"),
                            choice(
                              "Online Public",
                              String(course.delivery_type) === "ONLINE_PUBLIC"
                            ),
                          ]
                        : ["STANDARD", "CUSTOMIZED", "CEO"].map((value) =>
                            choice(
                              value === "CUSTOMIZED"
                                ? "Customized"
                                : value[0] + value.slice(1).toLowerCase(),
                              String(course.service_type ?? "").toUpperCase() === value
                            )
                          )}
                    </div>
                  </div>
                ))}

                {/* Room Rental (RF Only) */}
                {selected.item.form_type !== "REGISTRATION" &&
                  selected.courses.map((course) => (
                    <div key={`room-${String(course.id)}`} className="space-y-2">
                      <h4 className="text-base font-medium text-rose-600">Room Rental</h4>
                      <div className="space-y-3 rounded-xl border border-rose-50 bg-neutral-50 p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]">
                        {course.room_rental === null ? (
                          <p className="text-sm text-zinc-500">Not specified</p>
                        ) : course.room_rental ? (
                          <div className="flex flex-wrap gap-x-5 gap-y-2">
                            {choice("With PC", course.room_pc === "WITH")}
                            {choice("Without PC", course.room_pc === "WITHOUT")}
                          </div>
                        ) : (
                          <p className="text-sm text-zinc-500">No room rental</p>
                        )}
                      </div>
                    </div>
                  ))}

                {/* Student Emails (Registration Form Only) */}
                {(() => {
                  const studentEmails = [
                    ...selected.courses
                      .flatMap((c) => String(c.special_instruction ?? "").split("\n"))
                      .map((l) => l.trim())
                      .filter((l) => /^Student \d+:\s*(.+)$/i.test(l))
                      .map((l) => l.replace(/^Student \d+:\s*/i, "").trim())
                      .filter((email) => email && email !== "-"),
                  ];
                  if (!studentEmails.length) return null;
                  return (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <LordIcon
                          src="mail"
                          size={17}
                          colors="primary:#de1641,secondary:#de1641"
                          className="shrink-0"
                        />
                        <h4 className="text-base font-medium text-rose-600">
                          Student Emails (Notes)
                        </h4>
                      </div>
                      <div className="rounded-xl border border-rose-50 bg-neutral-50 p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]">
                        <ul className="space-y-1">
                          {studentEmails.map((email, idx) => (
                            <li key={idx} className="flex items-center gap-2 text-sm text-zinc-700">
                              <span className="text-xs font-semibold text-rose-600">
                                Student {idx + 1}:
                              </span>
                              <span className="font-medium text-gray-800">{email}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  );
                })()}

                {/* Special Instructions */}
                <div className="space-y-2">
                  <h4 className="text-base font-medium text-rose-600">Special Instructions</h4>
                  <div className="rounded-xl border border-rose-50 bg-neutral-50 p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]">
                    {(() => {
                      const allInstructions = [
                        ...new Set(
                          selected.courses
                            .flatMap((c) => String(c.special_instruction ?? "").split("\n"))
                            .map((l) => l.trim())
                            .filter(
                              (l) =>
                                Boolean(l) &&
                                !/^Amount Observer:/i.test(l) &&
                                !/^(?:Field )?PIC (Name|Number):/i.test(l) &&
                                !/^Student Emails:/i.test(l) &&
                                !/^Student \d+:/i.test(l)
                            )
                        ),
                      ];
                      if (allInstructions.length === 0) {
                        return (
                          <p className="text-xs text-zinc-500 font-sans">
                            No special instructions added.
                          </p>
                        );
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
                </div>
              </section>
            </div>
          </div>

          <div className="mt-6 flex items-center justify-end gap-3 border-t border-zinc-950/10 pt-5">
            {selected.item.status === "APPROVED" && (
              <Button
                variant="primary"
                leftIcon="desktop-alt"
                onClick={() => router.push(`/sales/monitoring-class?requestFormId=${encodeURIComponent(selected.item.id)}${selected.item.training_id ? `&trainingId=${encodeURIComponent(selected.item.training_id)}` : ""}`)}
              >
                Monitor Class
              </Button>
            )}
            {selected.item.status === "DRAFT" ? (
              <>
                <Button
                  variant="destructive"
                  rightIcon="trash"
                  className="bg-red-500/10 text-red-500 hover:bg-red-500/20"
                  disabled={busy}
                  onClick={() => setDeletingDraft(selected)}
                >
                  Delete Draft
                </Button>
                <Button variant="ghost" onClick={handleCloseDetails}>
                  Close
                </Button>
              </>
            ) : selected.item.status === "WAITING" ? (
              <>
                <Button
                  variant="ghost"
                  rightIcon="pencil-line"
                  className="border border-rose-600 text-rose-600 hover:bg-rose-50"
                  disabled={busy}
                  onClick={() => setWithdrawConfirmationOpen(true)}
                >
                  Withdraw to Draft
                </Button>
                <Button variant="ghost" onClick={handleCloseDetails}>
                  Close
                </Button>
              </>
            ) : (
              <Button variant="ghost" onClick={handleCloseDetails}>
                Close
              </Button>
            )}
          </div>
        </Modal>
      )}

      <WithdrawConfirmation
        open={withdrawConfirmationOpen}
        onClose={() => setWithdrawConfirmationOpen(false)}
        onConfirm={() => void withdrawSelected()}
        loading={busy}
      />
      <DeleteConfirmationModal
        open={Boolean(deletingDraft)}
        itemName={
          deletingDraft?.item.quotation_code || deletingDraft?.item.request_form_number || ""
        }
        description={`This ${formName} draft will be permanently deleted.`}
        onClose={() => setDeletingDraft(null)}
        onConfirm={() => void deleteDraft()}
        loading={busy}
      />
    </AppShell>
  );
}
