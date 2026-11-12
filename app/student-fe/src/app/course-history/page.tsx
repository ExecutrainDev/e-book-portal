"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { Dropdown } from "@mis/ui/dropdown";
import { EmptyState } from "@mis/ui/empty-state";
import { IconButton } from "@mis/ui/icon-button";
import { Input } from "@mis/ui/input";
import { LordIcon } from "@mis/ui/lord-icon";
import { Modal } from "@mis/ui/modal";
import { Pagination } from "@mis/ui/pagination";
import { StudentPortalShell } from "@/components/student-portal-shell";

export type CourseHistoryItem = {
  id: string;
  courseName: string;
  category: string;
  trainer: string;
  sessionCount: number;
  sessionDates: string;
  type: "Public" | "In-House";
  attendance: string;
  status: "Running" | "Not Pass" | "Finished";
  actionType: "none" | "waiting_evaluation" | "certificate";
  certificateId?: string;
  certificateDate?: string;
};

const MOCK_COURSE_HISTORY: CourseHistoryItem[] = [
  {
    id: "hist-1",
    courseName: "Power BI Fundamental",
    category: "Data & Analytics",
    trainer: "Bagus Prasetyo",
    sessionCount: 3,
    sessionDates: "21, 22, 25 Aug 2026",
    type: "Public",
    attendance: "1/3",
    status: "Running",
    actionType: "none",
  },
  {
    id: "hist-2",
    courseName: "Power BI Fundamental",
    category: "Data & Analytics",
    trainer: "Bagus Prasetyo",
    sessionCount: 3,
    sessionDates: "21, 22, 25 Aug 2026",
    type: "Public",
    attendance: "2/3",
    status: "Not Pass",
    actionType: "none",
  },
  {
    id: "hist-3",
    courseName: "Power BI Fundamental",
    category: "Data & Analytics",
    trainer: "Bagus Prasetyo",
    sessionCount: 3,
    sessionDates: "21, 22, 25 Aug 2026",
    type: "Public",
    attendance: "3/3",
    status: "Finished",
    actionType: "waiting_evaluation",
  },
  {
    id: "hist-4",
    courseName: "Power BI Fundamental",
    category: "Data & Analytics",
    trainer: "Bagus Prasetyo",
    sessionCount: 3,
    sessionDates: "21, 22, 25 Aug 2026",
    type: "Public",
    attendance: "3/3",
    status: "Finished",
    actionType: "certificate",
    certificateId: "CERT-MIS-2026-0825-01",
    certificateDate: "25 Aug 2026",
  },
  {
    id: "hist-5",
    courseName: "Power BI Fundamental",
    category: "Data & Analytics",
    trainer: "Bagus Prasetyo",
    sessionCount: 3,
    sessionDates: "21, 22, 25 Aug 2026",
    type: "Public",
    attendance: "3/3",
    status: "Finished",
    actionType: "certificate",
    certificateId: "CERT-MIS-2026-0825-02",
    certificateDate: "25 Aug 2026",
  },
  {
    id: "hist-6",
    courseName: "Power BI Fundamental",
    category: "Data & Analytics",
    trainer: "Bagus Prasetyo",
    sessionCount: 3,
    sessionDates: "21, 22, 25 Aug 2026",
    type: "Public",
    attendance: "3/3",
    status: "Finished",
    actionType: "certificate",
    certificateId: "CERT-MIS-2026-0825-03",
    certificateDate: "25 Aug 2026",
  },
];

const CATEGORY_OPTIONS = [
  { label: "All Category", value: "all" },
  { label: "Data & Analytics", value: "Data & Analytics" },
  { label: "Information Technology", value: "Information Technology" },
  { label: "Business Management", value: "Business Management" },
];

const STATUS_OPTIONS = [
  { label: "All Status", value: "all" },
  { label: "Running", value: "Running" },
  { label: "Not Pass", value: "Not Pass" },
  { label: "Finished", value: "Finished" },
];

const PAGE_SIZE = 5;

