"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { DatePicker } from "@mis/ui/date-picker";
import { Dropdown } from "@mis/ui/dropdown";
import { EmptyState } from "@mis/ui/empty-state";
import { LordIcon } from "@mis/ui/lord-icon";
import { Pagination } from "@mis/ui/pagination";
import { SessionPlanModal } from "./dialog/session-plan-modal";
import { ManageTestModal } from "./dialog/manage-test-modal";

export type AssignedClass = {
  id: string;
  courseCode?: string;
  courseName: string;
  accountType: "PUBLIC" | "PRIVATE";
  accountName?: string;
  accountCount?: number;
  participantCount?: number;
  classType: "Public" | "Private";
  dateSession: string[];
  dateSessionDisplay: string;
  roomOrPlace: string;
  status: "Running" | "Incoming";
};

const MOCK_ASSIGNED_CLASSES: AssignedClass[] = [
  // 2 Running Classes
  {
    id: "TRN-001",
    courseCode: "P002",
    courseName: "Power BI Fundamental",
    accountType: "PUBLIC",
    accountCount: 4,
    classType: "Public",
    dateSession: ["2026-08-14", "2026-08-19"],
    dateSessionDisplay: "14, 19 Aug 2026",
    roomOrPlace: "PT Sudrajat, Jakarta",
    status: "Running",
  },
  {
    id: "TRN-002",
    courseCode: "DS101",
    courseName: "Data Science with Python",
    accountType: "PRIVATE",
    accountName: "PT Telkom Indonesia",
    participantCount: 8,
    classType: "Private",
    dateSession: ["2026-08-15", "2026-08-18", "2026-08-20"],
    dateSessionDisplay: "15, 18, 20 Aug 2026",
    roomOrPlace: "Innovate Room, Floor 3",
    status: "Running",
  },
  // 2 Incoming Classes
  {
    id: "TRN-003",
    courseName: "Machine Learning Fundamentals",
    accountType: "PRIVATE",
    accountName: "PT Hexindo Adiperkasa",
    participantCount: 4,
    classType: "Private",
    dateSession: ["2026-08-14", "2026-08-17", "2026-08-19"],
    dateSessionDisplay: "14, 17, 19 Aug 2026",
    roomOrPlace: "Bright",
    status: "Incoming",
  },
  {
    id: "TRN-004",
    courseCode: "CYB201",
    courseName: "Cybersecurity Awareness Workshop",
    accountType: "PUBLIC",
    accountCount: 6,
    classType: "Public",
    dateSession: ["2026-08-22", "2026-08-25"],
    dateSessionDisplay: "22, 25 Aug 2026",
    roomOrPlace: "Room Synergy",
    status: "Incoming",
  },
];

