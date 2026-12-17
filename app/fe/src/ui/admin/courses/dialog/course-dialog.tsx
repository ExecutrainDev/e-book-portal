"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@mis/ui/button";
import { Dropdown } from "@mis/ui/dropdown";
import { DropBox, formatDropBoxFileSize } from "@mis/ui/drop-box";
import { IconButton } from "@mis/ui/icon-button";
import { InfoBox } from "@mis/ui/info-box";
import { Input } from "@mis/ui/input";
import { LordIcon } from "@mis/ui/lord-icon";
import { Modal } from "@mis/ui/modal";
import { NumberInput } from "@mis/ui/number-input";

export type CourseBook = { id: string; url: string; download_url?: string | null; version: string; created_at?: string };
export type CourseOutline = { id: string; book_id?: string | null; file_name: string; file_url: string; download_url?: string | null; version: string; created_at?: string };
export type CoursePracticeFile = { id: string; book_id?: string | null; name: string; url: string; download_url?: string | null; source_type: "URL" | "UPLOAD"; created_at?: string };
export type CourseValue = {
  id: string;
  course_code: string | null;
  name: string;
  course_app: string | null;
  category_id: string | null;
  category_name: string | null;
  product_type?: string | null;
  duration_minutes: number | null;
  duration_days?: number | null;
  level: "BEGINNER" | "INTERMEDIATE" | "ADVANCED" | null;
  status: "ACTIVE" | "INACTIVE" | "UNASSIGNED";
  latest_book: CourseBook | null;
  book_version_count: number;
  books?: CourseBook[];
  outlines?: CourseOutline[];
  practice_files?: CoursePracticeFile[];
};
export type CoursePayload = {
  courseCode: string;
  name: string;
  courseApp: string;
  categoryId: string;
  durationDays: number;
  level: Exclude<CourseValue["level"], null>;
  status?: Exclude<CourseValue["status"], "UNASSIGNED">;
  book?: { kind: "URL"; url: string } | { kind: "UPLOAD"; fileName: string; contentBase64: string };
  outlineToAdd?: File;
  materialBookId?: string;
  outlineAssignments?: Array<{ outlineId: string; bookId: string }>;
  practiceAssignments?: Array<{ fileId: string; bookId: string }>;
  practiceFilesToAdd?: Array<{ kind: "URL"; url: string } | { kind: "UPLOAD"; file: File }>;
  practiceFileIdsToRemove?: string[];
};
type CategoryOption = { id: string; product_type: string; product_type_label: string };
type PracticeDraft = { key: string; kind: "UPLOAD"; file: File };

export async function fileAsBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Unable to read this file."));
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const comma = result.indexOf(",");
      if (comma < 0) reject(new Error("Invalid file data."));
      else resolve(result.slice(comma + 1));
    };
    reader.readAsDataURL(file);
  });
}