export default function CourseHistoryPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedCertCourse, setSelectedCertCourse] =
    useState<CourseHistoryItem | null>(null);
  const [downloadSuccess, setDownloadSuccess] = useState(false);

  // Filter courses based on search query, category, and status
  const filteredCourses = useMemo(() => {
    return MOCK_COURSE_HISTORY.filter((item) => {
      const matchSearch =
        searchQuery.trim() === "" ||
        item.courseName.toLowerCase().includes(searchQuery.toLowerCase().trim()) ||
        item.category.toLowerCase().includes(searchQuery.toLowerCase().trim()) ||
        item.trainer.toLowerCase().includes(searchQuery.toLowerCase().trim());

      const matchCategory =
        selectedCategory === "all" || item.category === selectedCategory;

      const matchStatus =
        selectedStatus === "all" || item.status === selectedStatus;

      return matchSearch && matchCategory && matchStatus;
    });
  }, [searchQuery, selectedCategory, selectedStatus]);

  const totalPages = Math.max(1, Math.ceil(filteredCourses.length / PAGE_SIZE));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedCourses = useMemo(() => {
    const start = (safeCurrentPage - 1) * PAGE_SIZE;
    return filteredCourses.slice(start, start + PAGE_SIZE);
  }, [filteredCourses, safeCurrentPage]);

  const handleDownloadCertificate = () => {
    setDownloadSuccess(true);
    setTimeout(() => {
      setDownloadSuccess(false);
    }, 2500);
  };

  return (
    <StudentPortalShell title="Course History">
      <div className="w-full pr-6 py-6 inline-flex flex-col justify-start items-start gap-6 font-sans">
        {/* Header Card */}
        <div className="self-stretch p-5 bg-white rounded-3xl outline outline-1 outline-offset-[-1px] outline-rose-50 inline-flex justify-between items-center shadow-xs">
          <div className="w-[671px] inline-flex flex-col justify-start items-start gap-1.5">
            <h1 className="self-stretch justify-start text-gray-600 text-3xl font-medium font-sans">
              Course History
            </h1>
            <p className="self-stretch justify-start text-zinc-950/60 text-sm font-normal font-sans">
              View all of your course history on this page. You can also download the
              certificates for completed courses.
            </p>
          </div>
        </div>

        {/* Main Content Card */}
        <div className="self-stretch p-5 bg-white rounded-3xl outline outline-1 outline-offset-[-1px] outline-rose-50 flex flex-col justify-start items-start gap-6 shadow-xs">
          {/* Filter Bar */}
          <div className="self-stretch flex flex-col md:flex-row md:items-center justify-between gap-4">
            {/* Search Input */}
            <Input
              label="Search Course"
              leftIcon="search"
              placeholder="Example: Data Analytics"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              containerClassName="w-60"
            />

            {/* Dropdowns */}
            <div className="flex items-center gap-4">
              <Dropdown
                label="Course Category"
                options={CATEGORY_OPTIONS}
                value={selectedCategory}
                onChange={(val) => {
                  setSelectedCategory(val);
                  setCurrentPage(1);
                }}
                containerClassName="w-44"
              />
              <Dropdown
                label="Status"
                options={STATUS_OPTIONS}
                value={selectedStatus}
                onChange={(val) => {
                  setSelectedStatus(val);
                  setCurrentPage(1);
                }}
                containerClassName="w-44"
              />
            </div>
          </div>

          {/* Table Container - matching MIS-frontend design */}
          {filteredCourses.length === 0 ? (
            <div className="w-full py-12 flex justify-center items-center">
              <EmptyState description="No Course History Found" />
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E9E9E9] self-stretch">
              <table className="w-full min-w-[950px] text-left text-sm font-sans">
                <thead className="border-b border-[#E9E9E9] bg-neutral-100 text-sm font-medium text-gray-600">
                  <tr>
                    <th className="px-3.5 py-3 text-xs font-medium uppercase tracking-wider text-gray-600">
                      COURSE & CATEGORY
                    </th>
                    <th className="px-3.5 py-3 text-xs font-medium uppercase tracking-wider text-gray-600">
                      TRAINER
                    </th>
                    <th className="px-3.5 py-3 text-xs font-medium uppercase tracking-wider text-gray-600">
                      DATE SESSION
                    </th>
                    <th className="px-3.5 py-3 text-xs font-medium uppercase tracking-wider text-gray-600">
                      TYPE
                    </th>
                    <th className="px-3.5 py-3 text-xs font-medium uppercase tracking-wider text-gray-600">
                      ATTENDANCE
                    </th>
                    <th className="px-3.5 py-3 text-xs font-medium uppercase tracking-wider text-gray-600">
                      STATUS
                    </th>
                    <th className="px-3.5 py-3 text-xs font-medium uppercase tracking-wider text-gray-600">
                      ACTION
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9E9E9]">
                  {paginatedCourses.map((course) => (
                    <tr
                      key={course.id}
                      className="transition-colors hover:bg-neutral-50/50"
                    >
                      {/* Course & Category */}
                      <td className="px-3.5 py-3 font-medium text-zinc-950/70">
                        <div className="text-sm font-medium text-zinc-950/80">
                          {course.courseName}
                        </div>
                        <div className="inline-flex items-center gap-1.5 mt-0.5">
                          <LordIcon
                            src="category"
                            size={14}
                            colors="primary:#de1641,secondary:#de1641"
                            className="shrink-0"
                          />
                          <span className="text-rose-600 text-xs font-medium">
                            {course.category}
                          </span>
                        </div>
                      </td>

                      {/* Trainer */}
                      <td className="px-3.5 py-3 font-medium text-sm text-zinc-950/70">
                        {course.trainer}
                      </td>

                      {/* Date Session */}
                      <td className="px-3.5 py-3 font-medium text-sm">
                        <div className="text-rose-600 text-xs font-medium">
                          {course.sessionCount} Sessions
                        </div>
                        <div className="text-zinc-950/60 text-xs font-medium whitespace-pre-line">
                          {course.sessionDates}
                        </div>
                      </td>

                      {/* Type */}
                      <td className="px-3.5 py-3">
                        <Badge variant="warning" showDot>
                          {course.type}
                        </Badge>
                      </td>

                      {/* Attendance */}
                      <td className="px-3.5 py-3 font-medium text-sm text-zinc-950/70">
                        {course.attendance}
                      </td>

                      {/* Status */}
                      <td className="px-3.5 py-3">
                        {course.status === "Running" && (
                          <Badge variant="info" showDot>
                            Running
                          </Badge>
                        )}
                        {course.status === "Not Pass" && (
                          <Badge variant="danger" showDot>
                            Not Pass
                          </Badge>
                        )}
                        {course.status === "Finished" && (
                          <Badge variant="success" showDot>
                            Finished
                          </Badge>
                        )}
                      </td>

                      {/* Action */}
                      <td className="whitespace-nowrap px-3.5 py-3">
                        {course.actionType === "none" && (
                          <span className="text-zinc-950/60 text-sm font-medium">
                            -
                          </span>
                        )}

                        {course.actionType === "waiting_evaluation" && (
                          <Link href="/evaluation-form">
                            <Button
                              variant="primary"
                              size="sm"
                              leftIcon="file-check"
                              className="cursor-pointer font-sans"
                            >
                              Make Evaluation
                            </Button>
                          </Link>
                        )}

                        {course.actionType === "certificate" && (
                          <Button
                            variant="ghost"
                            size="sm"
                            leftIcon="certificate"
                            className="outline outline-1 outline-offset-[-1px] outline-rose-50 !bg-neutral-50 !text-gray-600 hover:!bg-neutral-100 hover:outline-rose-300 font-sans cursor-pointer"
                            onClick={() => {
                              setSelectedCertCourse(course);
                              setDownloadSuccess(false);
                            }}
                          >
                            View Certificate
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination - Standard MIS Pagination component */}
          <div className="self-stretch">
            <Pagination
              page={safeCurrentPage}
              totalPages={totalPages}
              pageSize={PAGE_SIZE}
              totalItems={filteredCourses.length}
              onPageChange={setCurrentPage}
            />
          </div>
        </div>
      </div>

      {/* Certificate Modal */}
      <Modal
        open={Boolean(selectedCertCourse)}
        onClose={() => {
          setSelectedCertCourse(null);
          setDownloadSuccess(false);
        }}
        className="max-w-[720px] p-0 border-0 bg-transparent shadow-none"
      >
        <div className="w-[680px] p-6 bg-white rounded-3xl outline outline-1 outline-offset-[-1px] outline-rose-50 flex flex-col gap-6 font-sans">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-rose-50 pb-4">
            <div className="flex items-center gap-3">
              <LordIcon
                src="certificate"
                size={24}
                colors="primary:#de1641,secondary:#de1641"
              />
              <h3 className="text-rose-600 text-lg font-medium font-sans">
                Course Certificate
              </h3>
            </div>
            <IconButton
              label="Close"
              icon="cross"
              onClick={() => {
                setSelectedCertCourse(null);
                setDownloadSuccess(false);
              }}
            />
          </div>

          {/* Certificate Card Content */}
          <div className="relative p-8 rounded-2xl bg-gradient-to-br from-neutral-50 via-white to-rose-50/30 border-2 border-rose-200 shadow-inner flex flex-col items-center text-center gap-5 overflow-hidden font-sans">
            {/* Top decorative badge / seal */}
            <div className="size-16 rounded-full bg-radial-[at_50%_0%] from-red-400 to-rose-600 flex items-center justify-center text-white shadow-md">
              <LordIcon
                src="medal-ribbon"
                size={36}
                colors="primary:#ffffff,secondary:#ffffff"
              />
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-xs uppercase tracking-widest text-rose-600 font-semibold font-sans">
                ExecuTrain Learning Center
              </span>
              <h2 className="text-2xl font-bold text-gray-800 tracking-wide font-sans">
                CERTIFICATE OF COMPLETION
              </h2>
            </div>

            <p className="text-xs text-zinc-500 font-sans">
              This certificate is proudly awarded to:
            </p>

            <div className="px-6 py-2 border-b-2 border-rose-500 min-w-[280px]">
              <span className="text-xl font-bold text-gray-900 tracking-wide font-sans">
                Agus Pratama
              </span>
            </div>

            <p className="text-xs text-zinc-600 max-w-md font-sans">
              for successfully completing the specialized professional training in
            </p>

            <div className="flex flex-col gap-1 items-center">
              <span className="text-lg font-semibold text-rose-600 font-sans">
                {selectedCertCourse?.courseName || "Power BI Fundamental"}
              </span>
              <Badge variant="warning" showDot>
                {selectedCertCourse?.category || "Data & Analytics"}
              </Badge>
            </div>

            <div className="w-full grid grid-cols-2 gap-4 pt-4 border-t border-rose-100 text-left mt-2">
              <div className="flex flex-col gap-0.5">
                <span className="text-[11px] uppercase tracking-wider text-zinc-400 font-sans">
                  Trainer
                </span>
                <span className="text-xs font-semibold text-gray-700 font-sans">
                  {selectedCertCourse?.trainer || "Bagus Prasetyo"}
                </span>
                <span className="text-[10px] text-zinc-400 font-sans">
                  Certified Instructor
                </span>
              </div>
              <div className="flex flex-col gap-0.5 text-right">
                <span className="text-[11px] uppercase tracking-wider text-zinc-400 font-sans">
                  Certificate ID & Date
                </span>
                <span className="text-xs font-semibold text-gray-700 font-sans">
                  {selectedCertCourse?.certificateId || "CERT-MIS-2026-0825"}
                </span>
                <span className="text-[10px] text-zinc-400 font-sans">
                  Issued: {selectedCertCourse?.certificateDate || "25 Aug 2026"}
                </span>
              </div>
            </div>
          </div>

          {/* Download Notification if triggered */}
          {downloadSuccess && (
            <div className="p-3 bg-green-500/10 border border-green-500/30 rounded-xl flex items-center gap-2 text-green-700 text-xs font-sans">
              <LordIcon
                src="flat-check-circle"
                size={18}
                colors="primary:#16a34a,secondary:#16a34a"
              />
              <span>Certificate downloaded successfully as PDF!</span>
            </div>
          )}

          {/* Modal Actions */}
          <div className="flex justify-end items-center gap-3 pt-2">
            <Button
              variant="gray"
              onClick={() => {
                setSelectedCertCourse(null);
                setDownloadSuccess(false);
              }}
            >
              Close
            </Button>
            <Button
              variant="primary"
              leftIcon="download"
              onClick={handleDownloadCertificate}
            >
              Download PDF
            </Button>
          </div>
        </div>
      </Modal>
    </StudentPortalShell>
  );
}