export default function TrainerMyClassListPage() {
  const router = useRouter();

  const [dateSessionFilter, setDateSessionFilter] = useState("");
  const [accountFilter, setAccountFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const pageSize = 5;

  const [sessionPlanItem, setSessionPlanItem] = useState<AssignedClass | null>(null);
  const [manageTestOpen, setManageTestOpen] = useState(false);

  const accountOptions = [
    { label: "All Account", value: "ALL" },
    { label: "Public", value: "PUBLIC" },
    { label: "PT Telkom Indonesia", value: "PT Telkom Indonesia" },
    { label: "PT Hexindo Adiperkasa", value: "PT Hexindo Adiperkasa" },
  ];

  const statusOptions = [
    { label: "All Status", value: "ALL" },
    { label: "Running", value: "Running" },
    { label: "Incoming", value: "Incoming" },
  ];

  const filteredClasses = useMemo(() => {
    return MOCK_ASSIGNED_CLASSES.filter((item) => {
      if (statusFilter !== "ALL" && item.status !== statusFilter) {
        return false;
      }
      if (accountFilter !== "ALL") {
        if (accountFilter === "PUBLIC" && item.accountType !== "PUBLIC") {
          return false;
        }
        if (accountFilter !== "PUBLIC" && item.accountName !== accountFilter) {
          return false;
        }
      }
      if (dateSessionFilter) {
        const matchesDate = item.dateSession.some((d) => d === dateSessionFilter);
        if (!matchesDate) return false;
      }
      return true;
    });
  }, [statusFilter, accountFilter, dateSessionFilter]);

  const totalPages = Math.ceil(filteredClasses.length / pageSize) || 1;
  const paginatedClasses = filteredClasses.slice((page - 1) * pageSize, page * pageSize);

  const incomingCount = useMemo(() => {
    return MOCK_ASSIGNED_CLASSES.filter((item) => item.status === "Incoming").length;
  }, []);

  return (
    <AppShell title="Trainer | My Class List">
      <div className="flex flex-col gap-6">
        {/* Header Banner */}
        <section className="flex flex-col justify-between gap-1.5 rounded-3xl border border-rose-50 bg-white p-5">
          <h1 className="text-3xl font-medium text-gray-600 font-sans">My Class List</h1>
          <p className="text-sm font-normal text-zinc-950/60 font-sans">
            This page displays all available class for you, from running &amp; incoming class to manage.
          </p>
        </section>

        {/* Metrics Overview Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Sessions Card */}
          <div className="flex h-28 flex-col justify-start gap-1 rounded-3xl border border-rose-600 bg-white p-4">
            <div className="flex items-center gap-1.5">
              <LordIcon src="calendar-dots" size={18} colors="primary:#475569,secondary:#64748b" />
              <span className="text-sm font-medium text-slate-900/60 font-sans">Sessions</span>
            </div>
            <div className="text-3xl font-medium text-rose-600 font-sans">9</div>
            <div className="text-sm font-medium text-gray-600 font-sans">Available This Month</div>
          </div>

          {/* Incoming Class Card */}
          <div className="flex h-28 flex-col justify-start gap-1 rounded-3xl border border-rose-600 bg-white p-4">
            <div className="flex items-center gap-1.5">
              <LordIcon src="book" size={18} colors="primary:#475569,secondary:#64748b" />
              <span className="text-sm font-medium text-slate-900/60 font-sans">Incoming Class</span>
            </div>
            <div className="text-3xl font-medium text-rose-600 font-sans">3</div>
            <div className="text-sm font-medium text-slate-900 font-sans">This Month</div>
          </div>
        </div>

        {/* Main Table Card */}
        <section className="flex flex-col gap-6 rounded-3xl border border-rose-50 bg-white p-5">
          {/* Card Header & Filters */}
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <h2 className="text-2xl font-medium text-gray-600 font-sans">My Assigned Class</h2>
            <div className="flex flex-wrap items-center gap-4">
              <DatePicker
                label="Date Session"
                mode="single"
                value={dateSessionFilter}
                onChange={(val) => {
                  setPage(1);
                  setDateSessionFilter(typeof val === "string" ? val : val[0] || "");
                }}
                placeholder="Pick Date"
                clearable
                containerClassName="w-44"
              />
              <Dropdown
                label="Account"
                value={accountFilter}
                onChange={(val) => {
                  setPage(1);
                  setAccountFilter(val);
                }}
                options={accountOptions}
                containerClassName="w-44"
              />
              <Dropdown
                label="Status"
                value={statusFilter}
                onChange={(val) => {
                  setPage(1);
                  setStatusFilter(val);
                }}
                options={statusOptions}
                containerClassName="w-44"
              />
            </div>
          </div>

          {/* Table */}
          {filteredClasses.length === 0 ? (
            <EmptyState description="No Classes Found" />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E9E9E9]">
              <table className="w-full min-w-[950px] text-left text-sm font-sans">
                <thead className="border-b border-[#E9E9E9] bg-neutral-100 text-sm font-medium text-gray-600">
                  <tr>
                    <th className="px-3.5 py-3 text-xs font-medium uppercase tracking-wider text-gray-600">COURSE</th>
                    <th className="px-3.5 py-3 text-xs font-medium uppercase tracking-wider text-gray-600">ACCOUNT</th>
                    <th className="px-3.5 py-3 text-xs font-medium uppercase tracking-wider text-gray-600">CLASS TYPE</th>
                    <th className="px-3.5 py-3 text-xs font-medium uppercase tracking-wider text-gray-600">DATE SESSION</th>
                    <th className="px-3.5 py-3 text-xs font-medium uppercase tracking-wider text-gray-600">ROOM OR PLACE</th>
                    <th className="px-3.5 py-3 text-xs font-medium uppercase tracking-wider text-gray-600">STATUS</th>
                    <th className="px-3.5 py-3 text-xs font-medium uppercase tracking-wider text-gray-600">ACTION</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9E9E9]">
                  {paginatedClasses.map((item) => (
                    <tr key={item.id} className="transition-colors hover:bg-neutral-50/50">
                      <td className="px-3.5 py-3 font-medium text-zinc-950/70">
                        <div>{item.courseName}</div>
                        {item.courseCode && (
                          <div className="text-xs text-zinc-400">| {item.courseCode}</div>
                        )}
                      </td>
                      <td className="px-3.5 py-3 font-medium text-sm">
                        {item.accountType === "PUBLIC" ? (
                          <span>
                            <span className="text-zinc-950/60">Public (</span>
                            <span className="text-rose-600">{item.accountCount ?? 4} Account</span>
                            <span className="text-zinc-950/60">)</span>
                          </span>
                        ) : (
                          <div className="flex flex-col gap-0.5">
                            <span className="text-zinc-950/60">{item.accountName}</span>
                            <span className="text-xs font-medium text-rose-600">
                              {item.participantCount} Participant
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="px-3.5 py-3">
                        <Badge variant={item.classType === "Public" ? "warning" : "info"} showDot>
                          {item.classType}
                        </Badge>
                      </td>
                      <td className="px-3.5 py-3 font-medium text-zinc-950/60">
                        {item.dateSessionDisplay}
                      </td>
                      <td className="px-3.5 py-3 font-medium text-zinc-950/60">
                        {item.roomOrPlace}
                      </td>
                      <td className="px-3.5 py-3">
                        <Badge variant={item.status === "Running" ? "info" : "neutral"} showDot>
                          {item.status}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3">
                        {item.status === "Running" ? (
                          <Button
                            variant="primary"
                            size="sm"
                            leftIcon="monitor"
                            onClick={() => router.push(`/trainer/trainings/${item.id}`)}
                          >
                            Monitor Class
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            leftIcon="clipboard"
                            className="outline outline-1 outline-offset-[-1px] outline-rose-50 !bg-neutral-50 !text-gray-600 hover:!bg-neutral-100 hover:outline-rose-300"
                            onClick={() => setSessionPlanItem(item)}
                          >
                            Session Plan
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          <Pagination
            page={page}
            totalPages={totalPages}
            pageSize={pageSize}
            totalItems={filteredClasses.length}
            onPageChange={setPage}
          />
        </section>

        {/* Session Plan Modal */}
        <SessionPlanModal
          open={Boolean(sessionPlanItem)}
          item={sessionPlanItem}
          onClose={() => setSessionPlanItem(null)}
          onManageTests={() => setManageTestOpen(true)}
        />

        {/* Manage Pre / Post Test Modal */}
        <ManageTestModal
          open={manageTestOpen}
          onClose={() => setManageTestOpen(false)}
        />
      </div>
    </AppShell>
  );
}
