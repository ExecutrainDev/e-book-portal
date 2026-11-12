"use client";

import { useState, useRef, useEffect } from "react";
import { LordIcon } from "@mis/ui/lord-icon";
import { StudentPortalShell } from "@/components/student-portal-shell";

type CourseStatus = "finished" | "running" | "available" | "locked";

type PathCourse = {
  id: string;
  title: string;
  subtitle: string;
  status: CourseStatus;
  gradient: string;
};

type LearningPathData = {
  id: string;
  name: string;
  courses: PathCourse[];
};

const LEARNING_PATHS: LearningPathData[] = [
  {
    id: "bda",
    name: "Business Data Analyst",
    courses: [
      {
        id: "c-1",
        title: "Excel 365 Data Analysis",
        subtitle: "Finished 7 Jul 2026",
        status: "finished",
        gradient: "from-cyan-300 to-sky-500",
      },
      {
        id: "c-2",
        title: "Power BI Fundamental",
        subtitle: "Currently running",
        status: "running",
        gradient: "from-red-400 to-orange-600",
      },
      {
        id: "c-3",
        title: "SQL for Business Analyst",
        subtitle: "Require: Power BI Fundamental",
        status: "available",
        gradient: "from-green-400 to-green-600",
      },
      {
        id: "c-4",
        title: "Power BI Advanced & DAX",
        subtitle: "Require: SQL for Business Analyst",
        status: "locked",
        gradient: "from-purple-400 to-fuchsia-600",
      },
    ],
  },
  {
    id: "de",
    name: "Data Engineer",
    courses: [
      {
        id: "de-1",
        title: "Python for Data Engineering",
        subtitle: "Finished 12 Jun 2026",
        status: "finished",
        gradient: "from-cyan-300 to-sky-500",
      },
      {
        id: "de-2",
        title: "SQL & Relational Databases",
        subtitle: "Finished 15 Jul 2026",
        status: "finished",
        gradient: "from-blue-400 to-indigo-600",
      },
      {
        id: "de-3",
        title: "Apache Spark & Databricks",
        subtitle: "Currently running",
        status: "running",
        gradient: "from-red-400 to-orange-600",
      },
      {
        id: "de-4",
        title: "Data Warehouse & Lakehouse Architecture",
        subtitle: "Require: Apache Spark & Databricks",
        status: "available",
        gradient: "from-purple-400 to-fuchsia-600",
      },
    ],
  },
  {
    id: "csa",
    name: "Cloud Solutions Architect",
    courses: [
      {
        id: "csa-1",
        title: "Cloud Foundations & Networking",
        subtitle: "Finished 20 May 2026",
        status: "finished",
        gradient: "from-cyan-300 to-sky-500",
      },
      {
        id: "csa-2",
        title: "Azure Infrastructure & Services",
        subtitle: "Currently running",
        status: "running",
        gradient: "from-red-400 to-orange-600",
      },
      {
        id: "csa-3",
        title: "DevOps & CI/CD Pipelines",
        subtitle: "Require: Azure Infrastructure & Services",
        status: "available",
        gradient: "from-green-400 to-green-600",
      },
      {
        id: "csa-4",
        title: "Cloud Security & Compliance",
        subtitle: "Require: DevOps & CI/CD Pipelines",
        status: "locked",
        gradient: "from-purple-400 to-fuchsia-600",
      },
    ],
  },
];

