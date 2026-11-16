"use client";

import { useMemo, useState } from "react";
import { StudentPortalShell } from "@/components/student-portal-shell";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { DatePicker } from "@mis/ui/date-picker";
import { Dropdown } from "@mis/ui/dropdown";
import { EmptyState } from "@mis/ui/empty-state";
import { IconButton } from "@mis/ui/icon-button";
import { Input } from "@mis/ui/input";
import { LordIcon } from "@mis/ui/lord-icon";
import { Pagination } from "@mis/ui/pagination";

export type TrainingAccountRow = {
  id: string;
  participantName: string;
  participantDivision?: string;
  courseName: string;
  courseCode?: string;
  courseCategory?: string;
  classType: "Public" | "Private";
  dateSession: string;
  allSessionDates?: string;
  roomName?: string;
  attendance: string;
  evaluation: "Waiting" | "Filled" | "Not Filled";
  certificate: "Issued" | "Waiting Evaluation" | "-";
  participantsList?: Array<{
    name: string;
    division: string;
    initials: string;
    gradient: string;
  }>;
};

const DEFAULT_ROWS: TrainingAccountRow[] = [
  {
    id: "1",
    participantName: "Rizky Ananda",
    participantDivision: "Finance",
    courseName: "Power BI Fundamental",
    courseCode: "Power BI Fundamental | 002",
    courseCategory: "Data Analytics",
    classType: "Public",
    dateSession: "14, 19 Aug 2026",
    allSessionDates: "Fri 14 Aug, Wed 19 Aug 2026",
    roomName: "Bright",
    attendance: "2/3",
    evaluation: "Waiting",
    certificate: "-",
  },
  {
    id: "2",
    participantName: "Rizky Ananda",
    participantDivision: "Data & BI",
    courseName: "Power BI Fundamental",
    courseCode: "Power BI Fundamental | 002",
    courseCategory: "Data Analytics",
    classType: "Public",
    dateSession: "14, 19 Aug 2026",
    allSessionDates: "Fri 14 Aug, Wed 19 Aug 2026",
    roomName: "Bright",
    attendance: "2/3",
    evaluation: "Waiting",
    certificate: "-",
  },
  {
    id: "3",
    participantName: "Rizky Ananda",
    participantDivision: "Operations",
    courseName: "Power BI Fundamental",
    courseCode: "Power BI Fundamental | 002",
    courseCategory: "Data Analytics",
    classType: "Private",
    dateSession: "14, 19 Aug 2026",
    allSessionDates: "Fri 14 Aug, Wed 19 Aug 2026",
    roomName: "Bright",
    attendance: "3/3",
    evaluation: "Filled",
    certificate: "Issued",
  },
  {
    id: "4",
    participantName: "Rizky Ananda",
    participantDivision: "Logistics",
    courseName: "Power BI Fundamental",
    courseCode: "Power BI Fundamental | 002",
    courseCategory: "Data Analytics",
    classType: "Public",
    dateSession: "14, 19 Aug 2026",
    allSessionDates: "Fri 14 Aug, Wed 19 Aug 2026",
    roomName: "Bright",
    attendance: "3/3",
    evaluation: "Not Filled",
    certificate: "Waiting Evaluation",
  },
  {
    id: "5",
    participantName: "Rizky Ananda",
    participantDivision: "Supply Chain",
    courseName: "Power BI Fundamental",
    courseCode: "Power BI Fundamental | 002",
    courseCategory: "Data Analytics",
    classType: "Public",
    dateSession: "14, 19 Aug 2026",
    allSessionDates: "Fri 14 Aug, Wed 19 Aug 2026",
    roomName: "Bright",
    attendance: "2/3",
    evaluation: "Waiting",
    certificate: "-",
  },
  {
    id: "6",
    participantName: "Rizky Ananda",
    participantDivision: "Finance",
    courseName: "Power BI Fundamental",
    courseCode: "Power BI Fundamental | 002",
    courseCategory: "Data Analytics",
    classType: "Public",
    dateSession: "14, 19 Aug 2026",
    allSessionDates: "Fri 14 Aug, Wed 19 Aug 2026",
    roomName: "Bright",
    attendance: "2/3",
    evaluation: "Waiting",
    certificate: "-",
  },
  {
    id: "7",
    participantName: "Rizky Ananda",
    participantDivision: "Information Tech",
    courseName: "Power BI Fundamental",
    courseCode: "Power BI Fundamental | 002",
    courseCategory: "Data Analytics",
    classType: "Public",
    dateSession: "14, 19 Aug 2026",
    allSessionDates: "Fri 14 Aug, Wed 19 Aug 2026",
    roomName: "Bright",
    attendance: "2/3",
    evaluation: "Waiting",
    certificate: "-",
  },
  {
    id: "8",
    participantName: "Rizky Ananda",
    participantDivision: "Accounting",
    courseName: "Power BI Fundamental",
    courseCode: "Power BI Fundamental | 002",
    courseCategory: "Data Analytics",
    classType: "Public",
    dateSession: "14, 19 Aug 2026",
    allSessionDates: "Fri 14 Aug, Wed 19 Aug 2026",
    roomName: "Bright",
    attendance: "2/3",
    evaluation: "Waiting",
    certificate: "-",
  },
];

