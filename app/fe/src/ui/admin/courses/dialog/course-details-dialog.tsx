"use client";

import { useState } from "react";
import { Badge } from "@mis/ui/badge";
import { IconButton } from "@mis/ui/icon-button";
import { LordIcon } from "@mis/ui/lord-icon";
import type { CourseValue } from "./course-dialog";

const productTypeNames: Record<string, string> = { A: "Business User", B: "Power User", C: "Technical", D: "Blended", E: "Softskill" };

export function CourseDetailsDialog({
  course,
  loading,
  onClose,
}: {
  course: CourseValue;
  loading: boolean;
  onClose: () => void;
}) {
  const [isClosing, setIsClosing] = useState(false);

  const handleClose = () => {
    setIsClosing(true);
    setTimeout(() => {
      onClose();
    }, 250);
  };

  return (
    <div
      className={`fixed inset-0 z-[90] flex justify-end bg-zinc-950/30 backdrop-blur-[1px] ${
        isClosing ? "animate-fade-out" : "animate-fade-in"
      }`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) handleClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="course-details-title"
        className={`relative z-10 flex h-full w-full max-w-[26rem] flex-col justify-between overflow-hidden border-l border-gray-200 bg-white p-6 shadow-xl ${
          isClosing ? "animate-slide-out-right" : "animate-slide-in-right"
        }`}
      >
        <div className="flex min-h-0 flex-col gap-6 overflow-y-auto pr-1">
          <header className="flex shrink-0 items-start gap-3">
            <IconButton label="Close Course details" icon="close" size="sm" onClick={handleClose} />
            <h2 id="course-details-title" className="pt-0.5 text-2xl font-medium text-gray-600">
              Course Details
            </h2>
          </header>

          <div className="flex flex-col gap-6">
            <section className="flex flex-col gap-3">
              <h3 className="text-base font-normal text-zinc-950/60">Course Information</h3>
              <div className="flex flex-col gap-4 rounded-xl border border-rose-50 bg-[#FFFAFB] p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]">
                <div className="flex items-center gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-sm">
                    <LordIcon src="book" size={20} colors="primary:#ffffff,secondary:#ffffff" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-medium text-gray-600">{course.course_code || "—"}</p>
                    <p className="truncate text-sm font-medium text-zinc-950/60">{course.name}</p>
                  </div>
                  <Badge variant={course.status === "ACTIVE" ? "success" : course.status === "UNASSIGNED" ? "warning" : "danger"} showDot>
                    {course.status === "UNASSIGNED" ? "Unassigned" : course.status === "ACTIVE" ? "Active" : "Inactive"}
                  </Badge>
                </div>
                <div className="h-px w-full bg-zinc-950/20" />
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <dt className="text-zinc-500">Product Type</dt>
                    <dd className="font-medium text-gray-700">{course.product_type ? `${course.product_type} - ${productTypeNames[course.product_type] ?? course.product_type}` : "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Duration</dt>
                    <dd className="font-medium text-gray-700">
                      {course.duration_minutes == null ? "—" : `${course.duration_days ?? Math.ceil(course.duration_minutes / 480)} Days`}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Level</dt>
                    <dd className="font-medium text-gray-700">{course.level || "—"}</dd>
                  </div>
                </dl>
                <div>
                  <dt className="text-sm text-zinc-500">Course App</dt>
                  <dd className="text-sm font-medium text-gray-700">{course.course_app || "—"}</dd>
                </div>
              </div>
            </section>

            <section className="flex flex-col gap-3">
              <h3 className="text-base font-normal text-zinc-950/60">Book Versions</h3>
              {loading ? (
                <p className="rounded-xl bg-neutral-50 p-3 text-sm text-zinc-500">Loading versions…</p>
              ) : course.books?.length ? (
                <ul className="space-y-2">
                  {course.books.map((book) => (
                    <li
                      key={book.id}
                      className="flex items-center gap-3 rounded-xl border border-rose-50 bg-[#FFFAFB] p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]"
                    >
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-600">
                        <LordIcon src="file-text" size={18} colors="primary:#2563eb,secondary:#3b82f6" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-gray-700">{book.version}</p>
                        <p className="truncate text-xs text-zinc-500">{book.url}</p>
                      </div>
                      <a
                        href={book.download_url ?? book.url}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Open ${book.version}`}
                        className="flex size-8 items-center justify-center rounded-full text-blue-600 hover:bg-blue-50"
                      >
                        <LordIcon src="arrow-right" size={16} colors="primary:#2563eb,secondary:#3b82f6" />
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-xl border border-rose-50 bg-neutral-50 p-3 text-sm text-zinc-500">
                  No book has been added.
                </p>
              )}
            </section>

            <section className="flex flex-col gap-3">
              <h3 className="text-base font-normal text-zinc-950/60">Course Outline Versions</h3>
              {course.outlines?.length ? (
                <ul className="space-y-2">
                  {course.outlines.map((outline, index) => (
                    <li key={outline.id} className="flex items-center gap-3 rounded-xl border border-rose-50 bg-[#FFFAFB] p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="font-medium text-sm text-gray-700">{outline.version}</p>
                          {index === 0 && <Badge variant="info">Latest</Badge>}
                        </div>
                        <p className="truncate text-xs text-zinc-500">{outline.file_name}</p>
                      </div>
                      <a href={outline.download_url ?? undefined} target="_blank" rel="noreferrer" aria-label={`Open ${outline.file_name}`} className="flex size-8 items-center justify-center rounded-full text-blue-600 hover:bg-blue-50">
                        <LordIcon src="arrow-right" size={16} colors="primary:#2563eb,secondary:#3b82f6" />
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-xl border border-rose-50 bg-neutral-50 p-3 text-sm text-zinc-500">No Course Outline has been added.</p>
              )}
            </section>

            <section className="flex flex-col gap-3">
              <h3 className="text-base font-normal text-zinc-950/60">Practice Files</h3>
              {course.practice_files?.length ? (
                <ul className="space-y-2">
                  {course.practice_files.map((file) => (
                    <li
                      key={file.id}
                      className="flex min-w-0 items-center gap-3 rounded-xl border border-rose-50 bg-[#FFFAFB] p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]"
                    >
                      <LordIcon
                        src="book"
                        size={18}
                        colors="primary:#de1641,secondary:#de1641"
                        className="shrink-0"
                      />
                      <span className="min-w-0 flex-1 truncate text-sm text-gray-700">{file.name}</span>
                      <a
                        href={file.download_url ?? file.url}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Open ${file.name}`}
                        className="flex size-8 items-center justify-center rounded-full text-blue-600 hover:bg-blue-50"
                      >
                        <LordIcon src="arrow-right" size={16} colors="primary:#2563eb,secondary:#3b82f6" />
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-xl border border-rose-50 bg-neutral-50 p-3 text-sm text-zinc-500">
                  No Practice File has been added.
                </p>
              )}
            </section>
          </div>
        </div>

        <div className="mt-6 shrink-0 rounded-2xl bg-blue-500/10 p-3 text-sm text-blue-600">
          Training can record which book version it uses. Existing versions are kept when a new one is added.
        </div>
      </aside>
    </div>
  );
}
