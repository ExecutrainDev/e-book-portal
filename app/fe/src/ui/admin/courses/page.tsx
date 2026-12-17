"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@mis/ui/badge";
import { AddButton } from "@mis/ui/button";
import { DeleteConfirmationModal } from "@mis/ui/delete-confirmation-modal";
import { Dropdown } from "@mis/ui/dropdown";
import { EmptyState } from "@mis/ui/empty-state";
import { IconButton } from "@mis/ui/icon-button";
import { Input } from "@mis/ui/input";
import { Pagination } from "@mis/ui/pagination";
import { useApi } from "@/hooks/use-api";
import { useToast } from "@mis/ui/toast";
import { CourseDialog, fileAsBase64, type CoursePayload, type CourseValue } from "./dialog/course-dialog";
import { CourseDetailsDialog } from "./dialog/course-details-dialog";

type Category = { id: string; product_type: string; product_type_label: string };
type CourseList = { items: CourseValue[]; page: number; pageSize: number; total: number };
const EMPTY: CourseList = { items: [], page: 1, pageSize: 8, total: 0 };
const categoryLabel = (level: CourseValue["level"]) =>
  level == null ? "—" : level === "BEGINNER" ? "Fundamental" : level === "ADVANCED" ? "Advanced" : "Intermediate";