export function CourseDialog({
  value,
  categories,
  busy,
  error,
  onClose,
  onSubmit,
}: {
  value: CourseValue | null;
  categories: CategoryOption[];
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (payload: CoursePayload) => void;
}) {
  const [courseCode, setCourseCode] = useState(value?.course_code ?? "");
  const [name, setName] = useState(value?.name ?? "");
  const [courseApp, setCourseApp] = useState(value?.course_app ?? "");
  const [categoryId, setCategoryId] = useState(value?.category_id ?? "");
  const [durationDays, setDurationDays] = useState(
    value?.duration_minutes == null && value ? "" : String(value?.duration_days ?? Math.max(1, Math.ceil((value?.duration_minutes ?? 480) / 480)))
  );
  const [level, setLevel] = useState<Exclude<CourseValue["level"], null>>(value?.level ?? "BEGINNER");
  const [status, setStatus] = useState<Exclude<CourseValue["status"], "UNASSIGNED">>(value?.status === "INACTIVE" ? "INACTIVE" : "ACTIVE");
  const [file, setFile] = useState<File | null>(null);
  const [newOutlineFile, setNewOutlineFile] = useState<File | null>(null);
  const [materialBookId, setMaterialBookId] = useState("");
  const [outlineAssignments, setOutlineAssignments] = useState<Record<string, string>>({});
  const [practiceAssignments, setPracticeAssignments] = useState<Record<string, string>>({});
  const [practiceDrafts, setPracticeDrafts] = useState<PracticeDraft[]>([]);
  const [removedPracticeFileIds, setRemovedPracticeFileIds] = useState<string[]>([]);
  const [localError, setLocalError] = useState<string | null>(null);
  const existingBooks = value?.books?.length
    ? value.books
    : value?.latest_book
      ? [value.latest_book]
      : [];
  const addPracticeFiles = (files: File[]) => {
    setLocalError(null);
    if (files.length)
      setPracticeDrafts((items) => [
        ...items,
        ...files.map((file) => ({ key: crypto.randomUUID(), kind: "UPLOAD" as const, file })),
      ]);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setLocalError(null);
    let book: CoursePayload["book"];
    if (file) {
      const lowerName = file.name.toLowerCase();
      const isPdf = file.type === "application/pdf" || lowerName.endsWith(".pdf");
      if (!isPdf || !lowerName.endsWith(".pdf")) {
        setLocalError("Choose a PDF file.");
        return;
      }
      try {
        book = { kind: "UPLOAD", fileName: file.name, contentBase64: await fileAsBase64(file) };
      } catch (cause) {
        setLocalError(cause instanceof Error ? cause.message : "Unable to read the book file.");
        return;
      }
    }
    const practiceFilesToAdd: NonNullable<CoursePayload["practiceFilesToAdd"]> = practiceDrafts.map((item) => ({
      kind: "UPLOAD" as const,
      file: item.file,
    }));
    if (newOutlineFile && (!newOutlineFile.name.toLowerCase().endsWith(".pdf") || (newOutlineFile.type && newOutlineFile.type !== "application/pdf"))) {
      setLocalError("Course Outline must be a PDF file.");
      return;
    }
    onSubmit({
      courseCode: courseCode.trim(),
      name: name.trim(),
      courseApp: courseApp.trim(),
      categoryId,
      durationDays: Number(durationDays),
      level,
      ...(value && value.status !== "UNASSIGNED" ? { status } : {}),
      ...(book ? { book } : {}),
      ...(materialBookId ? { materialBookId } : {}),
      outlineAssignments: Object.entries(outlineAssignments).filter(([, bookId]) => bookId).map(([outlineId, bookId]) => ({ outlineId, bookId })),
      practiceAssignments: Object.entries(practiceAssignments).filter(([, bookId]) => bookId).map(([fileId, bookId]) => ({ fileId, bookId })),
      ...(newOutlineFile ? { outlineToAdd: newOutlineFile } : {}),
      ...(practiceFilesToAdd.length ? { practiceFilesToAdd } : {}),
      ...(removedPracticeFileIds.length ? { practiceFileIdsToRemove: removedPracticeFileIds } : {}),
    });
  };

  return (
    <Modal
      open
      onClose={() => {
        if (!busy) onClose();
      }}
      className="max-h-[calc(100vh-2rem)] w-full max-w-md overflow-y-auto"
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="course-dialog-title"
        onSubmit={(event) => void submit(event)}
      >
        <header className="mb-6 flex items-start justify-between">
          <h2 id="course-dialog-title" className="text-2xl font-medium text-gray-600">
            {value ? "Edit Course" : "Add Course"}
          </h2>
          <IconButton label="Close" icon="close" onClick={onClose} disabled={busy} />
        </header>

        {(error || localError) && (
          <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
            {localError ?? error}
          </p>
        )}

        <Input
          label="Course Code *"
          required
          maxLength={50}
          value={courseCode}
          onChange={(event) => setCourseCode(event.target.value)}
          placeholder="Example: CRS-PY-02"
          containerClassName="mb-4"
          className="border-rose-600"
        />
        <Input
          label="Course Name *"
          autoFocus={!value}
          required
          maxLength={150}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Example: Python for Data Science"
          containerClassName="mb-4"
          className="border-rose-600"
        />
        <Input
          label="Course App"
          maxLength={255}
          value={courseApp}
          onChange={(event) => setCourseApp(event.target.value)}
          placeholder="Enter Course App"
          containerClassName="mb-4"
          className="border-rose-600"
        />
        <Dropdown
          label="Product Type *"
          required
          searchable
          searchPlaceholder="Search Product Type..."
          value={categoryId}
          onChange={setCategoryId}
          placeholder="Pick a Product Type"
          options={categories.map((category) => ({ value: category.id, label: `${category.product_type} - ${category.product_type_label}` }))}
          containerClassName="mb-4"
          className="border-rose-600"
        />
        <NumberInput
          label="Duration (Days) *"
          required
          min={1}
          max={365}
          step={1}
          value={durationDays}
          onChange={(event) => setDurationDays(event.target.value)}
          onValueChange={(val) => setDurationDays(val !== null ? String(val) : "")}
          containerClassName="mb-4"
          className="border-rose-600"
        />
        <Dropdown
          label="Course Level *"
          required
          value={level}
          onChange={(next) => setLevel(next as Exclude<CourseValue["level"], null>)}
          options={[
            { value: "BEGINNER", label: "Fundamental" },
            { value: "INTERMEDIATE", label: "Intermediate" },
            { value: "ADVANCED", label: "Advanced" },
          ]}
          containerClassName="mb-4"
          className="border-rose-600"
        />
        {value && value.status !== "UNASSIGNED" && (
          <Dropdown
            label="Status *"
            value={status}
            onChange={(next) => setStatus(next as Exclude<CourseValue["status"], "UNASSIGNED">)}
            options={[
              { value: "ACTIVE", label: "Active" },
              { value: "INACTIVE", label: "Inactive" },
            ]}
            containerClassName="mb-4"
            className="border-rose-600"
          />
        )}
        <section className="mb-6 rounded-xl bg-white p-3">
          <h3 className="mb-2 text-sm text-gray-600">Book</h3>
          <DropBox
            label={null}
            description="PDF only"
            file={file}
            onFileChange={(nextFile) => {
              setFile(nextFile);
              if (!nextFile && existingBooks.length === 0) {
                setNewOutlineFile(null);
                setPracticeDrafts([]);
              }
            }}
            accept="application/pdf,.pdf"
            showFilePreview={true}
            dropMessage={
              <span className="text-sm text-gray-600 font-sans">
                Drag / Drop book PDF here or <span className="text-rose-600 font-medium">Choose from Computer</span>
              </span>
            }
          />
          {/* Existing Book Versions List */}
          {existingBooks.length > 0 && (
              <div className="mt-3 space-y-2">
                <span className="text-xs font-medium text-gray-600 font-sans">
                  Existing Book Versions ({existingBooks.length})
                </span>
                <ul className="space-y-2 font-sans">
                  {existingBooks.map((book, index) => (
                    <li
                      key={book.id}
                      className="flex flex-wrap items-center gap-3 rounded-xl border border-rose-50 bg-[#FFFAFB] p-2.5 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]"
                    >
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-600">
                        <LordIcon src="file-text" size={18} colors="primary:#2563eb,secondary:#3b82f6" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="font-medium text-xs text-gray-700 font-sans">{book.version}</p>
                          {index === 0 && (
                            <span className="rounded-full bg-blue-500/10 px-2 py-0.5 text-[10px] font-medium text-blue-600">
                              Latest
                            </span>
                          )}
                        </div>
                        <p className="truncate text-[11px] text-zinc-500 font-sans">{book.url}</p>
                      </div>
                      <a
                        href={book.download_url ?? book.url}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Open ${book.version}`}
                        className="flex size-7 items-center justify-center rounded-full text-blue-600 hover:bg-blue-50"
                      >
                        <LordIcon src="arrow-right" size={15} colors="primary:#2563eb,secondary:#3b82f6" />
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
          )}
        </section>
        <>
        {existingBooks.length > 0 && <Dropdown
          label="Attach new materials to Book"
          value={materialBookId}
          onChange={setMaterialBookId}
          options={[{ value: "", label: "Keep unassigned for now" }, ...existingBooks.map((book, index) => ({ value: book.id, label: `Book ${book.version || index + 1}` }))]}
          containerClassName="mb-4"
          className="border-rose-600"
        />}
        <section className="mb-6 rounded-xl bg-white p-3">
          <h3 className="mb-2 text-sm text-gray-600">Course Outline</h3>
          <p className="mb-2 text-xs text-zinc-500">Upload the training outline for this Book.</p>
          <DropBox
            label={null}
            description="PDF only"
            file={newOutlineFile}
            onFileChange={setNewOutlineFile}
            accept="application/pdf,.pdf"
            showFilePreview
            dropMessage={<span className="text-sm text-gray-600 font-sans">Drag / Drop Outline PDF here or <span className="text-rose-600 font-medium">Choose from Computer</span></span>}
          />
          {value?.outlines?.length ? (
            <ul className="mt-3 space-y-2 font-sans">
              {value.outlines.map((outline, index) => (
                <li key={outline.id} className="flex items-center gap-3 rounded-xl border border-rose-50 bg-[#FFFAFB] p-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-gray-700">{outline.version}</span>
                      {index === 0 && <span className="rounded-full bg-blue-500/10 px-2 py-0.5 text-[10px] font-medium text-blue-600">Latest</span>}
                    </div>
                    <p className="truncate text-[11px] text-zinc-500">{outline.file_name}</p>
                  </div>
                  {!outline.book_id && existingBooks.length > 0 && <Dropdown label="Assign outline to Book" value={outlineAssignments[outline.id] ?? ""} onChange={(bookId) => setOutlineAssignments((items) => ({ ...items, [outline.id]: bookId }))} options={[{ value: "", label: "Unassigned" }, ...existingBooks.map((book, i) => ({ value: book.id, label: `Book ${book.version || i + 1}` }))]} containerClassName="w-44" className="border-rose-600" />}
                  <a href={outline.download_url ?? undefined} target="_blank" rel="noreferrer" className="text-xs text-blue-600 hover:underline">Open</a>
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-xs text-zinc-500">No Course Outline uploaded.</p>}
          {newOutlineFile && <p className="mt-2 text-xs text-rose-600">Saving this file adds a new Outline version and keeps earlier versions.</p>}
        </section>
        <section className="mb-6 rounded-xl bg-white p-3">
          <h3 className="mb-2 text-sm text-gray-600">Practice File</h3>
          <DropBox
            label={null}
            description="Multiple files"
            multiple
            onFilesChange={addPracticeFiles}
            showFilePreview={false}
            dropMessage={
              <span className="text-sm text-gray-600 font-sans">
                Drag / Drop files here or <span className="text-rose-600 font-medium">Choose files from Computer</span>
              </span>
            }
          />
          {value?.practice_files?.length || practiceDrafts.length ? (
            <ul className="mt-3 space-y-2 font-sans">
              {value?.practice_files?.map((file) => {
                const removed = removedPracticeFileIds.includes(file.id);
                return (
                  <li
                    key={file.id}
                    className={`flex items-center gap-3 rounded-xl border border-rose-50 bg-neutral-50 p-2.5 text-sm ${
                      removed ? "opacity-50" : ""
                    }`}
                  >
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600">
                      <LordIcon src="file-text" size={18} colors="primary:#de1641,secondary:#de1641" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <a
                        className="truncate text-xs font-medium text-gray-700 hover:text-rose-600 hover:underline block font-sans"
                        href={file.download_url ?? file.url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {file.name}
                      </a>
                      <span className="text-[10px] text-zinc-500 font-sans">
                        {file.source_type === "URL" ? "External Link" : "Stored File"}
                      </span>
                    </div>
                    {!file.book_id && existingBooks.length > 0 && <Dropdown label="Assign practice file to Book" value={practiceAssignments[file.id] ?? ""} onChange={(bookId) => setPracticeAssignments((items) => ({ ...items, [file.id]: bookId }))} options={[{ value: "", label: "Unassigned" }, ...existingBooks.map((book, i) => ({ value: book.id, label: `Book ${book.version || i + 1}` }))]} containerClassName="w-44" className="border-rose-600" />}
                    <IconButton
                      label={removed ? "Undo removal" : "Remove file"}
                      icon={removed ? "rotate" : "trash"}
                      variant={removed ? "default" : "destructive"}
                      size="sm"
                      onClick={() =>
                        setRemovedPracticeFileIds((ids) =>
                          removed ? ids.filter((id) => id !== file.id) : [...ids, file.id]
                        )
                      }
                    />
                  </li>
                );
              })}
              {practiceDrafts.map((item) => (
                <li
                  key={item.key}
                  className="flex items-center gap-3 rounded-xl border border-rose-50 bg-neutral-50 p-2.5 text-sm font-sans"
                >
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600">
                    <LordIcon
                      src="file-text"
                      size={18}
                      colors="primary:#de1641,secondary:#de1641"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="truncate text-xs font-medium text-gray-700 block font-sans">
                      {item.file.name}
                    </span>
                    <span className="text-[10px] font-medium text-rose-600 font-sans">
                      {formatDropBoxFileSize(item.file.size)}
                    </span>
                  </div>
                  <IconButton
                    label={`Remove ${item.file.name}`}
                    icon="trash"
                    variant="destructive"
                    size="sm"
                    onClick={() => setPracticeDrafts((items) => items.filter((draft) => draft.key !== item.key))}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-xs text-zinc-500 font-sans">No Practice File added.</p>
          )}
        </section>
        </>
        {!value && (
          <InfoBox className="mb-6">
            PDF books are stored in course storage. Previous book versions remain available for Training to select.
          </InfoBox>
        )}
        <footer className="flex justify-end gap-3">
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="submit"
            rightIcon={value ? "floppy-disk" : "plus"}
            disabled={busy || !courseCode.trim() || !name.trim() || !categoryId || !Number(durationDays)}
          >
            {busy ? "Saving…" : value ? "Save Course" : "Add Course"}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}
