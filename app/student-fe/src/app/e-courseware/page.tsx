"use client";

import { useEffect, useState } from "react";
import { ROLES } from "@mis/shared-types";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { IconButton } from "@mis/ui/icon-button";
import { LordIcon } from "@mis/ui/lord-icon";
import { Modal } from "@mis/ui/modal";
import { createApiClient } from "@mis/api-client";
import { useStudentPortalAuth } from "@/providers/student-portal-auth-provider";
import { StudentPortalShell } from "@/components/student-portal-shell";

const apiRequest = createApiClient(
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000"
);

export type PracticeFile = {
  id: string;
  fileName: string;
  downloadUrl: string;
  sharedAt: string | null;
};

export type CoursewareItem = {
  id: string;
  courseName: string;
  category: string;
  status: "In Progress" | "Completed" | "Locked";
  isShared: boolean;
  sharedBy: string;
  trainerName?: string;
  progress: number;
  totalPages: number;
  moduleTitle: string;
  description: string;
  remoteLabUrl?: string | null;
  files: PracticeFile[];
};

  export type ModulePageData = {
    title: string;
    subtitle: string;
    bullets: string[];
    summary: string;
    codeSnippet?: string;
  };

  const COMMUNICATION_MODULE_PAGES: Record<number, ModulePageData> = {
    1: {
      title: "Chapter 1: Foundations of Corporate & Executive Communication",
      subtitle: "Active Listening, Structural Framing & Audience Empathy",
      summary:
      "Effective professional communication is the cornerstone of organizational success. In this chapter, we explore how message framing, active listening, and clear structured delivery ensure executive alignment across cross-functional teams.",
      bullets: [
      "The 7 Cs of Business Communication: Clarity, Conciseness, Concreteness, Correctness, Consideration, Completeness, Courtesy.",
      "Pyramid Principle: Lead with the recommendation, supported by structured MECE arguments.",
      "Navigating diverse communication styles in modern hybrid enterprise workplaces.",
    ],
  },
2: {
  title: "Chapter 2: High-Impact Presentations & Storytelling",
    subtitle: "Data-Driven Narratives, Executive Pitching & Visual Persuasion",
      summary:
  "Turning complex technical and analytical insights into persuasive business stories. Learn how to structure executive slide decks, capture executive attention in the first 60 seconds, and handle Q&A gracefully.",
    bullets: [
      "Structuring presentation story arcs: Hook, Context, Conflict, Resolution, Call to Action.",
      "Designing clean, non-cluttered slides following visual hierarchy rules.",
      "Techniques for handling tough questions and challenging executive stakeholder objections.",
    ],
  },
3: {
  title: "Chapter 3: Cross-Functional Collaboration & Conflict Resolution",
    subtitle: "Empathy, Principled Negotiation & Stakeholder Alignment",
      summary:
  "Conflict in collaborative environments is inevitable, but constructively channeled disagreement fosters breakthrough innovation. We apply principled negotiation techniques to align divergent priorities.",
    bullets: [
      "Separating people from the problem to maintain constructive professional dialogue.",
      "Identifying underlying business interests rather than entrenched tactical positions.",
      "Techniques for active mediation and establishing win-win consensus benchmarks.",
    ],
  },
4: {
  title: "Chapter 4: Digital Workplace & Asynchronous Communication Etiquette",
    subtitle: "Email Synthesis, Chat Protocol & Remote Team Cohesion",
      summary:
  "Written digital communication represents over 70% of day-to-day corporate correspondence. Mastering clear asynchronous memos, status updates, and professional Slack/Teams correspondence.",
    bullets: [
      "Drafting high-clarity BLUF (Bottom Line Up Front) executive email updates.",
      "Asynchronous collaboration principles to avoid meeting fatigue and inbox overload.",
      "Maintaining organizational transparency and documented institutional knowledge.",
    ],
  },
};

  const POWER_BI_MODULE_PAGES: Record<number, ModulePageData> = {
    1: {
      title: "Chapter 1: Power BI Desktop & Enterprise Ecosystem Overview",
      subtitle: "Understanding Desktop, Cloud Service, Gateways & Mobile Consumption",
      summary:
      "Power BI delivers self-service and enterprise business intelligence (BI) capabilities. In this chapter, we explore how data flows from disparate on-premises and cloud sources through the Power BI ingestion pipeline into published executive dashboards.",
      bullets: [
      "Power BI Architecture: Desktop authoring vs Service collaborative distribution.",
      "Data Ingestion pipelines: Import mode, DirectQuery mode, and Composite models.",
      "Workspaces, Apps, and security governance boundaries.",
    ],
  },
2: {
  title: "Chapter 2: Power Query Transformation Engine (M Language)",
    subtitle: "Ingestion, Cleansing, Pivoting & Automated Data Hygiene",
      summary:
  "Power Query acts as the core ETL engine. Every transformation applied in the GUI is compiled into the functional M formula language for repeatable, deterministic refreshes.",
    bullets: [
      "Connecting to relational SQL Server, Excel, and REST Web Endpoints.",
      "Handling null values, data type coercion, and schema drift prevention.",
      "Unpivoting wide survey data into normalized tabular formats.",
    ],
      codeSnippet: `let\n  Source = Sql.Database("sql.executrain.co.id", "CorporateDW"),\n  Sales_Table = Source{[Schema="dbo",Item="FactSales"]}[Data],\n  FilteredRows = Table.SelectRows(Sales_Table, each [OrderYear] >= 2025)\nin\n  FilteredRows`,
  },
3: {
  title: "Chapter 3: Relational Data Modeling & Star Schema Principles",
    subtitle: "Dimensions, Facts, Cardinality & Cross-Filter Optimization",
      summary:
  "A robust data model is the foundation of high-performance analytics. We adhere to Kimball dimensional modeling principles, separating numerical additive facts from analytical dimension tables.",
    bullets: [
      "Designing Star Schemas vs Snowflake Schemas for columnar VertiPaq compression.",
      "Configuring 1-to-many single-direction relationships to prevent circular ambiguity.",
      "Handling Role-Playing Dimensions (e.g. Order Date, Ship Date, Due Date) with USERELATIONSHIP.",
    ],
  },
4: {
  title: "Chapter 4: DAX Fundamentals — Calculated Columns vs Measures",
    subtitle: "Evaluation Context: Row Context, Filter Context & Context Transition",
      summary:
  "DAX (Data Analysis Expressions) formulas compute metrics dynamically on user interaction. Understanding the fundamental distinction between Row Context and Filter Context is essential.",
    bullets: [
      "Measures compute at query time on the fly based on current filter coordinates.",
      "Calculated columns consume memory by persisting values in the tabular cache.",
      "Context Transition: Transforming row context into filter context using CALCULATE().",
    ],
      codeSnippet: `Total Revenue = \nSUMX(\n    FactSales,\n    FactSales[Quantity] * FactSales[UnitPrice] * (1 - FactSales[DiscountPct])\n)`,
  },
};