export default function LearningPathPage() {
  const [selectedPathId, setSelectedPathId] = useState<string>("bda");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [interestedCourseIds, setInterestedCourseIds] = useState<Record<string, boolean>>({});
  const [showInterestModal, setShowInterestModal] = useState<string | null>(null);

  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const currentPath =
    LEARNING_PATHS.find((p) => p.id === selectedPathId) || LEARNING_PATHS[0];

  const handleToggleInterest = (course: PathCourse) => {
    const isCurrentlyInterested = !!interestedCourseIds[course.id];
    setInterestedCourseIds((prev) => ({
      ...prev,
      [course.id]: !isCurrentlyInterested,
    }));

    if (!isCurrentlyInterested) {
      setShowInterestModal(course.title);
    }
  };

  return (
    <StudentPortalShell title="Learning Path">
      <div className="w-full pr-6 py-6 inline-flex flex-col justify-start items-start gap-6 font-sans">
        {/* Header Card */}
        <div className="self-stretch p-5 bg-white rounded-3xl outline outline-1 outline-offset-[-1px] outline-rose-50 inline-flex justify-between items-center shadow-xs">
          <div className="w-full md:w-[671px] inline-flex flex-col justify-start items-start gap-1.5">
            <h1 className="self-stretch justify-start text-gray-600 text-3xl font-medium font-sans">
              Learning Path
            </h1>
            <p className="self-stretch justify-start text-zinc-950/60 text-sm font-normal font-sans">
              Helps students track their progress and understanding throughout their educational journey.
            </p>
          </div>
        </div>

        {/* Main Card */}
        <div className="self-stretch p-5 bg-white rounded-3xl outline outline-1 outline-offset-[-1px] outline-rose-50 flex flex-col justify-start items-start gap-5 shadow-xs">
          {/* Path Selector Row */}
          <div className="self-stretch flex flex-col justify-center items-start gap-3">
            <div className="inline-flex justify-start items-center gap-3 relative" ref={dropdownRef}>
              <div className="size-5 relative overflow-hidden flex items-center justify-center">
                <LordIcon src="compass" size={20} colors="primary:#4b5563,secondary:#4b5563" />
              </div>
              <div className="justify-start text-gray-600 text-base font-medium font-sans">
                Learning Path:
              </div>

              {/* Learning Path Badge with Dropdown Trigger */}
              <button
                type="button"
                onClick={() => setDropdownOpen(!dropdownOpen)}
                className="h-8 px-3 py-2 bg-radial-[at_50%_0%] from-red-400 to-rose-600 hover:opacity-95 rounded-[100px] flex justify-center items-center gap-2 cursor-pointer shadow-xs transition-opacity"
              >
                <span className="justify-start text-white text-xs font-medium font-sans">
                  {currentPath.name}
                </span>
                <LordIcon
                  src="chevron-down"
                  size={14}
                  colors="primary:#ffffff,secondary:#ffffff"
                />
              </button>

              {/* Dropdown Menu */}
              {dropdownOpen && (
                <div className="absolute top-10 left-36 z-50 w-64 bg-white rounded-2xl shadow-xl outline outline-1 outline-rose-100 p-2 flex flex-col gap-1 animate-in fade-in zoom-in-95 duration-150">
                  <span className="text-[11px] font-semibold text-zinc-400 px-3 py-1 uppercase tracking-wider font-sans">
                    Select Learning Path
                  </span>
                  {LEARNING_PATHS.map((path) => (
                    <button
                      key={path.id}
                      type="button"
                      onClick={() => {
                        setSelectedPathId(path.id);
                        setDropdownOpen(false);
                      }}
                      className={`w-full text-left px-3 py-2 rounded-xl text-xs font-medium font-sans flex items-center justify-between transition-colors ${
                        path.id === selectedPathId
                          ? "bg-rose-50 text-rose-600 font-semibold"
                          : "text-zinc-700 hover:bg-neutral-50"
                      }`}
                    >
                      <span>{path.name}</span>
                      {path.id === selectedPathId && (
                        <span className="size-1.5 rounded-full bg-rose-600"></span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <p className="self-stretch justify-start text-zinc-950/60 text-sm font-normal font-sans">
              The default learning path is selected based on your most recently completed or ongoing course.
            </p>
          </div>

          {/* Stepper Timeline & Course Cards */}
          <div className="self-stretch flex flex-col items-start w-full">
            {currentPath.courses.map((course, idx) => {
              const isFinished = course.status === "finished";
              const isRunning = course.status === "running";
              const isAvailable = course.status === "available";
              const isLocked = course.status === "locked";
              const isInterested = !!interestedCourseIds[course.id];

              // Background styling for the course card matching Figma:
              // Finished & Running use neutral-50 with outline-rose-50
              // Available & Locked use neutral-100 with outline-gray-200
              const cardBgStyle =
                isFinished || isRunning
                  ? "bg-neutral-50 outline-rose-50"
                  : "bg-neutral-100 outline-gray-200";

              return (
                <div
                  key={course.id}
                  className="self-stretch flex items-stretch gap-3 w-full group"
                >
                  {/* Timeline Column */}
                  <div className="w-3 shrink-0 flex flex-col items-center relative">
                    {/* Timeline Node (Dot) positioned at top-[26px] matching Figma */}
                    <div className="mt-[26px] shrink-0">
                      {isFinished && (
                        <div className="size-3 bg-radial-[at_50%_0%] from-red-400 to-rose-600 rounded-full shadow-xs" />
                      )}
                      {isRunning && (
                        <div className="size-3 bg-radial-[at_50%_0%] from-red-400 to-rose-600 rounded-full outline outline-1 outline-red-500 shadow-xs" />
                      )}
                      {(isAvailable || isLocked) && (
                        <div className="size-3 bg-zinc-950/20 rounded-full border border-gray-200" />
                      )}
                    </div>

                    {/* Connecting Line to next step */}
                    {idx < currentPath.courses.length - 1 && (
                      <div
                        className={`w-1 flex-1 my-1 rounded-[100px] ${
                          isFinished
                            ? "bg-radial-[at_50%_0%] from-red-400 to-rose-600"
                            : "bg-zinc-950/20 border border-gray-200"
                        }`}
                      />
                    )}
                  </div>

                  {/* Course Card */}
                  <div className="flex-1 pb-3">
                    <div
                      className={`self-stretch p-3 rounded-xl outline outline-1 outline-offset-[-1px] inline-flex justify-start items-center gap-3 w-full ${cardBgStyle}`}
                    >
                      {/* Course Gradient Icon Circle */}
                      <div
                        className={`size-10 px-3 py-2.5 bg-radial-[at_50%_0%] ${course.gradient} rounded-[100px] flex justify-center items-center gap-3 shrink-0`}
                      >
                        <LordIcon
                          src="desktop-alt"
                          size={20}
                          colors="primary:#ffffff,secondary:#ffffff"
                        />
                      </div>

                      {/* Course Details */}
                      <div className="flex-1 inline-flex flex-col justify-start items-start gap-0.5 min-w-[200px]">
                        <div className="self-stretch justify-start text-gray-600 text-base font-medium font-sans">
                          {course.title}
                        </div>
                        <div className="self-stretch justify-start text-zinc-950/60 text-sm font-normal font-sans">
                          {course.subtitle}
                        </div>
                      </div>

                      {/* Right Status Badge / Action Button */}
                      {isFinished && (
                        <div className="px-3 py-1 bg-green-500/10 rounded-[100px] outline outline-1 outline-offset-[-1px] outline-green-500 flex justify-center items-center gap-2">
                          <div className="size-1.5 bg-green-500 rounded-full"></div>
                          <div className="justify-start text-green-500 text-xs font-medium font-sans">
                            Finished
                          </div>
                        </div>
                      )}

                      {isRunning && (
                        <div className="px-3 py-1 bg-blue-500/10 rounded-[100px] outline outline-1 outline-offset-[-1px] outline-blue-500 flex justify-center items-center gap-2">
                          <div className="size-1.5 bg-blue-500 rounded-full"></div>
                          <div className="justify-start text-blue-500 text-xs font-medium font-sans">
                            Running
                          </div>
                        </div>
                      )}

                      {isAvailable && (
                        <button
                          type="button"
                          onClick={() => handleToggleInterest(course)}
                          className={`h-8 px-3 py-2 rounded-[100px] flex justify-center items-center gap-2 cursor-pointer shadow-xs transition-all ${
                            isInterested
                              ? "bg-green-600 hover:bg-green-700 text-white"
                              : "bg-radial-[at_50%_0%] from-red-400 to-rose-600 hover:opacity-95 text-white"
                          }`}
                        >
                          <span className="justify-start text-xs font-medium font-sans">
                            {isInterested ? "Interest Sent ✓" : "I am interested"}
                          </span>
                          <LordIcon
                            src={isInterested ? "check-circle" : "send"}
                            size={14}
                            colors="primary:#ffffff,secondary:#ffffff"
                          />
                        </button>
                      )}

                      {isLocked && (
                        <div className="px-3 py-1 bg-zinc-200/50 rounded-[100px] outline outline-1 outline-offset-[-1px] outline-zinc-300/40 flex justify-center items-center gap-1.5">
                          <LordIcon
                            src="history"
                            size={14}
                            colors="primary:#71717a,secondary:#71717a"
                          />
                          <span className="text-zinc-500 text-xs font-medium font-sans">
                            Next Path
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Blue Info Box: "I am interested?" */}
          <div className="self-stretch px-3 py-2.5 bg-blue-500/20 rounded-3xl outline outline-1 outline-offset-[-1px] outline-blue-500 flex flex-col justify-center items-start gap-2">
            <div className="inline-flex justify-start items-center gap-1.5">
              <LordIcon src="info" size={20} colors="primary:#3b82f6,secondary:#3b82f6" />
              <div className="justify-start text-blue-500 text-sm font-medium font-sans">
                I am interested?
              </div>
            </div>
            <div className="self-stretch justify-start">
              <span className="text-slate-900/60 text-sm font-normal font-sans">
                By clicking &quot;I am interested,&quot; the system will send a notification of{" "}
              </span>
              <span className="text-slate-900/80 text-sm font-medium font-sans">
                training request
              </span>
              <span className="text-slate-900/60 text-sm font-normal font-sans">
                {" "}to the student&apos;s PIC/HR dashboard.
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Confirmation Modal when student expresses interest */}
      {showInterestModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl outline outline-1 outline-rose-100 flex flex-col items-center text-center gap-4">
            <div className="size-14 rounded-full bg-rose-50 flex items-center justify-center">
              <LordIcon src="send" size={32} colors="primary:#e11d48,secondary:#e11d48" />
            </div>
            <div className="flex flex-col gap-1">
              <h3 className="text-xl font-medium text-slate-900 font-sans">
                Interest Notified!
              </h3>
              <p className="text-sm text-zinc-600 font-sans">
                Your interest for <span className="font-semibold text-rose-600">{showInterestModal}</span> has been forwarded to your PIC / HR training coordinator.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowInterestModal(null)}
              className="mt-2 w-full py-2.5 bg-radial-[at_50%_0%] from-red-400 to-rose-600 hover:opacity-95 text-white font-medium text-sm rounded-[100px] shadow-xs cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </StudentPortalShell>
  );
}

