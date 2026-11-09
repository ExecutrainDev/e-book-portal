"use client";

import { useState, useMemo } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { DatePicker } from "@mis/ui/date-picker";
import { Dropdown } from "@mis/ui/dropdown";
import { EmptyState } from "@mis/ui/empty-state";
import { Input } from "@mis/ui/input";
import { Pagination } from "@mis/ui/pagination";
import { useToast } from "@mis/ui/toast";

export type FinishedClassItem = {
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
  status: "Finished";
};

const MOCK_FINISHED_CLASSES: FinishedClassItem[] = [
  {
    id: "FC-001",
    courseCode: "P002",
    courseName: "Power BI Fundamental",
    accountType: "PUBLIC",
    accountCount: 4,
    classType: "Public",
    dateSession: ["2026-08-14", "2026-08-19"],
    dateSessionDisplay: "14, 19 Aug 2026",
    roomOrPlace: "PT Sudrajat, Jakarta",
    status: "Finished",
  },
  {
    id: "FC-002",
    courseName: "Machine Learning Fundamentals",
    accountType: "PRIVATE",
    accountName: "PT Hexindo Adiperkasa",
    participantCount: 4,
    classType: "Private",
    dateSession: ["2026-08-14", "2026-08-17", "2026-08-19"],
    dateSessionDisplay: "14, 17, 19 Aug 2026",
    roomOrPlace: "Bright",
    status: "Finished",
  },
  {
    id: "FC-003",
    courseCode: "DS101",
    courseName: "Data Science with Python",
    accountType: "PRIVATE",
    accountName: "PT Telkom Indonesia",
    participantCount: 8,
    classType: "Private",
    dateSession: ["2026-08-15", "2026-08-18", "2026-08-20"],
    dateSessionDisplay: "15, 18, 20 Aug 2026",
    roomOrPlace: "Innovate Room, Floor 3",
    status: "Finished",
  },
  {
    id: "FC-004",
    courseCode: "CYB201",
    courseName: "Cybersecurity Awareness Workshop",
    accountType: "PUBLIC",
    accountCount: 6,
    classType: "Public",
    dateSession: ["2026-08-22", "2026-08-25"],
    dateSessionDisplay: "22, 25 Aug 2026",
    roomOrPlace: "Room Synergy",
    status: "Finished",
  },
  {
    id: "FC-005",
    courseCode: "EXC301",
    courseName: "Advanced Excel for Business",
    accountType: "PRIVATE",
    accountName: "PT Timah Jakarta",
    participantCount: 4,
    classType: "Private",
    dateSession: ["2026-08-10", "2026-08-12"],
    dateSessionDisplay: "10, 12 Aug 2026",
    roomOrPlace: "Online Virtual Room",
    status: "Finished",
  },
];

export default function TrainerFinishedClassPage() {
  const { showToast } = useToast();

  const [searchQuery, setSearchQuery] = useState("");
  const [dateSessionFilter, setDateSessionFilter] = useState("");
  const [accountFilter, setAccountFilter] = useState("ALL");
  const [classTypeFilter, setClassTypeFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const pageSize = 5;

  const accountOptions = [
    { label: "All Account", value: "ALL" },
    { label: "Public", value: "PUBLIC" },
    { label: "PT Hexindo Adiperkasa", value: "PT Hexindo Adiperkasa" },
    { label: "PT Telkom Indonesia", value: "PT Telkom Indonesia" },
    { label: "PT Timah Jakarta", value: "PT Timah Jakarta" },
  ];

  const classTypeOptions = [
    { label: "All Type", value: "ALL" },
    { label: "Public", value: "Public" },
    { label: "Private", value: "Private" },
  ];

  const filteredClasses = useMemo(() => {
    return MOCK_FINISHED_CLASSES.filter((item) => {
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesName = item.courseName.toLowerCase().includes(query);
        const matchesCode = item.courseCode?.toLowerCase().includes(query);
        if (!matchesName && !matchesCode) return false;
      }

      if (classTypeFilter !== "ALL" && item.classType !== classTypeFilter) {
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
  }, [searchQuery, classTypeFilter, accountFilter, dateSessionFilter]);

  const totalPages = Math.ceil(filteredClasses.length / pageSize) || 1;
  const paginatedClasses = filteredClasses.slice((page - 1) * pageSize, page * pageSize);

  const handleDownloadRecap = (item: FinishedClassItem) => {
    showToast(`Downloading recap for ${item.courseName}...`);
  };

  return (
    <AppShell title="Trainer | Finished Class">
      <div className="flex flex-col gap-6">
        {/* Header Banner */}
        <section className="flex flex-col justify-between gap-1.5 rounded-3xl border border-rose-50 bg-white p-5">
          <h1 className="text-3xl font-medium text-gray-600 font-sans">Finished Class</h1>
          <p className="text-sm font-normal text-zinc-950/60 font-sans">
            This page displays all finished class for you to recap.
          </p>
        </section>

        {/* Main Card */}
        <section className="flex flex-col gap-6 rounded-3xl border border-rose-50 bg-white p-5">
          {/* Filters Row */}
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            {/* Search Course Name */}
            <Input
              label="Search Course Name"
              placeholder="Example: Data Analytics"
              leftIcon="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              containerClassName="w-60"
            />

            {/* Dropdown & Date Filters */}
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
                label="All Class Type"
                value={classTypeFilter}
                onChange={(val) => {
                  setPage(1);
                  setClassTypeFilter(val);
                }}
                options={classTypeOptions}
                containerClassName="w-44"
              />
            </div>
          </div>

          {/* Table */}
          {filteredClasses.length === 0 ? (
            <EmptyState description="No Finished Classes Found" />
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
                        <Badge variant="success" showDot>
                          {item.status}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3">
                        <Button
                          variant="ghost"
                          size="sm"
                          leftIcon="download"
                          className="outline outline-1 outline-offset-[-1px] outline-rose-50 !bg-neutral-50 !text-gray-600 hover:!bg-neutral-100 hover:outline-rose-300 font-sans"
                          onClick={() => handleDownloadRecap(item)}
                        >
                          Download Recap
                        </Button>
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
      </div>
    </AppShell>
  );
}

