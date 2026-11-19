"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ROLES } from "@mis/shared-types";
import { createApiClient } from "@mis/api-client";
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
import { useStudentPortalAuth } from "@/providers/student-portal-auth-provider";

const apiRequest = createApiClient(process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://api.localhost:4000");

export type CourseHistoryItem = {
  id: string;
  courseName: string;
  category: string;
  trainer: string;
  sessionCount: number;
  sessionDates: string;
  type: "Public" | "In-House";
  attendance: string;
  trainingHours: number | null;
  status: "Running" | "Not Pass" | "Finished";
  actionType: "none" | "certificate" | "evaluation";
  certificateId?: string;
  certificateSerialNumber?: string;
  certificateDate?: string;
};

type CourseHistoryResponse = {
  items: Array<{
    id: string;
    courseName: string;
    category: string;
    trainer: string;
    sessionCount: number;
    sessionDates: string;
    type: "Public" | "In-House";
    attendance: string;
    trainingHours: number | null;
    status: CourseHistoryItem["status"];
    evaluationSubmitted: boolean;
    certificate: { id: string; serialNumber: string; date: string | null } | null;
  }>;
};

type CertificateDocument = { fileName: string; url: string };

const STATUS_OPTIONS = [
  { label: "All Status", value: "all" },
  { label: "Running", value: "Running" },
  { label: "Not Pass", value: "Not Pass" },
  { label: "Finished", value: "Finished" },
];

const PAGE_SIZE = 5;

export default function CourseHistoryPage() {
  const router = useRouter();
  const { keycloak, activeRole } = useStudentPortalAuth();
  const [courses, setCourses] = useState<CourseHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedCertCourse, setSelectedCertCourse] =
    useState<CourseHistoryItem | null>(null);
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [certificateDocument, setCertificateDocument] = useState<CertificateDocument | null>(null);
  const [certificateLoading, setCertificateLoading] = useState(false);
  const [certificateError, setCertificateError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const loadHistory = async () => {
      if (!keycloak.token || activeRole !== ROLES.STUDENT) {
        setLoading(false);
        return;
      }
      try {
        await keycloak.updateToken(30);
        const response = await apiRequest<CourseHistoryResponse>(
          "/api/v1/internal/course-history/me",
          keycloak.token!,
          activeRole,
        );
        if (!cancelled) {
          setCourses(response.items.map((item) => ({
            id: item.id,
            courseName: item.courseName,
            category: item.category,
            trainer: item.trainer,
            sessionCount: item.sessionCount,
            sessionDates: item.sessionDates,
            type: item.type,
            attendance: item.attendance,
            trainingHours: item.trainingHours,
            status: item.status,
            actionType: item.status === "Finished" && !item.evaluationSubmitted
              ? "evaluation"
              : item.certificate ? "certificate" : "none",
            certificateId: item.certificate?.id,
            certificateSerialNumber: item.certificate?.serialNumber,
            certificateDate: item.certificate?.date ?? undefined,
          })));
          setLoadError("");
        }
      } catch (error) {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : "Unable to load course history.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void loadHistory();
    return () => { cancelled = true; };
  }, [activeRole, keycloak, keycloak.token]);

  useEffect(() => () => {
    if (certificateDocument?.url) URL.revokeObjectURL(certificateDocument.url);
  }, [certificateDocument?.url]);

  const categoryOptions = useMemo(() => [
    { label: "All Category", value: "all" },
    ...[...new Set(courses.map((course) => course.category).filter((category) => category && category !== "-"))]
      .sort((a, b) => a.localeCompare(b))
      .map((category) => ({ label: category, value: category })),
  ], [courses]);

  // Filter courses based on search query, category, and status
  const filteredCourses = useMemo(() => {
    return courses.filter((item) => {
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
  }, [courses, searchQuery, selectedCategory, selectedStatus]);

  const totalPages = Math.max(1, Math.ceil(filteredCourses.length / PAGE_SIZE));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedCourses = useMemo(() => {
    const start = (safeCurrentPage - 1) * PAGE_SIZE;
    return filteredCourses.slice(start, start + PAGE_SIZE);
  }, [filteredCourses, safeCurrentPage]);

  const handleViewCertificate = async (course: CourseHistoryItem) => {
    if (!course.certificateId || !keycloak.token || !activeRole) return;
    setSelectedCertCourse(course);
    setCertificateDocument(null);
    setCertificateError("");
    setDownloadSuccess(false);
    setCertificateLoading(true);
    try {
      await keycloak.updateToken(30);
      const document = await apiRequest<{ fileName: string; contentBase64: string }>(
        `/api/v1/internal/certificates/me/${course.certificateId}/document`,
        keycloak.token!,
        activeRole,
      );
      const bytes = Uint8Array.from(atob(document.contentBase64), (character) => character.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
      setCertificateDocument({ fileName: document.fileName, url });
    } catch (error) {
      setCertificateError(error instanceof Error ? error.message : "Unable to load certificate.");
    } finally {
      setCertificateLoading(false);
    }
  };

  const closeCertificate = () => {
    setSelectedCertCourse(null);
    setCertificateDocument(null);
    setCertificateError("");
    setDownloadSuccess(false);
  };

  const handleDownloadCertificate = () => {
    if (!certificateDocument) return;
    const link = document.createElement("a");
    link.href = certificateDocument.url;
    link.download = certificateDocument.fileName;
    link.click();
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
                options={categoryOptions}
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
          {loading ? (
            <div className="w-full py-12 text-center text-sm text-zinc-950/60">Loading course history...</div>
          ) : loadError ? (
            <div className="w-full py-12 text-center text-sm text-rose-600" role="alert">{loadError}</div>
          ) : filteredCourses.length === 0 ? (
            <div className="w-full py-12 flex justify-center items-center">
              <EmptyState description="No Course History Found" />
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E9E9E9] self-stretch">
              <table className="w-full min-w-[1050px] text-left text-sm font-sans">
                <thead className="border-b border-[#E9E9E9] bg-neutral-100 text-sm font-normal text-zinc-950/60">
                  <tr>
                    <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">
                      COURSE & CATEGORY
                    </th>
                    <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">
                      TRAINER
                    </th>
                    <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">
                      DATE SESSION
                    </th>
                    <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">
                      TYPE
                    </th>
                    <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">
                      ATTENDANCE
                    </th>
                    <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">
                      TRAINING HOURS
                    </th>
                    <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">
                      STATUS
                    </th>
                    <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">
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

                      {/* Course duration from the Course master */}
                      <td className="px-3.5 py-3 font-medium text-sm text-zinc-950/70">
                        {course.trainingHours === null ? "-" : `${Number.isInteger(course.trainingHours) ? course.trainingHours : course.trainingHours.toFixed(1)} Hours`}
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

                        {course.actionType === "certificate" && (
                          <Button
                            variant="ghost"
                            size="sm"
                            leftIcon="certificate"
                            className="outline outline-1 outline-offset-[-1px] outline-rose-50 !bg-neutral-50 !text-gray-600 hover:!bg-neutral-100 hover:outline-rose-300 font-sans cursor-pointer"
                            onClick={() => void handleViewCertificate(course)}
                          >
                            View Certificate
                          </Button>
                        )}

                        {course.actionType === "evaluation" && (
                          <Button
                            variant="ghost"
                            size="sm"
                            leftIcon="file-check"
                            className="outline outline-1 outline-offset-[-1px] outline-rose-50 !bg-neutral-50 !text-gray-600 hover:!bg-neutral-100 hover:outline-rose-300 font-sans cursor-pointer"
                            onClick={() => router.push(`/evaluation-form?trainingId=${encodeURIComponent(course.id)}`)}
                          >
                            Waiting for Evaluation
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
        onClose={closeCertificate}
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
              onClick={closeCertificate}
            />
          </div>

          <div className="rounded-2xl border border-rose-100 bg-neutral-50 p-4">
            <div className="mb-3 flex items-center justify-between gap-4 text-sm">
              <div className="flex flex-col">
                <span className="font-medium text-gray-700">{selectedCertCourse?.courseName}</span>
                <span className="text-xs text-zinc-500">{selectedCertCourse?.certificateSerialNumber}</span>
              </div>
              <span className="text-zinc-500">{selectedCertCourse?.certificateDate ? `Issued ${new Date(selectedCertCourse.certificateDate).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" })}` : ""}</span>
            </div>
            {certificateLoading && <div className="flex h-[455px] items-center justify-center text-sm text-zinc-500">Loading certificate...</div>}
            {certificateError && <div className="flex h-[455px] items-center justify-center text-sm text-rose-600" role="alert">{certificateError}</div>}
            {certificateDocument && <iframe title="Course certificate preview" src={certificateDocument.url} className="h-[455px] w-full rounded-lg border border-gray-200 bg-white" />}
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
              onClick={closeCertificate}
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
