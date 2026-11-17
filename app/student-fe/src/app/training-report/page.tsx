"use client";

import { useState, useEffect, useMemo } from "react";
import { StudentPortalShell } from "@/components/student-portal-shell";
import { useStudentPortalAuth } from "@/providers/student-portal-auth-provider";
import { createApiClient } from "@mis/api-client";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { Checkbox } from "@mis/ui/checkbox";
import { Dropdown } from "@mis/ui/dropdown";
import { EmptyState } from "@mis/ui/empty-state";
import { IconButton } from "@mis/ui/icon-button";
import { LordIcon } from "@mis/ui/lord-icon";
import {
  generateTrainingReportPdf,
  downloadBlob,
} from "@/lib/report-generator";

const apiRequest = createApiClient(
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://api.localhost:4000",
);

export type DownloadLogItem = {
  id: string;
  reportName: string;
  createdDate: string;
  format: "PDF";
  trainingId?: string;
};

export type TrainingOption = {
  label: string;
  value: string;
  courseName: string;
  dateSession?: string;
  month: string;
};

// Default trainings for PT Hexindo Adiperkasa PIC.
// In August 2026, there are multiple trainings (Power BI & Python) that display distinct reports.
const DEFAULT_TRAINING_OPTIONS: TrainingOption[] = [
  {
    label: "Communication Fundamentals (24 - 28 Oct 2026)",
    value: "f1a2c3d4-0009-4000-8000-000000000001",
    courseName: "Communication Fundamentals",
    dateSession: "24 - 28 Oct 2026",
    month: "October 2026",
  },
  {
    label: "Advanced Data Analytics with Python (18 - 22 Aug 2026)",
    value: "CRS-PY-002",
    courseName: "Advanced Data Analytics with Python",
    dateSession: "18 - 22 Aug 2026",
    month: "August 2026",
  },
  {
    label: "Microsoft Power BI Data Analyst (1 - 5 Aug 2026)",
    value: "CRS-PBI-001",
    courseName: "Microsoft Power BI Data Analyst",
    dateSession: "1 - 5 Aug 2026",
    month: "August 2026",
  },
  {
    label: "Project Management Professional (15 - 19 Jul 2026)",
    value: "CRS-PMP-001",
    courseName: "Project Management Professional",
    dateSession: "15 - 19 Jul 2026",
    month: "July 2026",
  },
  {
    label: "SQL for Data Engineering (2 - 6 Jun 2026)",
    value: "CRS-SQL-001",
    courseName: "SQL for Data Engineering",
    dateSession: "2 - 6 Jun 2026",
    month: "June 2026",
  },
];

const MONTH_OPTIONS = [
  { label: "October 2026", value: "October 2026" },
  { label: "August 2026", value: "August 2026" },
  { label: "July 2026", value: "July 2026" },
  { label: "June 2026", value: "June 2026" },
  { label: "May 2026", value: "May 2026" },
  { label: "April 2026", value: "April 2026" },
  { label: "March 2026", value: "March 2026" },
  { label: "February 2026", value: "February 2026" },
  { label: "January 2026", value: "January 2026" },
  { label: "All Months", value: "ALL" },
] as const;

const INITIAL_LOGS: DownloadLogItem[] = [
  {
    id: "1",
    reportName: "Training Report | Communication Fundamentals (24 - 28 Oct 2026)",
    createdDate: "28 Oct 2026",
    format: "PDF",
    trainingId: "f1a2c3d4-0009-4000-8000-000000000001",
  },
  {
    id: "2",
    reportName: "Training Report | Advanced Data Analytics with Python (18 - 22 Aug 2026)",
    createdDate: "22 Aug 2026",
    format: "PDF",
    trainingId: "CRS-PY-002",
  },
  {
    id: "3",
    reportName: "Training Report | Microsoft Power BI Data Analyst (1 - 5 Aug 2026)",
    createdDate: "5 Aug 2026",
    format: "PDF",
    trainingId: "CRS-PBI-001",
  },
  {
    id: "4",
    reportName: "Training Report | Project Management Professional (15 - 19 Jul 2026)",
    createdDate: "19 Jul 2026",
    format: "PDF",
    trainingId: "CRS-PMP-001",
  },
  {
    id: "5",
    reportName: "Training Report | SQL for Data Engineering (2 - 6 Jun 2026)",
    createdDate: "6 Jun 2026",
    format: "PDF",
    trainingId: "CRS-SQL-001",
  },
];