const DEFAULT_DRAWER_PARTICIPANTS = [
  {
    name: "Damian Surya",
    division: "Finance",
    initials: "DS",
    gradient: "from-red-400 to-orange-600",
  },
  {
    name: "Damian Surya",
    division: "Finance",
    initials: "DS",
    gradient: "from-purple-400 to-fuchsia-600",
  },
  {
    name: "Damian Surya",
    division: "Finance",
    initials: "DS",
    gradient: "from-green-400 to-green-600",
  },
  {
    name: "Damian Surya",
    division: "Finance",
    initials: "DS",
    gradient: "from-indigo-400 to-indigo-700",
  },
  {
    name: "Damian Surya",
    division: "Finance",
    initials: "DS",
    gradient: "from-cyan-300 to-sky-500",
  },
];

const CLASS_TYPE_OPTIONS = [
  { label: "All Type", value: "All Type" },
  { label: "Public", value: "Public" },
  { label: "Private", value: "Private" },
] as const;

export default function TrainingAccountPage() {
  const [searchCourse, setSearchCourse] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [classTypeFilter, setClassTypeFilter] = useState("All Type");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedTraining, setSelectedTraining] = useState<TrainingAccountRow | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const handleOpenDrawer = (row: TrainingAccountRow) => {
    setSelectedTraining(row);
    // Use requestAnimationFrame so browser paints closed state before transitioning in
    requestAnimationFrame(() => {
      setIsDrawerOpen(true);
    });
  };

  const handleCloseDrawer = () => {
    setIsDrawerOpen(false);
    setTimeout(() => {
      setSelectedTraining(null);
    }, 300);
  };

  const filteredRows = useMemo(() => {
    return DEFAULT_ROWS.filter((row) => {
      const matchSearch =
        !searchCourse.trim() ||
        row.courseName.toLowerCase().includes(searchCourse.toLowerCase()) ||
        row.participantName.toLowerCase().includes(searchCourse.toLowerCase());

      const matchType =
        classTypeFilter === "All Type" || row.classType === classTypeFilter;

      const matchDate =
        !dateFilter.trim() ||
        (() => {
          const parts = dateFilter.split("-");
          if (parts.length === 3) {
            const dayNum = parseInt(parts[2], 10).toString();
            return row.dateSession.includes(dayNum);
          }
          return row.dateSession.toLowerCase().includes(dateFilter.toLowerCase());
        })();

      return matchSearch && matchType && matchDate;
    });
  }, [searchCourse, classTypeFilter, dateFilter]);

  const itemsPerPage = 5;
  const totalCount = filteredRows.length > 0 ? 150 : 0; // Match Figma design "Showing 5 from 150 data."
  const totalPages = Math.max(1, Math.ceil(totalCount / itemsPerPage));
  const currentItems = filteredRows.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const drawerParticipants = selectedTraining?.participantsList ?? DEFAULT_DRAWER_PARTICIPANTS;

  return (
    <StudentPortalShell title="Training Account">
      <div className="flex w-full flex-col items-start justify-start gap-6 font-sans">
        {/* 1. Header Box */}
        <div className="w-full p-5 bg-white rounded-3xl border border-rose-50 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shadow-xs">
          <div className="flex flex-col justify-start items-start gap-1.5">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-gray-600 text-3xl font-medium font-sans">
                Training Account
              </h1>
              <Badge variant="info" className="gap-2">
                <LordIcon
                  src="building"
                  size={14}
                  colors="primary:#3b82f6,secondary:#3b82f6"
                />
                PT Hexindo Andiperkasa
              </Badge>
            </div>
            <p className="text-zinc-950/60 text-sm font-normal font-sans">
              View all of training under your account
            </p>
          </div>
        </div>

        {/* 2. Main Content Box */}
        <div className="w-full p-5 bg-white rounded-3xl border border-rose-50 flex flex-col justify-start items-start gap-6 shadow-xs">
          {/* Filters Bar */}
          <div className="w-full flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4">
            {/* Search Course Name */}
            <div className="w-full md:w-60">
              <Input
                label="Search Course Name"
                leftIcon="search"
                placeholder="Example: Data Analytics"
                value={searchCourse}
                onChange={(e) => {
                  setSearchCourse(e.target.value);
                  setCurrentPage(1);
                }}
              />
            </div>

            {/* Right Filters */}
            <div className="flex flex-wrap items-center gap-4">
              {/* Date Session */}
              <div className="w-full sm:w-44">
                <DatePicker
                  label="Date Session"
                  placeholder="Pick Date"
                  mode="single"
                  clearable
                  value={dateFilter}
                  onChange={(val) => {
                    setDateFilter(typeof val === "string" ? val : val[0] ?? "");
                    setCurrentPage(1);
                  }}
                />
              </div>

              {/* All Class Type */}
              <div className="w-full sm:w-44">
                <Dropdown
                  label="All Class Type"
                  placeholder="All Type"
                  value={classTypeFilter}
                  options={CLASS_TYPE_OPTIONS}
                  onChange={(val) => {
                    setClassTypeFilter(val ?? "All Type");
                    setCurrentPage(1);
                  }}
                />
              </div>
            </div>
          </div>

          {/* Table Container */}
          <div className="w-full overflow-x-auto">
            {filteredRows.length === 0 ? (
              <div className="py-12">
                <EmptyState
                  description="No training found matching your search or filter."
                  size="sm"
                />
              </div>
            ) : (
              <div className="min-w-[900px] flex flex-col gap-1">
                {/* Table Header */}
                <div className="grid grid-cols-[1.4fr_1.8fr_1fr_1.3fr_1.1fr_1.2fr_1.4fr_60px] items-center p-3 bg-neutral-100 rounded-xl border border-rose-50 text-gray-600 text-sm font-medium font-sans">
                  <div>PARTICIPANT</div>
                  <div>COURSE</div>
                  <div>CLASS TYPE</div>
                  <div>DATE SESSION</div>
                  <div>ATTENDANCE</div>
                  <div>EVALUATION</div>
                  <div>CERTIFICATE</div>
                  <div className="text-center">ACTION</div>
                </div>

                {/* Table Rows */}
                <div className="flex flex-col">
                  {currentItems.map((row) => (
                    <div
                      key={row.id}
                      className="grid grid-cols-[1.4fr_1.8fr_1fr_1.3fr_1.1fr_1.2fr_1.4fr_60px] items-center px-3 py-3 border-b border-rose-50 hover:bg-neutral-50/80 transition-colors"
                    >
                      {/* Participant */}
                      <div className="text-zinc-950/60 text-sm font-medium font-sans truncate">
                        {row.participantName}
                      </div>

                      {/* Course */}
                      <div className="text-zinc-950/60 text-sm font-medium font-sans truncate">
                        {row.courseName}
                      </div>

                      {/* Class Type */}
                      <div>
                        <Badge
                          variant={row.classType === "Public" ? "warning" : "info"}
                          showDot
                        >
                          {row.classType}
                        </Badge>
                      </div>

                      {/* Date Session */}
                      <div className="text-zinc-950/60 text-sm font-medium font-sans">
                        {row.dateSession}
                      </div>

                      {/* Attendance */}
                      <div className="text-zinc-950/60 text-sm font-medium font-sans">
                        {row.attendance}
                      </div>

                      {/* Evaluation */}
                      <div>
                        {row.evaluation === "Waiting" && (
                          <Badge variant="neutral" showDot>
                            Waiting
                          </Badge>
                        )}
                        {row.evaluation === "Filled" && (
                          <Badge variant="success" showDot>
                            Filled
                          </Badge>
                        )}
                        {row.evaluation === "Not Filled" && (
                          <Badge variant="orange" showDot>
                            Not Filled
                          </Badge>
                        )}
                      </div>

                      {/* Certificate */}
                      <div>
                        {row.certificate === "Issued" && (
                          <Badge variant="info" showDot={false}>
                            Issued
                          </Badge>
                        )}
                        {row.certificate === "Waiting Evaluation" && (
                          <Badge variant="neutral" showDot={false}>
                            Waiting Evaluation
                          </Badge>
                        )}
                        {row.certificate === "-" && (
                          <span className="text-zinc-950/60 text-sm font-medium font-sans">
                            -
                          </span>
                        )}
                      </div>

                      {/* Action */}
                      <div className="flex justify-center items-center">
                        <IconButton
                          icon="eye"
                          label="View detail training"
                          size="sm"
                          onClick={() => handleOpenDrawer(row)}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Pagination Footer */}
          {filteredRows.length > 0 && (
            <div className="w-full pt-2">
              <Pagination
                page={currentPage}
                totalPages={totalPages}
                pageSize={itemsPerPage}
                totalItems={totalCount}
                onPageChange={setCurrentPage}
              />
            </div>
          )}
        </div>
      </div>

      {/* 3. Detail Drawer / Slide-Over Sheet with Smooth Animation */}
      <div
        className={`fixed inset-0 z-50 overflow-hidden transition-all duration-300 ${
          isDrawerOpen && selectedTraining
            ? "opacity-100 pointer-events-auto"
            : "opacity-0 pointer-events-none"
        }`}
      >
        {/* Backdrop Overlay */}
        <div
          className={`fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity duration-300 ease-in-out ${
            isDrawerOpen ? "opacity-100" : "opacity-0"
          }`}
          onClick={handleCloseDrawer}
        />

        {/* Slide-Over Drawer Container */}
        <div
          className={`fixed inset-y-0 right-0 max-w-full flex pl-10 transform transition-transform duration-300 ease-in-out ${
            isDrawerOpen ? "translate-x-0" : "translate-x-full"
          }`}
        >
          {selectedTraining && (
            <div className="w-96 max-w-full bg-white border-l border-gray-200 p-6 flex flex-col justify-between overflow-y-auto shadow-2xl">
              <div className="flex flex-col gap-6">
                {/* Drawer Header */}
                <div className="flex items-center gap-3">
                  <IconButton
                    icon="close"
                    label="Close"
                    size="sm"
                    onClick={handleCloseDrawer}
                  />
                  <h2 className="text-gray-600 text-2xl font-medium font-sans">
                    View Detail Training
                  </h2>
                </div>

                {/* Section 1: Course Detail */}
                <div className="flex flex-col gap-3">
                  <h3 className="text-rose-600 text-base font-medium font-sans">
                    Course Detail
                  </h3>
                  <div className="p-3 bg-neutral-50 rounded-xl border border-rose-50 flex flex-col gap-3">
                    {/* Header item */}
                    <div className="flex items-center gap-3">
                      <div className="size-10 px-3 py-2.5 bg-radial-[at_50%_0%] from-red-400 to-orange-600 rounded-[100px] flex justify-center items-center text-white shrink-0 shadow-xs">
                        <LordIcon
                          src="student-cap"
                          size={20}
                          colors="primary:#ffffff,secondary:#ffffff"
                        />
                      </div>
                      <div className="flex-1 flex flex-col min-w-0">
                        <div className="text-gray-600 text-sm font-medium font-sans truncate">
                          {selectedTraining.courseCode ?? `${selectedTraining.courseName} | 002`}
                        </div>
                        <div className="text-rose-600 text-xs font-medium font-sans">
                          {selectedTraining.courseCategory ?? "Data Analytics"}
                        </div>
                      </div>
                    </div>

                    <div className="h-px bg-rose-50 w-full" />

                    {/* Class Type */}
                    <div className="flex items-center gap-6">
                      <div className="w-36 flex items-center gap-2 shrink-0">
                        <LordIcon
                          src="book"
                          size={18}
                          colors="primary:#4b5563,secondary:#9ca3af"
                        />
                        <span className="text-zinc-950/60 text-sm font-medium font-sans">
                          Class Type
                        </span>
                      </div>
                      <div className="text-gray-600 text-sm font-normal font-sans">
                        {selectedTraining.classType}
                      </div>
                    </div>

                    {/* All Session */}
                    <div className="flex items-center gap-6">
                      <div className="w-36 flex items-center gap-2 shrink-0">
                        <LordIcon
                          src="calendar"
                          size={18}
                          colors="primary:#4b5563,secondary:#9ca3af"
                        />
                        <span className="text-zinc-950/60 text-sm font-medium font-sans">
                          All Session
                        </span>
                      </div>
                      <div className="text-gray-600 text-sm font-normal font-sans">
                        {selectedTraining.allSessionDates ?? "Fri 14 Aug, Wed 19 Aug 2026"}
                      </div>
                    </div>

                    {/* Room / Place */}
                    <div className="flex items-center gap-6">
                      <div className="w-36 flex items-center gap-2 shrink-0">
                        <LordIcon
                          src="pin"
                          size={18}
                          colors="primary:#4b5563,secondary:#9ca3af"
                        />
                        <span className="text-zinc-950/60 text-sm font-medium font-sans">
                          Room / Place
                        </span>
                      </div>
                      <div className="text-gray-600 text-sm font-normal font-sans">
                        {selectedTraining.roomName ?? "Bright"}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section 2: All Participant */}
                <div className="flex flex-col gap-3">
                  <h3 className="text-rose-600 text-base font-medium font-sans">
                    All Participant
                  </h3>
                  <div className="flex flex-col gap-2">
                    {drawerParticipants.map((p, index) => (
                      <div key={index} className="flex flex-col">
                        <div className="flex items-center gap-3 py-1">
                          <div
                            className={`size-10 px-3 py-2.5 bg-radial-[at_50%_0%] ${p.gradient} rounded-[100px] flex justify-center items-center text-white shrink-0 shadow-xs`}
                          >
                            <span className="text-white text-base font-medium font-sans">
                              {p.initials}
                            </span>
                          </div>
                          <div className="flex-1 flex flex-col min-w-0">
                            <div className="text-gray-600 text-sm font-medium font-sans truncate">
                              {p.name}
                            </div>
                            <div className="text-zinc-950/60 text-sm font-normal font-sans">
                              {p.division}
                            </div>
                          </div>
                        </div>
                        {index < drawerParticipants.length - 1 && (
                          <div className="h-px bg-rose-50 w-full my-1" />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Drawer Footer */}
              <div className="pt-6">
                <Button
                  variant="primary"
                  fullWidth
                  onClick={handleCloseDrawer}
                >
                  Close
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </StudentPortalShell>
  );
}
