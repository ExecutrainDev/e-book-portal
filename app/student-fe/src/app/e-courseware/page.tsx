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

  const [openedFileIds, setOpenedFileIds] = useState<string[]>([]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("student-opened-courseware-files");
      if (raw) setOpenedFileIds(JSON.parse(raw));
    } catch {
      // Ignore local storage error
    }
  }, []);

  const openCourse = (course: CoursewareItem) => {
    if (!course.book?.readerAvailable) return;
    const cleanTitle = course.courseName.replace(/\.pdf$/i, "").trim();
    const url = `/e-courseware/reader?courseId=${encodeURIComponent(course.id)}&type=book&title=${encodeURIComponent(cleanTitle)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const openPdf = (course: CoursewareItem, file: PracticeFile) => {
    setOpenedFileIds((prev) => {
      if (prev.includes(file.id)) return prev;
      const updated = [...prev, file.id];
      try {
        window.localStorage.setItem("student-opened-courseware-files", JSON.stringify(updated));
      } catch {
        // Ignore local storage error
      }
      return updated;
    });

    const cleanTitle = file.fileName.replace(/\.pdf$/i, "").trim();
    const url = `/e-courseware/reader?courseId=${encodeURIComponent(course.id)}&fileId=${encodeURIComponent(file.id)}&type=material&title=${encodeURIComponent(cleanTitle)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const closeReader = () => setSelectedFile(null);

  return (
    <StudentPortalShell title="E-Courseware">
      <div className="w-full pr-6 py-6 inline-flex flex-col justify-start items-start gap-6 font-sans">
        <div className="self-stretch p-5 bg-white rounded-3xl outline outline-1 outline-offset-[-1px] outline-rose-50 inline-flex justify-between items-center shadow-xs">
          <div className="w-full max-w-3xl inline-flex flex-col justify-start items-start gap-1.5">
            <h1 className="self-stretch text-gray-600 text-3xl font-medium">E-Courseware</h1>
          <p className="self-stretch text-zinc-950/60 text-sm">Open the course book and view practice files shared by your Trainer.</p>
          </div>
        </div>

        {loading && <div className="w-full py-12 flex flex-col items-center justify-center gap-3 text-zinc-500"><LordIcon src="clock" size={32} colors="primary:#de1641,secondary:#de1641" /><p className="text-sm font-medium">Loading courseware and shared files…</p></div>}

        {!loading && courses.length === 0 && (
          <div className="w-full p-8 bg-white rounded-3xl border border-rose-50 text-center flex flex-col items-center gap-3">
            <LordIcon src="book" size={40} colors="primary:#9ca3af,secondary:#9ca3af" />
            <h3 className="text-base font-medium text-gray-700">No Courseware Available</h3>
            <p className="text-xs text-zinc-500 max-w-md">You are not currently enrolled in a course with materials shared by a Trainer.</p>
          </div>
        )}

        {!loading && courses.length > 0 && (
          <div className="w-full max-w-6xl grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {courses.map((course) => (
              <article key={course.id} className={`p-5 bg-white rounded-3xl outline outline-1 outline-offset-[-1px] flex flex-col justify-between gap-4 shadow-xs transition-all ${course.isShared ? "outline-rose-50 hover:shadow-md" : "outline-neutral-200/60 bg-neutral-50/50 opacity-90"}`}>
                <div className="flex flex-col gap-3">
                  <div className="inline-flex justify-between items-start gap-2">
                    <div className="flex-1 flex flex-col gap-0.5 min-w-0">
                      <h2 className="text-gray-700 text-base font-medium truncate">{course.courseName}</h2>
                      <span className="text-rose-600 text-xs font-medium">{course.category}</span>
                    </div>
                    <Badge variant={course.status === "In Progress" ? "warning" : course.status === "Completed" ? "success" : "neutral"} showDot>{course.status}</Badge>
                  </div>
                  <p className="text-xs text-zinc-500 line-clamp-2">{course.description}</p>

                  {course.files.length > 0 && (
                    <div className="flex flex-col gap-2 mt-1">
                      {course.files.map((file) => {
                        const displayName = file.fileName.replace(/\.pdf$/i, "").trim();
                        const isOpened = openedFileIds.includes(file.id);
                        return (
                          <div key={file.id} className="flex items-center justify-between gap-2 p-2 bg-neutral-50/80 hover:bg-neutral-100/70 rounded-xl border border-neutral-200/70 text-xs transition-colors">
                            <span className="text-zinc-800 font-medium truncate text-xs flex-1" title={displayName}>{displayName}</span>
                            {file.isPdf ? (
                              file.readerAvailable ? (
                                <Button
                                  variant={isOpened ? "soft" : "primary"}
                                  size="sm"
                                  leftIcon="eye"
                                  onClick={() => openPdf(course, file)}
                                  className="shrink-0 !h-7 !px-2.5 !text-[11px]"
                                >
                                  Read PDF
                                </Button>
                              ) : (
                                <span className="shrink-0 text-[10px] text-zinc-400" title="Ask an Admin to upload this PDF to private Course storage">Secure reader unavailable</span>
                              )
                            ) : file.downloadUrl ? (
                              <a href={file.downloadUrl} target="_blank" rel="noopener noreferrer" className="shrink-0 rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-100 transition-colors">Open file</a>
                            ) : <span className="text-[10px] text-zinc-400">Unavailable</span>}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex flex-col gap-1 mt-2">
                    <div className="flex justify-between text-[11px] text-zinc-500"><span>{course.isShared ? `${course.files.length} Shared Materials` : "Access Locked"}</span><span>{course.progress}%</span></div>
                    <div className="h-2 relative bg-gray-200 rounded-xl overflow-hidden"><div className={`h-full rounded-xl transition-all duration-300 ${course.isShared ? "bg-radial-[at_50%_0%] from-red-400 to-rose-600" : "bg-neutral-300"}`} style={{ width: `${course.progress}%` }} /></div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {selectedCourse && selectedFile && <SecurePdfFlipbook open documentPath={selectedFile.documentPath} getAccessToken={getAccessToken} onClose={closeReader} />}
    </StudentPortalShell>
  );
}