export default function TrainingReportPage() {
  const { keycloak, activeRole } = useStudentPortalAuth();

  const [trainingOptions, setTrainingOptions] = useState<TrainingOption[]>(
    DEFAULT_TRAINING_OPTIONS,
  );
  const [selectedMonth, setSelectedMonth] = useState<string>("October 2026");
  const [selectedTrainingId, setSelectedTrainingId] = useState<string>(
    DEFAULT_TRAINING_OPTIONS[0].value,
  );
  const [downloadSuccess, setDownloadSuccess] = useState<string | null>(null);

  // Checkbox management based on the Trainer Department's Training Recap Report contents:
  // Clean names without "Attachment X" and without (...)
  const [reportBody, setReportBody] = useState({
    executiveSummary: true,
    prePostResults: true,
    courseOutline: true,
    attendanceList: true,
    individualEvaluation: true,
    classEvaluation: true,
  });

  const [logs, setLogs] = useState<DownloadLogItem[]>(INITIAL_LOGS);

  // Sync with live completed trainings for PIC if available
  useEffect(() => {
    if (activeRole !== "pic" || !keycloak?.token) return;
    let isMounted = true;
    async function loadTrainings() {
      try {
        await keycloak.updateToken(30);
        if (!keycloak.token) return;
        const result = await apiRequest<{
          accountName: string | null;
          items: Array<{
            id: string;
            courseName: string;
            sessions?: Array<{ startsAt: string }>;
          }>;
        }>("/api/v1/external/me/training-account", keycloak.token, "pic");

        if (isMounted && result?.items && result.items.length > 0) {
          const mapped: TrainingOption[] = result.items.map((item) => {
            const dateStr = item.sessions?.length
              ? item.sessions
                  .map((s) =>
                    new Date(s.startsAt).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    }),
                  )
                  .join(", ")
              : "";
            const monthStr = item.sessions?.length
              ? new Date(item.sessions[0].startsAt).toLocaleDateString(
                  "en-GB",
                  {
                    month: "long",
                    year: "numeric",
                    timeZone: "Asia/Jakarta",
                  },
                )
              : "October 2026";
            return {
              label: dateStr ? `${item.courseName} (${dateStr})` : item.courseName,
              value: item.id || item.courseName,
              courseName: item.courseName,
              dateSession: dateStr,
              month: monthStr,
            };
          });

          // Combine with default options to ensure comprehensive searchable list
          const combined = [
            ...mapped,
            ...DEFAULT_TRAINING_OPTIONS.filter(
              (def) => !mapped.some((m) => m.value === def.value),
            ),
          ];
          setTrainingOptions(combined);
        }
      } catch {
        // Fallback to DEFAULT_TRAINING_OPTIONS
      }
    }
    void loadTrainings();
    return () => {
      isMounted = false;
    };
  }, [activeRole, keycloak]);

  // Filter trainings by selected month
  const filteredTrainingOptions = useMemo(() => {
    if (selectedMonth === "ALL") return trainingOptions;
    return trainingOptions.filter((t) => t.month === selectedMonth);
  }, [trainingOptions, selectedMonth]);

  // Current selected training object
  const selectedTraining = useMemo(() => {
    return (
      filteredTrainingOptions.find((t) => t.value === selectedTrainingId) ||
      filteredTrainingOptions[0] ||
      trainingOptions[0]
    );
  }, [filteredTrainingOptions, selectedTrainingId, trainingOptions]);

  const handleMonthChange = (val: string | null) => {
    const nextMonth = val ?? "ALL";
    setSelectedMonth(nextMonth);
    const filtered =
      nextMonth === "ALL"
        ? trainingOptions
        : trainingOptions.filter((t) => t.month === nextMonth);
    if (filtered.length > 0) {
      setSelectedTrainingId(filtered[0].value);
    } else {
      setSelectedTrainingId("");
    }
  };

  const isAllChecked = useMemo(() => {
    return Object.values(reportBody).every(Boolean);
  }, [reportBody]);

  const handleToggleAll = () => {
    const nextState = !isAllChecked;
    setReportBody({
      executiveSummary: nextState,
      prePostResults: nextState,
      courseOutline: nextState,
      attendanceList: nextState,
      individualEvaluation: nextState,
      classEvaluation: nextState,
    });
  };

  const triggerDownload = async () => {
    if (!selectedTraining) {
      setDownloadSuccess("Please select a training to download the report.");
      setTimeout(() => setDownloadSuccess(null), 3500);
      return;
    }

    const selectedCount = Object.values(reportBody).filter(Boolean).length;
    if (selectedCount === 0) {
      setDownloadSuccess("Please select at least one report section to include.");
      setTimeout(() => setDownloadSuccess(null), 3500);
      return;
    }

    const cleanCourseName = selectedTraining.courseName.replace(
      /[^a-zA-Z0-9_-]/g,
      "_",
    );

    const activeSectionsList = Object.entries(reportBody)
      .filter(([_, v]) => v)
      .map(([k]) => k)
      .join(",");

    const apiBaseUrl =
      process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://api.localhost:4000";

    try {
      if (keycloak) {
        await keycloak.updateToken(30).catch(() => {});
      }
      const token = keycloak?.token;

      let downloaded = false;
      // Attempt authentic backend PDF download using actual database records
      if (token && selectedTraining.value) {
        try {
          const res = await fetch(
            `${apiBaseUrl}/api/v1/internal/trainers/me/trainings/${selectedTraining.value}/recap-pdf?lang=en&sections=${activeSectionsList}`,
            {
              headers: {
                Authorization: `Bearer ${token}`,
                "X-Active-Role": activeRole ?? "pic",
              },
            },
          );
          if (res.ok) {
            const blob = await res.blob();
            if (blob.size > 500) {
              downloadBlob(blob, `Training_Report_${cleanCourseName}.pdf`);
              downloaded = true;
            }
          }
        } catch (e) {
          console.warn("Backend recap PDF fetch failed, using fallback:", e);
        }
      }

      // Reliable fallback if offline or mock training
      if (!downloaded) {
        const reportData = {
          courseName: selectedTraining.courseName,
          dateSession: selectedTraining.dateSession,
          month: selectedTraining.month,
          accountName: "PT Hexindo Adiperkasa",
          sections: reportBody,
        };
        const blob = generateTrainingReportPdf(reportData);
        downloadBlob(blob, `Training_Report_${cleanCourseName}.pdf`);
      }

      const newItem: DownloadLogItem = {
        id: Date.now().toString(),
        reportName: `Training Report | ${selectedTraining.label}`,
        createdDate: new Date().toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
          year: "numeric",
        }),
        format: "PDF",
        trainingId: selectedTraining.value,
      };
      setLogs((prev) => [newItem, ...prev]);
      setDownloadSuccess(
        `Generated and downloaded PDF report for ${selectedTraining.courseName} (${selectedCount} sections included) successfully!`,
      );
      setTimeout(() => {
        setDownloadSuccess(null);
      }, 4500);
    } catch (err) {
      console.error("Download error:", err);
      setDownloadSuccess("Download failed. Please try again.");
      setTimeout(() => {
        setDownloadSuccess(null);
      }, 4500);
    }
  };

  const handleDownloadLogItem = async (item: DownloadLogItem) => {
    const cleanCourseName = item.reportName.replace(/[^a-zA-Z0-9_-]/g, "_");
    const rawCourseName = item.reportName.replace(
      /^Training Report\s*\|\s*/i,
      "",
    );

    const apiBaseUrl =
      process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://api.localhost:4000";

    const targetTrainingId =
      item.trainingId ||
      trainingOptions.find((t) => item.reportName.includes(t.courseName))?.value;

    const activeSectionsList = Object.entries(reportBody)
      .filter(([_, v]) => v)
      .map(([k]) => k)
      .join(",");

    try {
      if (keycloak) {
        await keycloak.updateToken(30).catch(() => {});
      }
      const token = keycloak?.token;

      let downloaded = false;
      if (token && targetTrainingId) {
        try {
          const res = await fetch(
            `${apiBaseUrl}/api/v1/internal/trainers/me/trainings/${targetTrainingId}/recap-pdf?lang=en&sections=${activeSectionsList}`,
            {
              headers: {
                Authorization: `Bearer ${token}`,
                "X-Active-Role": activeRole ?? "pic",
              },
            },
          );
          if (res.ok) {
            const blob = await res.blob();
            if (blob.size > 500) {
              downloadBlob(blob, `${cleanCourseName}.pdf`);
              downloaded = true;
            }
          }
        } catch (e) {
          console.warn("Backend recap PDF re-download failed:", e);
        }
      }

      if (!downloaded) {
        const reportData = {
          courseName: rawCourseName,
          accountName: "PT Hexindo Adiperkasa",
          sections: reportBody,
        };
        const blob = generateTrainingReportPdf(reportData);
        downloadBlob(blob, `${cleanCourseName}.pdf`);
      }

      setDownloadSuccess(
        `Re-downloaded ${item.reportName} (PDF) successfully!`,
      );
      setTimeout(() => {
        setDownloadSuccess(null);
      }, 3000);
    } catch (err) {
      console.error("Re-download error:", err);
    }
  };

  return (
    <StudentPortalShell title="Training Report">
      <div className="flex w-full flex-col items-start justify-start gap-6 font-sans">
        {/* 1. Header Box */}
        <div className="w-full p-5 bg-white rounded-3xl border border-rose-50 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shadow-xs">
          <div className="flex flex-col justify-start items-start gap-1.5">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-gray-600 text-3xl font-medium font-sans">
                Training Report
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
              Create and download training reports for your internal management based on completed trainings.
            </p>
          </div>
        </div>

        {/* Success Alert Banner */}
        {downloadSuccess && (
          <div className="w-full p-4 bg-green-500/10 border border-green-500 rounded-2xl flex items-center gap-3 transition-all">
            <LordIcon
              src="check-circle"
              size={20}
              colors="primary:#22c55e,secondary:#22c55e"
            />
            <span className="text-green-700 text-sm font-medium font-sans">
              {downloadSuccess}
            </span>
          </div>
        )}

        {/* 2. Main Content: 2-Column Side by Side Layout */}
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Download Report Configuration */}
          <div className="lg:col-span-6 xl:col-span-6 w-full p-5 bg-white rounded-3xl border border-rose-50 flex flex-col justify-start items-start gap-6 shadow-xs">
            {/* Card Title */}
            <div className="w-full flex items-center gap-3 pb-1 border-b border-rose-50">
              <LordIcon
                src="file-text"
                size={20}
                colors="primary:#4b5563,secondary:#9ca3af"
              />
              <h2 className="flex-1 text-gray-600 text-base font-medium font-sans">
                Download Report
              </h2>
            </div>

            {/* Month Dropdown (Left) and Training Dropdown (Right, Searchable) */}
            <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Left: Month selection */}
              <div className="w-full">
                <Dropdown
                  label="Month"
                  placeholder="Select Month"
                  value={selectedMonth}
                  options={MONTH_OPTIONS}
                  onChange={(val) => handleMonthChange(val)}
                />
              </div>

              {/* Right: Training selection (filtered by selected Month and searchable) */}
              <div className="w-full">
                <Dropdown
                  label="Training"
                  placeholder={
                    filteredTrainingOptions.length === 0
                      ? "No trainings in this month"
                      : "Select Training"
                  }
                  searchable
                  searchPlaceholder="Search training..."
                  value={selectedTrainingId}
                  options={filteredTrainingOptions}
                  onChange={(val) => {
                    if (val) setSelectedTrainingId(val);
                  }}
                />
              </div>
            </div>

            {/* Report Body Checkbox Management: Clean names, no "Attachment X" and no () */}
            <div className="w-full flex flex-col justify-start items-start gap-3">
              <div className="w-full flex items-center justify-between">
                <label className="text-gray-600 text-sm font-medium font-sans">
                  Report Body:
                </label>
                <button
                  type="button"
                  onClick={handleToggleAll}
                  className="text-xs text-rose-600 hover:text-rose-700 font-medium font-sans cursor-pointer transition-colors"
                >
                  {isAllChecked ? "Deselect All" : "Select All"}
                </button>
              </div>

              <div className="flex flex-col gap-3 w-full">
                <Checkbox
                  id="chk-exec-summary"
                  label="Executive Summary"
                  checked={reportBody.executiveSummary}
                  onChange={(checked) =>
                    setReportBody((prev) => ({
                      ...prev,
                      executiveSummary: checked,
                    }))
                  }
                />
                <Checkbox
                  id="chk-pre-post"
                  label="Pre & Post Test Results"
                  checked={reportBody.prePostResults}
                  onChange={(checked) =>
                    setReportBody((prev) => ({
                      ...prev,
                      prePostResults: checked,
                    }))
                  }
                />
                <Checkbox
                  id="chk-course-outline"
                  label="Course Outline & Agenda"
                  checked={reportBody.courseOutline}
                  onChange={(checked) =>
                    setReportBody((prev) => ({
                      ...prev,
                      courseOutline: checked,
                    }))
                  }
                />
                <Checkbox
                  id="chk-attendance-list"
                  label="Participant Attendance List"
                  checked={reportBody.attendanceList}
                  onChange={(checked) =>
                    setReportBody((prev) => ({
                      ...prev,
                      attendanceList: checked,
                    }))
                  }
                />
                <Checkbox
                  id="chk-individual-eval"
                  label="Participant Training Evaluation"
                  checked={reportBody.individualEvaluation}
                  onChange={(checked) =>
                    setReportBody((prev) => ({
                      ...prev,
                      individualEvaluation: checked,
                    }))
                  }
                />
                <Checkbox
                  id="chk-class-eval"
                  label="Class Evaluation"
                  checked={reportBody.classEvaluation}
                  onChange={(checked) =>
                    setReportBody((prev) => ({
                      ...prev,
                      classEvaluation: checked,
                    }))
                  }
                />
              </div>
            </div>

            {/* Divider */}
            <div className="w-full border-t border-rose-50 pt-2" />

            {/* Action Button: Download PDF */}
            <div className="w-full flex items-center">
              <Button
                variant="primary"
                leftIcon="download"
                fullWidth
                onClick={triggerDownload}
              >
                Download PDF
              </Button>
            </div>
          </div>

          {/* Right Column: Download Log */}
          <div className="lg:col-span-6 xl:col-span-6 w-full p-5 bg-white rounded-3xl border border-rose-50 flex flex-col justify-start items-start gap-6 shadow-xs">
            {/* Card Title */}
            <div className="w-full flex items-center gap-3 pb-1 border-b border-rose-50">
              <LordIcon
                src="clock"
                size={20}
                colors="primary:#4b5563,secondary:#9ca3af"
              />
              <h2 className="flex-1 text-gray-600 text-base font-medium font-sans">
                Download Log
              </h2>
            </div>

            {/* Log Table */}
            <div className="w-full overflow-x-auto">
              {logs.length === 0 ? (
                <div className="py-12 w-full">
                  <EmptyState
                    description="No download log history found."
                    size="sm"
                  />
                </div>
              ) : (
                <div className="min-w-[400px] flex flex-col gap-1">
                  {/* Table Header */}
                  <div className="grid grid-cols-[1.8fr_1fr_1fr] items-center p-3 bg-neutral-100 rounded-xl border border-rose-50 text-gray-600 text-sm font-medium font-sans">
                    <div>REPORT</div>
                    <div>CREATED</div>
                    <div>FORMAT</div>
                  </div>

                  {/* Table Rows */}
                  <div className="flex flex-col">
                    {logs.map((item) => (
                      <div
                        key={item.id}
                        className="grid grid-cols-[1.8fr_1fr_1fr] items-center px-3 py-3 border-b border-rose-50 hover:bg-neutral-50/80 transition-colors"
                      >
                        {/* Report Name */}
                        <div className="text-zinc-950/60 text-sm font-normal font-sans pr-2">
                          {item.reportName}
                        </div>

                        {/* Created Date */}
                        <div className="text-zinc-950/60 text-sm font-medium font-sans">
                          {item.createdDate}
                        </div>

                        {/* Format & Download Action */}
                        <div className="flex items-center gap-3">
                          <span className="text-zinc-950/60 text-sm font-medium font-sans">
                            {item.format}
                          </span>
                          <IconButton
                            icon="download"
                            label={`Download ${item.format}`}
                            size="sm"
                            className="bg-neutral-50 border border-rose-50 hover:bg-rose-50 hover:text-rose-600 rounded-[100px] size-8 flex items-center justify-center cursor-pointer"
                            onClick={() => handleDownloadLogItem(item)}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </StudentPortalShell>
  );
}