export default function ECoursewarePage() {
  const { keycloak, activeRole } = useStudentPortalAuth();
  const [courses, setCourses] = useState<CoursewareItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCourse, setSelectedCourse] = useState<CoursewareItem | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoomLevel, setZoomLevel] = useState(100);
  const [isExpanded, setIsExpanded] = useState(false);

  // Fetch live courseware and shared practice files from backend
  useEffect(() => {
    let isMounted = true;
    async function fetchCourseware() {
      if (!keycloak?.token || activeRole !== ROLES.STUDENT) {
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        await keycloak.updateToken(30);
        const res = await apiRequest<{ items: CoursewareItem[] }>(
          "/api/v1/internal/courseware/me",
          keycloak.token,
          activeRole
        );
        if (isMounted && res?.items) {
          setCourses(res.items);
        }
      } catch (err) {
        console.error("Failed to fetch live courseware:", err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    void fetchCourseware();
    return () => {
      isMounted = false;
    };
  }, [keycloak, activeRole]);

  const handleOpenModule = (course: CoursewareItem) => {
    if (!course.isShared) return;
    setSelectedCourse(course);
    setCurrentPage(1);
    setZoomLevel(100);
    setIsExpanded(false);
  };

    const getPageData = (courseName: string, pageNum: number): ModulePageData => {
      const isComm = courseName.toLowerCase().includes("communication");
      const moduleSource = isComm ? COMMUNICATION_MODULE_PAGES : POWER_BI_MODULE_PAGES;

      return (
        moduleSource[pageNum] || {
          title: `Chapter ${pageNum}: Course Practical Applications & Exercises`,
          subtitle: "Official Hands-on Curriculum Walkthrough",
          summary: `Instructional guidance for Chapter ${pageNum}. Practice the demonstrated techniques and review all practice files shared by your trainer.`,
          bullets: [
            "Step-by-step practical implementation guidelines.",
            "Real-world business case scenarios and applied assignments.",
            "Self-assessment checklists and validation criteria.",
          ],
        }
      );
    };

    const currentPageData = selectedCourse
      ? getPageData(selectedCourse.courseName, currentPage)
      : getPageData("Power BI Fundamental", 1);

    return (
      <StudentPortalShell title="E-Courseware">
        <div className="w-full pr-6 py-6 inline-flex flex-col justify-start items-start gap-6 font-sans">
          {/* Header Card */}
          <div className="self-stretch p-5 bg-white rounded-3xl outline outline-1 outline-offset-[-1px] outline-rose-50 inline-flex justify-between items-center shadow-xs">
            <div className="w-full max-w-3xl inline-flex flex-col justify-start items-start gap-1.5">
              <h1 className="self-stretch justify-start text-gray-600 text-3xl font-medium font-sans">
                E-Courseware
              </h1>
              <p className="self-stretch justify-start text-zinc-950/60 text-sm font-normal font-sans">
                The self-paced module catalog is available for enrolled courses. Modules and practice files are unlocked dynamically when shared by your trainer during class sessions.
              </p>
            </div>
          </div>

          {/* Loading State */}
          {loading && (
            <div className="w-full py-12 flex flex-col items-center justify-center gap-3 text-zinc-500">
              <LordIcon src="clock" size={32} colors="primary:#de1641,secondary:#de1641" />
              <p className="text-sm font-medium">Loading courseware & practice files...</p>
            </div>
          )}

          {/* Empty State */}
          {!loading && courses.length === 0 && (
            <div className="w-full p-8 bg-white rounded-3xl border border-rose-50 text-center flex flex-col items-center gap-3">
              <LordIcon src="book" size={40} colors="primary:#9ca3af,secondary:#9ca3af" />
              <h3 className="text-base font-semibold text-gray-700">No Courseware Available</h3>
              <p className="text-xs text-zinc-500 max-w-md">
                You are not currently enrolled in any active courses with courseware materials.
              </p>
            </div>
          )}

          {/* Modules Grid - Dynamic based on trainer sharing */}
          {!loading && courses.length > 0 && (
            <div className="w-full max-w-6xl grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {courses.map((course) => (
                <div
                  key={course.id}
                  className={`p-5 bg-white rounded-3xl outline outline-1 outline-offset-[-1px] flex flex-col justify-between gap-4 shadow-xs transition-all ${course.isShared
                      ? "outline-rose-50 hover:shadow-md"
                      : "outline-neutral-200/60 bg-neutral-50/50 opacity-90"
                    }`}
                >
                  <div className="flex flex-col gap-3">
                    <div className="self-stretch inline-flex justify-between items-start gap-2">
                      <div className="flex-1 inline-flex flex-col justify-start items-start gap-0.5 min-w-0">
                        <h2 className="self-stretch justify-start text-gray-700 text-base font-semibold truncate font-sans">
                          {course.courseName}
                        </h2>
                        <span className="self-stretch justify-start text-rose-600 text-xs font-medium font-sans">
                          {course.category}
                        </span>
                      </div>
                      <div>
                        <Badge
                          variant={
                            course.status === "In Progress"
                              ? "warning"
                              : course.status === "Completed"
                                ? "success"
                                : "neutral"
                          }
                          showDot
                        >
                          {course.status}
                        </Badge>
                      </div>
                    </div>

                    <p className="text-xs text-zinc-500 line-clamp-2 font-sans">
                      {course.description}
                    </p>

                    {/* Shared Practice Files section */}
                    {course.files && course.files.length > 0 && (
                      <div className="flex flex-col gap-1.5 p-2.5 bg-neutral-50 rounded-xl border border-rose-100/70">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-gray-700 flex items-center gap-1.5 font-sans">
                            <LordIcon src="file-text" size={14} colors="primary:#de1641,secondary:#de1641" />
                            Shared Practice Files ({course.files.length})
                          </span>
                        </div>
                        <div className="flex flex-col gap-1.5 max-h-36 overflow-y-auto">
                          {course.files.map((file) => (
                            <div
                              key={file.id}
                              className="flex items-center justify-between gap-2 p-1.5 bg-white rounded-lg border border-neutral-200/80 text-xs shadow-2xs"
                            >
                              <span
                                className="text-zinc-800 font-medium truncate font-sans text-[11px] flex-1"
                                title={file.fileName}
                              >
                                {file.fileName}
                              </span>
                              <a
                                href={file.downloadUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                download
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 text-[10px] font-semibold transition-colors cursor-pointer shrink-0"
                                title={`Download ${file.fileName}`}
                              >
                                <LordIcon src="download" size={12} colors="primary:#de1641" />
                                <span>Download</span>
                              </a>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Progress Bar */}
                    <div className="flex flex-col gap-1">
                      <div className="flex justify-between text-[11px] text-zinc-500 font-sans">
                        <span>{course.isShared ? `${course.totalPages} Pages Handbook` : "Access Locked"}</span>
                        <span>{course.progress}%</span>
                      </div>
                      <div className="self-stretch h-2 relative bg-gray-200 rounded-xl overflow-hidden">
                        <div
                          className={`h-full rounded-xl transition-all duration-300 ${course.isShared
                              ? "bg-radial-[at_50%_0%] from-red-400 to-rose-600"
                              : "bg-neutral-300"
                            }`}
                          style={{ width: `${course.progress}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* View Module CTA Button */}
                  {course.isShared ? (
                    <Button
                      variant="primary"
                      size="sm"
                      fullWidth
                      leftIcon="eye"
                      className="cursor-pointer font-sans"
                      onClick={() => handleOpenModule(course)}
                    >
                      View Module
                    </Button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="w-full flex items-center justify-center gap-1.5 h-8 px-3 rounded-full bg-neutral-100 text-zinc-400 text-xs font-medium cursor-not-allowed select-none font-sans"
                    >
                      <LordIcon src="clock" size={14} colors="primary:#9ca3af,secondary:#9ca3af" />
                      <span>Locked (Waiting for Trainer)</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* View Module & PDF Viewer Modal */}
        <Modal
          open={Boolean(selectedCourse)}
          onClose={() => setSelectedCourse(null)}
          className={`w-full transition-all duration-200 p-5 bg-white rounded-3xl border border-rose-50 shadow-2xl flex flex-col gap-4 font-sans ${isExpanded ? "max-w-6xl h-[94vh]" : "max-w-4xl max-h-[90vh] h-[780px]"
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
            <div className="size-10 rounded-full bg-radial-[at_50%_0%] from-amber-400 to-orange-500 flex items-center justify-center text-white shrink-0 shadow-xs">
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
                {selectedCourse?.category} • {selectedCourse?.totalPages} Pages Handbook • {selectedCourse?.sharedBy}
              </div>
            </div>
          </div>

          {/* Practice Files Quick Download Banner in Modal */}
          {selectedCourse?.files && selectedCourse.files.length > 0 && (
            <div className="p-3 bg-rose-50/60 rounded-xl border border-rose-100 flex flex-col gap-2 shrink-0">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-rose-700 flex items-center gap-1.5 font-sans">
                  <LordIcon src="download" size={14} colors="primary:#de1641" />
                  Available Practice Files for Download:
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {selectedCourse.files.map((file) => (
                  <a
                    key={file.id}
                    href={file.downloadUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    download
                    className="inline-flex items-center gap-1.5 px-3 py-1 bg-white hover:bg-neutral-50 rounded-full border border-rose-200 text-gray-800 text-xs font-medium transition-colors shadow-2xs cursor-pointer"
                  >
                    <LordIcon src="file-text" size={14} colors="primary:#de1641" />
                    <span className="max-w-[240px] truncate">{file.fileName}</span>
                    <LordIcon src="download" size={12} colors="primary:#4b5563" />
                  </a>
                ))}
              </div>
            </div>
          )}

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
          </div>

          {/* PDF Viewport Canvas Area */}
          <div className="w-full flex-1 relative bg-neutral-600 rounded-xl overflow-y-auto overflow-x-hidden flex justify-center p-6 shadow-inner border border-neutral-700">
            {/* Scaled PDF Paper Sheet */}
            <div
              className="w-[580px] min-h-[620px] bg-white rounded-sm shadow-2xl p-8 flex flex-col justify-between text-left transition-transform origin-top duration-150"
              style={{ transform: `scale(${zoomLevel / 100})` }}
            >
              {/* Document Page Header */}
              <div className="flex flex-col gap-3 border-b border-rose-100 pb-4">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] tracking-widest text-rose-600 font-bold uppercase">
                    ExecuTrain Courseware Module
                  </span>
                  <span className="text-[10px] text-zinc-400 font-mono">
                    LICENSED STUDENT COPY
                  </span>
                </div>

                <div className="flex flex-col gap-1">
                  <h3 className="text-lg font-bold text-gray-900 leading-snug font-sans">
                    {currentPageData.title}
                  </h3>
                  <span className="text-xs font-medium text-rose-600 font-sans">
                    {currentPageData.subtitle}
                  </span>
                </div>
              </div>

              {/* Document Page Body Content */}
              <div className="flex flex-col gap-3 py-4 text-xs text-zinc-700 leading-relaxed font-sans">
                <p className="text-zinc-600">
                  {currentPageData.summary}
                </p>

                <div className="p-3 bg-neutral-50 rounded-lg border border-neutral-200 flex flex-col gap-1.5 my-1">
                  <span className="font-semibold text-gray-800 text-[11px]">
                    Key Technical Takeaways & Concepts:
                  </span>
                  <ul className="list-disc list-inside space-y-1 text-zinc-600 text-[11px]">
                    {currentPageData.bullets.map((b, idx) => (
                      <li key={idx}>{b}</li>
                    ))}
                  </ul>
                </div>

                  { Boolean(currentPageData.codeSnippet) && (
                    <div className="flex flex-col gap-1">
                      <span className="text-[10px] uppercase font-mono text-zinc-400">
                        Sample Implementation Code:
                      </span>
                      <pre className="p-2.5 bg-neutral-900 text-neutral-100 rounded-md font-mono text-[10px] overflow-x-auto whitespace-pre">
                        {currentPageData.codeSnippet}
                      </pre>
                    </div>
                  )}

                <p className="text-zinc-500 text-[11px] italic">
                  Review this module during the hands-on session. This material is copyrighted by ExecuTrain Indonesia and licensed to registered students.
                </p>
              </div>

              {/* Document Page Footer */}
              <div className="flex items-center justify-between border-t border-zinc-100 pt-3 text-[10px] text-zinc-400">
                <span>ExecuTrain Professional Education</span>
                <span className="font-medium">
                  Page {currentPage} of {selectedCourse?.totalPages}
                </span>
              </div>
            </div>
          </div>
        </Modal>
      </StudentPortalShell>
    );
  }
