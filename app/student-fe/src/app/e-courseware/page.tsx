"use client";

import { useCallback, useEffect, useState } from "react";
import { ROLES } from "@mis/shared-types";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { LordIcon } from "@mis/ui/lord-icon";
import { createApiClient } from "@mis/api-client";
import { useStudentPortalAuth } from "@/providers/student-portal-auth-provider";
import { StudentPortalShell } from "@/components/student-portal-shell";
import { SecurePdfFlipbook } from "@/components/secure-pdf-flipbook";

const apiRequest = createApiClient(process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000");

type PracticeFile = {
  id: string;
  fileName: string;
  isPdf: boolean;
  readerAvailable: boolean;
  downloadUrl: string | null;
  sharedAt: string | null;
};

type ReaderDocument = PracticeFile & { documentPath: string };

type CoursewareItem = {
  id: string;
  courseName: string;
  category: string;
  book: { fileName: string; readerAvailable: boolean } | null;
  status: "In Progress" | "Completed" | "Locked";
  isShared: boolean;
  sharedBy: string;
  trainerName?: string;
  progress: number;
  description: string;
  remoteLabUrl?: string | null;
  files: PracticeFile[];
};

// PITCH (temporary): courseware with no shared files ("Locked") is presented as "Active" —
// badge label, description text and card styling — for the demo showing.
// Revert after the pitch: set to false (restores "Locked" + "Access Locked" + greyed card).
const PITCH_LOCKED_AS_ACTIVE = true;

export default function ECoursewarePage() {
  const { keycloak, activeRole } = useStudentPortalAuth();
  const [courses, setCourses] = useState<CoursewareItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCourse, setSelectedCourse] = useState<CoursewareItem | null>(null);
  const [selectedFile, setSelectedFile] = useState<ReaderDocument | null>(null);

  const getAccessToken = useCallback(async () => {
    if (!keycloak) throw new Error("Student login session is not available");
    await keycloak.updateToken(30);
    if (!keycloak.token) throw new Error("Student login session has expired");
    return keycloak.token;
  }, [keycloak]);

  useEffect(() => {
    let mounted = true;
    async function fetchCourseware() {
      if (!keycloak?.token || activeRole !== ROLES.STUDENT) {
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        await keycloak.updateToken(30);
        const response = await apiRequest<{ items: CoursewareItem[] }>("/api/v1/internal/courseware/me", keycloak.token, activeRole);
        if (mounted && response?.items) setCourses(response.items);
      } catch (cause) {
        console.error("Failed to fetch live courseware:", cause);
      } finally {
        if (mounted) setLoading(false);
      }
    }
    void fetchCourseware();
    return () => { mounted = false; };
  }, [keycloak, activeRole]);

  const [openedBookCourseIds, setOpenedBookCourseIds] = useState<string[]>([]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("student-opened-courseware-books");
      if (raw) setOpenedBookCourseIds(JSON.parse(raw));
    } catch {
      // Ignore local storage error
    }
  }, []);

  const openCourseBook = (course: CoursewareItem) => {
    if (!course.book?.readerAvailable) return;
    setOpenedBookCourseIds((prev) => {
      if (prev.includes(course.id)) return prev;
      const updated = [...prev, course.id];
      try {
        window.localStorage.setItem("student-opened-courseware-books", JSON.stringify(updated));
      } catch {
        // Ignore local storage error
      }
      return updated;
    });

    const cleanTitle = (course.book.fileName || course.courseName).replace(/\.(pdf|epub)$/i, "").trim();
    const url = `/e-courseware/reader?courseId=${encodeURIComponent(course.id)}&type=book&title=${encodeURIComponent(cleanTitle)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleDownload = (file: PracticeFile) => {
    if (!file.downloadUrl) return;
    const a = document.createElement("a");
    a.href = file.downloadUrl;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.download = file.fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const closeReader = () => setSelectedFile(null);

  return (
    <StudentPortalShell title="E-Courseware">
      <div className="w-full pr-6 py-6 inline-flex flex-col justify-start items-start gap-6 font-sans">
        <div className="self-stretch p-5 bg-white rounded-3xl outline outline-1 outline-offset-[-1px] outline-sky-50 inline-flex justify-between items-center shadow-xs">
          <div className="w-full max-w-3xl inline-flex flex-col justify-start items-start gap-1.5">
            <h1 className="self-stretch text-gray-600 text-3xl font-medium">E-Courseware</h1>
          <p className="self-stretch text-zinc-950/60 text-sm">Open the course book and view practice files shared by your Trainer.</p>
          </div>
        </div>

        {loading && <div className="w-full py-12 flex flex-col items-center justify-center gap-3 text-zinc-500"><LordIcon src="clock" size={32} colors="primary:#00aeef,secondary:#00aeef" /><p className="text-sm font-medium">Loading courseware and shared files…</p></div>}

        {!loading && courses.length === 0 && (
          <div className="w-full p-8 bg-white rounded-3xl border border-sky-50 text-center flex flex-col items-center gap-3">
            <LordIcon src="book" size={40} colors="primary:#9ca3af,secondary:#9ca3af" />
            <h3 className="text-base font-medium text-gray-700">No Courseware Available</h3>
            <p className="text-xs text-zinc-500 max-w-md">You are not currently enrolled in a course with materials shared by a Trainer.</p>
          </div>
        )}

        {!loading && courses.length > 0 && (
          <div className="w-full grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {courses.map((course) => {
              const lockedAsActive = PITCH_LOCKED_AS_ACTIVE && course.status === "Locked";
              const presentActive = course.isShared || lockedAsActive;
              return (
              <article key={course.id} className={`p-5 bg-white rounded-3xl outline outline-1 outline-offset-[-1px] flex flex-col justify-between gap-4 shadow-xs transition-all ${presentActive ? "outline-sky-50 hover:shadow-md" : "outline-neutral-200/60 bg-neutral-50/50 opacity-90"}`}>
                <div className="flex flex-col gap-3">
                  <div className="inline-flex justify-between items-start gap-2">
                    <div className="flex-1 flex flex-col gap-0.5 min-w-0">
                      <h2 className="text-gray-700 text-base font-medium truncate">{course.courseName}</h2>
                      <span className="text-sky-600 text-xs font-medium">{course.category}</span>
                    </div>
                    <Badge
                      variant={lockedAsActive ? "success" : course.status === "In Progress" ? "warning" : course.status === "Completed" ? "success" : "neutral"}
                      showDot
                    >
                      {lockedAsActive ? "Active" : course.status}
                    </Badge>
                  </div>

                  {/* Percentage Progress Bar positioned above the list */}
                  <div className="flex flex-col gap-1.5 mt-0.5">
                    <div className="flex justify-between items-center text-[11px] text-zinc-500">
                      <span className="truncate pr-2">{presentActive ? course.description : "Access Locked"}</span>
                      <span className="shrink-0 tabular-nums font-medium text-zinc-600">{course.progress}%</span>
                    </div>
                    <div className="h-2 relative bg-gray-200 rounded-xl overflow-hidden">
                      <div
                        className={`h-full rounded-xl transition-all duration-300 ${presentActive ? "bg-radial-[at_50%_0%] from-sky-400 to-sky-600" : "bg-neutral-300"}`}
                        style={{ width: `${course.progress}%` }}
                      />
                    </div>
                  </div>

                  {(course.book || course.files.length > 0) && (
                    <div className="flex flex-col gap-2 mt-1">
                      {/* 1. Course Book is ALWAYS on the top of the list and opens as flip page */}
                      {course.book && (
                        <div className="flex items-center justify-between gap-2 p-2 bg-sky-50/50 hover:bg-sky-50/80 rounded-xl border border-sky-100/90 text-xs transition-colors">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <LordIcon src="book" size={18} trigger="hover" colors="primary:#00aeef,secondary:#00aeef" />
                            <span className="text-zinc-900 font-medium truncate text-xs" title={course.book.fileName || course.courseName}>
                              {course.book.fileName || `${course.courseName} (Book)`}
                            </span>
                          </div>
                          {course.book.readerAvailable ? (
                            <Button
                              variant="primary"
                              size="sm"
                              leftIcon="eye"
                              onClick={() => openCourseBook(course)}
                              className="shrink-0 !h-7 !px-2.5 !text-[11px]"
                            >
                              Read Book
                            </Button>
                          ) : (
                            <span className="shrink-0 text-[10px] text-zinc-400">Book unavailable</span>
                          )}
                        </div>
                      )}

                      {/* 2. Practice Files & Additional Files below the Book with Download button */}
                      {course.files.map((file) => {
                        const displayName = file.fileName.trim();
                        return (
                          <div
                            key={file.id}
                            className="flex items-center justify-between gap-2 p-2 bg-neutral-50/80 hover:bg-neutral-100/70 rounded-xl border border-neutral-200/70 text-xs transition-colors"
                          >
                            <span className="text-zinc-800 font-medium truncate text-xs flex-1" title={displayName}>
                              {displayName}
                            </span>
                            {file.downloadUrl ? (
                              <Button
                                variant="soft"
                                size="sm"
                                leftIcon="download"
                                onClick={() => handleDownload(file)}
                                className="shrink-0 !h-7 !px-2.5 !text-[11px]"
                              >
                                Download
                              </Button>
                            ) : (
                              <span className="shrink-0 text-[10px] text-zinc-400">Unavailable</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </article>
              );
            })}
          </div>
        )}
      </div>

      {selectedCourse && selectedFile && <SecurePdfFlipbook open documentPath={selectedFile.documentPath} getAccessToken={getAccessToken} onClose={closeReader} />}
    </StudentPortalShell>
  );
}