export default function CoursesPage() {
  const api = useApi();
  const { showToast } = useToast();
  const [result, setResult] = useState<CourseList>(EMPTY);
  const [categories, setCategories] = useState<Category[]>([]);
  const [draftSearch, setDraftSearch] = useState("");
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("ALL");
  const [level, setLevel] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [editor, setEditor] = useState<CourseValue | null | undefined>(undefined);
  const [selected, setSelected] = useState<CourseValue | null>(null);
  const [deleting, setDeleting] = useState<CourseValue | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query = new URLSearchParams({ page: String(page), pageSize: "8", categoryId, level, status });
      if (search) query.set("search", search);
      setResult(await api<CourseList>(`/api/v1/internal/courses?${query}`));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to load Courses");
    } finally {
      setLoading(false);
    }
  }, [api, page, categoryId, level, status, search]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPage(1);
      setSearch(draftSearch.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [draftSearch]);

  useEffect(() => {
    void api<{ items: Category[] }>("/api/v1/internal/course-categories?page=1&pageSize=100")
      .then((response) => setCategories(response.items))
      .catch((cause) => setError(cause instanceof Error ? cause.message : "Failed to load Course Categories"));
  }, [api]);

  const save = async (payload: CoursePayload) => {
    setBusy(true);
    setDialogError(null);
    try {
      const id = editor && editor.id;
      const { practiceFilesToAdd = [], practiceFileIdsToRemove = [], outlineToAdd, materialBookId, outlineAssignments = [], practiceAssignments = [], ...coursePayload } = payload;
      const saved = await api<{ item: { id: string; latest_book?: { id: string } | null } }>(`/api/v1/internal/courses${id ? `/${id}` : ""}`, {
        method: id ? "PUT" : "POST",
        body: JSON.stringify(coursePayload),
      });
      const courseId = saved.item.id;
      for (const assignment of outlineAssignments) await api(`/api/v1/internal/courses/${courseId}/outlines/${assignment.outlineId}/book`, { method: "PATCH", body: JSON.stringify({ bookId: assignment.bookId }) });
      for (const assignment of practiceAssignments) await api(`/api/v1/internal/courses/${courseId}/practice-files/${assignment.fileId}/book`, { method: "PATCH", body: JSON.stringify({ bookId: assignment.bookId }) });
      let targetBookId = materialBookId;
      if (payload.book) {
        targetBookId = saved.item.latest_book?.id;
        if (!targetBookId) {
          const details = await api<{ item: { latest_book?: { id: string } | null } }>(`/api/v1/internal/courses/${courseId}`);
          targetBookId = details.item.latest_book?.id;
        }
      }
      let practiceUpdateFailed = false;
      for (const fileId of practiceFileIdsToRemove) {
        try {
          await api(`/api/v1/internal/courses/${courseId}/practice-files/${fileId}`, { method: "DELETE" });
        } catch {
          practiceUpdateFailed = true;
        }
      }
      for (const practiceFile of practiceFilesToAdd) {
        try {
          const body =
            practiceFile.kind === "URL"
              ? practiceFile
              : { kind: "UPLOAD", fileName: practiceFile.file.name, contentBase64: await fileAsBase64(practiceFile.file) };
          await api(`/api/v1/internal/courses/${courseId}/practice-files`, { method: "POST", body: JSON.stringify({ ...body, ...(targetBookId ? { bookId: targetBookId } : {}) }) });
        } catch {
          practiceUpdateFailed = true;
        }
      }
      if (outlineToAdd) {
        try {
          await api(`/api/v1/internal/courses/${courseId}/outlines`, {
            method: "POST",
            body: JSON.stringify({ fileName: outlineToAdd.name, contentBase64: await fileAsBase64(outlineToAdd), ...(targetBookId ? { bookId: targetBookId } : {}) }),
          });
        } catch {
          practiceUpdateFailed = true;
        }
      }
      showToast(
        practiceUpdateFailed
          ? "Course saved, but some Course Outlines or Practice Files could not be updated. Reopen Edit Course and retry."
          : id
          ? "Course updated successfully."
          : "Course added successfully."
      );
      setEditor(undefined);
      await load();
    } catch (cause) {
      setDialogError(cause instanceof Error ? cause.message : "Failed to save Course");
    } finally {
      setBusy(false);
    }
  };

  const openEditor = async (course: CourseValue) => {
    setDetailsLoading(true);
    setError(null);
    try {
      const response = await api<{ item: CourseValue }>(`/api/v1/internal/courses/${course.id}`);
      setEditor(response.item);
      setDialogError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to load Course for editing");
    } finally {
      setDetailsLoading(false);
    }
  };

  const openDetails = async (course: CourseValue) => {
    setSelected(course);
    setDetailsLoading(true);
    try {
      const response = await api<{ item: CourseValue }>(`/api/v1/internal/courses/${course.id}`);
      setSelected(response.item);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to load Course details");
    } finally {
      setDetailsLoading(false);
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/api/v1/internal/courses/${deleting.id}`, { method: "DELETE" });
      showToast("Course deleted successfully.");
      setDeleting(null);
      if (result.items.length === 1 && page > 1) setPage((value) => value - 1);
      else await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to delete Course");
      setDeleting(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell title="Master Data | Course">
      <div className="flex flex-col gap-6">
        <section className="flex flex-col justify-between gap-4 rounded-3xl border border-rose-50 bg-white p-5 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-3xl font-medium text-gray-600">Course</h1>
            <p className="mt-1 text-sm text-zinc-600">Manage master data for courses and their book versions.</p>
          </div>
          <AddButton
            onClick={() => {
              setDialogError(null);
              setEditor(null);
            }}
          >
            Add Course
          </AddButton>
        </section>

        <section className="rounded-3xl border border-rose-50 bg-white p-5">
          <div className="mb-6 flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
            <Input
              id="course-search"
              label="Search Course"
              leftIcon="search"
              value={draftSearch}
              onChange={(event) => setDraftSearch(event.target.value)}
              placeholder="Example: Data & Analytics"
              containerClassName="w-full xl:w-60"
            />
            <div className="flex flex-wrap gap-4">
              <Dropdown
                label="Product Type"
                value={categoryId}
                onChange={(val) => {
                  setPage(1);
                  setCategoryId(val);
                }}
                options={[{ label: "All Product Types", value: "ALL" }, ...categories.map((item) => ({ label: `${item.product_type} - ${item.product_type_label}`, value: item.id }))]}
                containerClassName="w-full sm:w-44"
              />
              <Dropdown
                label="Level"
                value={level}
                onChange={(val) => {
                  setPage(1);
                  setLevel(val as Exclude<CourseValue["level"], null> | "ALL");
                }}
                options={[
                  { label: "All Level", value: "ALL" },
                  { label: "Fundamental", value: "BEGINNER" },
                  { label: "Intermediate", value: "INTERMEDIATE" },
                  { label: "Advanced", value: "ADVANCED" },
                ]}
                containerClassName="w-full sm:w-44"
              />
              <Dropdown
                label="Status"
                value={status}
                onChange={(val) => {
                  setPage(1);
                  setStatus(val);
                }}
                options={[
                  { label: "All Status", value: "ALL" },
                  { label: "Active", value: "ACTIVE" },
                  { label: "Inactive", value: "INACTIVE" },
                  { label: "Unassigned", value: "UNASSIGNED" },
                ]}
                containerClassName="w-full sm:w-40"
              />
            </div>
          </div>

          {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

          {!loading && result.items.length === 0 ? (
            <EmptyState
              description="No Courses Found"
              onAdd={() => {
                setDialogError(null);
                setEditor(null);
              }}
              addLabel="Add Course"
            />
          ) : (
            <>
              <div className="overflow-x-auto rounded-xl border border-[#E9E9E9]">
                <table className="table-fixed w-full min-w-[1000px] text-left text-sm">
                  <thead className="bg-neutral-100 text-sm font-normal text-zinc-950/60 border-b border-[#E9E9E9]">
                    <tr>
                      <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Code</th>
                      <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Course Name</th>
                      <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Course App</th>
                      <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Product Type</th>
                      <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Duration</th>
                      <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Level</th>
                      <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Book</th>
                      <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Status</th>
                      <th className="w-44 whitespace-nowrap px-6 py-3 font-normal text-zinc-950/60 uppercase">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.items.map((row) => (
                      <tr key={row.id} className="border-t border-[#E9E9E9] text-zinc-700 transition-colors hover:bg-neutral-50/50">
                        <td className="px-3 py-3 font-medium text-zinc-700">{row.course_code || "—"}</td>
                        <td className="px-3 py-3">
                          <button
                            onClick={() => void openDetails(row)}
                            className="text-left font-medium text-rose-600 hover:underline"
                          >
                            {row.name}
                          </button>
                        </td>
                        <td className="px-3 py-3">{row.course_app || "—"}</td>
                        <td className="px-3 py-3">{row.product_type ? `${row.product_type} - ${categories.find((category) => category.product_type === row.product_type)?.product_type_label ?? row.product_type}` : "—"}</td>
                        <td className="px-3 py-3">
                          {row.duration_minutes == null ? "—" : `${row.duration_days ?? Math.max(1, Math.ceil(row.duration_minutes / 480))} Days`}
                        </td>
                        <td className="px-3 py-3">{categoryLabel(row.level)}</td>
                        <td className="px-3 py-3">
                          {row.latest_book ? (
                            <span
                              title={`${row.book_version_count} version(s)`}
                              className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-300/20 px-3 py-1 text-xs font-medium text-amber-700"
                            >
                              {row.latest_book.version}
                              {row.book_version_count > 1 ? ` +${row.book_version_count - 1}` : ""}
                            </span>
                          ) : (
                            <span className="text-zinc-400">—</span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <Badge variant={row.status === "ACTIVE" ? "success" : row.status === "UNASSIGNED" ? "warning" : "danger"} showDot>
                            {row.status === "UNASSIGNED" ? "Unassigned" : row.status === "ACTIVE" ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                        <td className="w-44 whitespace-nowrap px-6 py-2">
                          <div className="flex items-center gap-1">
                            <IconButton
                              label={`View ${row.name}`}
                              icon="eye"
                              size="sm"
                              onClick={() => void openDetails(row)}
                            />
                            <IconButton
                              label={`Edit ${row.name}`}
                              icon="pencil-line"
                              size="sm"
                              onClick={() => void openEditor(row)}
                              disabled={detailsLoading}
                            />
                            <IconButton
                              label={`Delete ${row.name}`}
                              icon="trash"
                              variant="danger"
                              size="sm"
                              onClick={() => setDeleting(row)}
                            />
                          </div>
                        </td>
                      </tr>
                    ))}
                    {loading && (
                      <tr>
                        <td colSpan={8} className="px-3 py-10 text-center text-zinc-500">
                          Loading Courses…
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="mt-4">
                <Pagination
                  page={page}
                  totalPages={Math.max(1, Math.ceil(result.total / result.pageSize))}
                  pageSize={result.items.length}
                  totalItems={result.total}
                  onPageChange={setPage}
                />
              </div>
            </>
          )}
        </section>
      </div>
      {editor !== undefined && (
        <CourseDialog
          value={editor}
          categories={categories}
          busy={busy}
          error={dialogError}
          onClose={() => setEditor(undefined)}
          onSubmit={save}
        />
      )}
      {selected && <CourseDetailsDialog course={selected} loading={detailsLoading} onClose={() => setSelected(null)} />}
      <DeleteConfirmationModal
        open={Boolean(deleting)}
        itemName={deleting?.name ?? ""}
        description={`Course “${deleting?.name ?? ""}” will be permanently deleted. Courses used by a Quotation or Training cannot be deleted; deactivate those courses instead.`}
        onClose={() => setDeleting(null)}
        onConfirm={() => void remove()}
        loading={busy}
      />
    </AppShell>
  );
}
