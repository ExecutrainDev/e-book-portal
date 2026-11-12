"use client";

import { useState } from "react";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { IconButton } from "@mis/ui/icon-button";
import { LordIcon } from "@mis/ui/lord-icon";
import { Modal } from "@mis/ui/modal";
import { StudentPortalShell } from "@/components/student-portal-shell";

export type CoursewareItem = {
  id: string;
  courseName: string;
  category: string;
  status: "Not Started" | "In Progress" | "Completed";
  progress: number;
  totalPages: number;
  moduleTitle: string;
};

// Mock data reduced to only 1 course item as requested
const MOCK_COURSEWARE: CoursewareItem[] = [
  {
    id: "cw-1",
    courseName: "Power BI Fundamental",
    category: "Data & Analytics",
    status: "Not Started",
    progress: 0,
    totalPages: 24,
    moduleTitle: "Power BI Fundamental: From Raw Data to Executive Dashboards",
  },
];

export default function ECoursewarePage() {
  const [selectedCourse, setSelectedCourse] = useState<CoursewareItem | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoomLevel, setZoomLevel] = useState(100);
  const [isExpanded, setIsExpanded] = useState(false);

  const handleOpenModule = (course: CoursewareItem) => {
    setSelectedCourse(course);
    setCurrentPage(1);
    setZoomLevel(100);
    setIsExpanded(false);
  };

  return (
    <StudentPortalShell title="E-Courseware">
      <div className="w-full pr-6 py-6 inline-flex flex-col justify-start items-start gap-6 font-sans">
        {/* Header Card */}
        <div className="self-stretch p-5 bg-white rounded-3xl outline outline-1 outline-offset-[-1px] outline-rose-50 inline-flex justify-between items-center shadow-xs">
          <div className="w-[671px] inline-flex flex-col justify-start items-start gap-1.5">
            <h1 className="self-stretch justify-start text-gray-600 text-3xl font-medium font-sans">
              E-Courseware
            </h1>
            <p className="self-stretch justify-start text-zinc-950/60 text-sm font-normal font-sans">
              The self-paced module catalog is available for related courses taken and is
              free for all registered participants.
            </p>
          </div>
        </div>

        {/* Modules Grid - 1 item */}
        <div className="w-full max-w-[1094px] flex flex-wrap gap-6">
          {MOCK_COURSEWARE.map((course) => (
            <div
              key={course.id}
              className="w-80 p-5 bg-white rounded-3xl outline outline-1 outline-offset-[-1px] outline-rose-50 flex flex-col justify-start items-end gap-3 shadow-xs hover:shadow-md transition-shadow"
            >
              <div className="self-stretch inline-flex justify-start items-start gap-0.5">
                <div className="flex-1 inline-flex flex-col justify-start items-start gap-0.5">
                  <h2 className="self-stretch justify-start text-gray-600 text-base font-medium font-sans">
                    {course.courseName}
                  </h2>
                  <span className="self-stretch justify-start text-rose-600 text-sm font-normal font-sans">
                    {course.category}
                  </span>
                </div>
                <div>
                  <Badge variant="danger" showDot>
                    {course.status}
                  </Badge>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="self-stretch h-2 relative bg-gray-200 rounded-xl overflow-hidden">
                <div
                  className="h-full rounded-xl bg-radial-[at_50%_0%] from-red-400 to-rose-600 transition-all duration-300"
                  style={{ width: `${course.progress}%` }}
                />
              </div>

              {/* View Module CTA Button */}
              <Button
                variant="primary"
                size="sm"
                fullWidth
                leftIcon="file-text"
                className="cursor-pointer font-sans"
                onClick={() => handleOpenModule(course)}
              >
                View Module
              </Button>
            </div>
          ))}
        </div>
      </div>

      {/* View Module & PDF Viewer Modal - styled matching MIS-frontend */}
      <Modal
        open={Boolean(selectedCourse)}
        onClose={() => setSelectedCourse(null)}
        className={`w-full transition-all duration-200 p-5 bg-white rounded-3xl border border-rose-50 shadow-2xl flex flex-col gap-4 font-sans ${
          isExpanded
            ? "max-w-6xl h-[94vh]"
            : "max-w-4xl max-h-[90vh] h-[780px]"
        }`}
      >
        {/* Modal Header */}
        <header className="flex items-center justify-between shrink-0 border-b border-rose-50 pb-3">
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-medium text-gray-600 font-sans">
              View Module
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {/* Expand / Minimize toggle button */}
            <button
              type="button"
              onClick={() => setIsExpanded(!isExpanded)}
              className="p-1.5 rounded-full hover:bg-neutral-100 text-gray-500 hover:text-gray-800 transition-colors cursor-pointer"
              title={isExpanded ? "Collapse View" : "Expand Full View"}
              aria-label={isExpanded ? "Collapse View" : "Expand Full View"}
            >
              <LordIcon
                src={isExpanded ? "chevron-down" : "eye"}
                size={18}
                colors="primary:#4b5563,secondary:#4b5563"
              />
            </button>
            <IconButton
              label="Close"
              icon="cross"
              size="sm"
              onClick={() => setSelectedCourse(null)}
            />
          </div>
        </header>

        {/* Course Info Banner */}
        <div className="self-stretch p-3 bg-neutral-50 rounded-xl outline outline-1 outline-offset-[-1px] outline-rose-50 flex items-center gap-3 shrink-0">
          <div className="size-10 rounded-full bg-radial-[at_50%_0%] from-red-400 to-orange-600 flex items-center justify-center text-white shrink-0 shadow-xs">
            <LordIcon
              src="file-text"
              size={20}
              colors="primary:#ffffff,secondary:#ffffff"
            />
          </div>
          <div className="flex-1 inline-flex flex-col justify-center items-start gap-0.5">
            <div className="self-stretch justify-start text-gray-700 text-base font-medium font-sans">
              {selectedCourse?.courseName}
            </div>
            <div className="self-stretch justify-start text-zinc-950/60 text-sm font-normal font-sans">
              {selectedCourse?.category} • {selectedCourse?.totalPages} Pages Handbook
            </div>
          </div>
        </div>

        {/* PDF Reader Toolbar */}
        <div className="flex items-center justify-between px-3 py-1.5 bg-neutral-100 rounded-lg text-xs text-gray-600 border border-neutral-200 shrink-0">
          {/* Page Controls */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="size-7 rounded flex items-center justify-center hover:bg-neutral-200 disabled:opacity-40 cursor-pointer"
              title="Previous Page"
            >
              <LordIcon src="chevron-left" size={14} colors="primary:#4b5563" />
            </button>
            <span className="font-medium font-sans">
              Page {currentPage} of {selectedCourse?.totalPages ?? 24}
            </span>
            <button
              type="button"
              disabled={currentPage >= (selectedCourse?.totalPages ?? 24)}
              onClick={() =>
                setCurrentPage((p) =>
                  Math.min(selectedCourse?.totalPages ?? 24, p + 1)
                )
              }
              className="size-7 rounded flex items-center justify-center hover:bg-neutral-200 disabled:opacity-40 cursor-pointer"
              title="Next Page"
            >
              <LordIcon src="chevron-right" size={14} colors="primary:#4b5563" />
            </button>
          </div>

          {/* Zoom Controls */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setZoomLevel((z) => Math.max(75, z - 15))}
              className="size-7 rounded flex items-center justify-center hover:bg-neutral-200 font-bold cursor-pointer"
              title="Zoom Out"
            >
              -
            </button>
            <span className="font-mono text-zinc-600">{zoomLevel}%</span>
            <button
              type="button"
              onClick={() => setZoomLevel((z) => Math.min(130, z + 15))}
              className="size-7 rounded flex items-center justify-center hover:bg-neutral-200 font-bold cursor-pointer"
              title="Zoom In"
            >
              +
            </button>
          </div>

          {/* Read-Only Badge */}
          <div className="text-[11px] text-zinc-500 font-medium px-2 py-0.5 bg-white rounded border border-neutral-200">
            Protected View (Read Only)
          </div>
        </div>

        {/* PDF Viewport Canvas Area - maximized height, no bottom close button */}
        <div className="w-full flex-1 relative bg-neutral-600 rounded-xl overflow-y-auto overflow-x-hidden flex justify-center p-6 shadow-inner border border-neutral-700">
          {/* Scaled PDF Paper Sheet */}
          <div
            className="w-[560px] min-h-[580px] bg-white rounded-sm shadow-2xl p-8 flex flex-col justify-between text-left transition-transform origin-top duration-150"
            style={{ transform: `scale(${zoomLevel / 100})` }}
          >
            {/* Document Page Header */}
            <div className="flex flex-col gap-4 border-b border-rose-100 pb-4">
              <div className="flex items-center justify-between">
                <span className="text-[10px] tracking-widest text-rose-600 font-bold uppercase">
                  ExecuTrain Courseware Module
                </span>
                <span className="text-[10px] text-zinc-400 font-mono">
                  CONFIDENTIAL • READ ONLY
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <h3 className="text-xl font-bold text-gray-900 leading-snug font-sans">
                  {selectedCourse?.moduleTitle}
                </h3>
                <span className="text-xs font-semibold text-rose-600 font-sans">
                  Domain: {selectedCourse?.category}
                </span>
              </div>
            </div>

            {/* Document Page Body Content */}
            <div className="flex flex-col gap-3 py-4 text-xs text-zinc-700 leading-relaxed font-sans">
              <p className="font-semibold text-gray-800">
                Chapter {currentPage}: Foundational Concepts & Hands-on Architecture
              </p>
              <p className="text-zinc-600">
                This official training module provides structured theory, step-by-step
                demonstrations, and hands-on lab exercises curated by certified ExecuTrain
                instructors.
              </p>

              <div className="p-3 bg-neutral-50 rounded-lg border border-neutral-200 flex flex-col gap-1.5 my-1">
                <span className="font-semibold text-gray-800 text-[11px]">
                  Core Learning Objectives:
                </span>
                <ul className="list-disc list-inside space-y-1 text-zinc-600 text-[11px]">
                  <li>Master essential data transformation pipelines and modeling.</li>
                  <li>Implement enterprise design patterns and industry best practices.</li>
                  <li>Solve real-world business case scenarios with hands-on labs.</li>
                </ul>
              </div>

              <p className="text-zinc-600">
                Review each lesson carefully and follow along with the instructor during
                scheduled sessions. This material is copyrighted and restricted to
                registered students.
              </p>
            </div>

            {/* Document Page Footer */}
            <div className="flex items-center justify-between border-t border-zinc-100 pt-3 text-[10px] text-zinc-400">
              <span>ExecuTrain Professional Education</span>
              <span>
                Page {currentPage} of {selectedCourse?.totalPages}
              </span>
            </div>
          </div>
        </div>
      </Modal>
    </StudentPortalShell>
  );
}
