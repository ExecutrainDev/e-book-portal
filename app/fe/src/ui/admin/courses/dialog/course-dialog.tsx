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

export type CourseSyllabus = { id: string; url: string; download_url?: string | null; version: string; created_at?: string };
export type CoursePracticeFile = { id: string; name: string; url: string; download_url?: string | null; source_type: "URL" | "UPLOAD"; created_at?: string };
export type CourseValue = {
  id: string;
  course_code: string | null;
  name: string;
  category_id: string | null;
  category_name: string | null;
  duration_minutes: number | null;
  duration_days?: number | null;
  level: "BEGINNER" | "INTERMEDIATE" | "ADVANCED" | null;
  status: "ACTIVE" | "INACTIVE" | "UNASSIGNED";
  latest_syllabus: CourseSyllabus | null;
  syllabus_version_count: number;
  syllabuses?: CourseSyllabus[];
  practice_files?: CoursePracticeFile[];
};
export type CoursePayload = {
  courseCode: string;
  name: string;
  categoryId: string;
  durationDays: number;
  level: Exclude<CourseValue["level"], null>;
  status?: Exclude<CourseValue["status"], "UNASSIGNED">;
  syllabus?: { kind: "URL"; url: string } | { kind: "UPLOAD"; fileName: string; contentBase64: string };
  practiceFilesToAdd?: Array<{ kind: "URL"; url: string } | { kind: "UPLOAD"; file: File }>;
  practiceFileIdsToRemove?: string[];
};
type CategoryOption = { id: string; name: string; category_code: string };
type PracticeDraft = { key: string; kind: "UPLOAD"; file: File } | { key: string; kind: "URL"; url: string; name: string };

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
  const [categoryId, setCategoryId] = useState(value?.category_id ?? "");
  const [durationDays, setDurationDays] = useState(
    value?.duration_minutes == null && value ? "" : String(value?.duration_days ?? Math.max(1, Math.ceil((value?.duration_minutes ?? 480) / 480)))
  );
  const [level, setLevel] = useState<Exclude<CourseValue["level"], null>>(value?.level ?? "BEGINNER");
  const [status, setStatus] = useState<Exclude<CourseValue["status"], "UNASSIGNED">>(value?.status === "INACTIVE" ? "INACTIVE" : "ACTIVE");
  const [syllabusKind, setSyllabusKind] = useState<"UPLOAD" | "URL">("UPLOAD");
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState("");
  const [practiceKind, setPracticeKind] = useState<"UPLOAD" | "URL">("UPLOAD");
  const [practiceDrafts, setPracticeDrafts] = useState<PracticeDraft[]>([]);
  const [practiceUrl, setPracticeUrl] = useState("");
  const [removedPracticeFileIds, setRemovedPracticeFileIds] = useState<string[]>([]);
  const [localError, setLocalError] = useState<string | null>(null);

  const addPracticeFiles = (files: File[]) => {
    const oversized = files.filter((item) => item.size > 10 * 1024 * 1024);
    if (oversized.length)
      setLocalError(`These files exceed the 10 MB per-file limit: ${oversized.map((item) => item.name).join(", ")}.`);
    else setLocalError(null);
    const accepted = files.filter((item) => item.size <= 10 * 1024 * 1024);
    if (accepted.length)
      setPracticeDrafts((items) => [
        ...items,
        ...accepted.map((file) => ({ key: crypto.randomUUID(), kind: "UPLOAD" as const, file })),
      ]);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setLocalError(null);
    let syllabus: CoursePayload["syllabus"];
    if (syllabusKind === "UPLOAD" && file) {
      if (file.size > 10 * 1024 * 1024) {
        setLocalError("PDF size must be 10 MB or less.");
        return;
      }
      if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
        setLocalError("Choose a PDF file.");
        return;
      }
      try {
        syllabus = { kind: "UPLOAD", fileName: file.name, contentBase64: await fileAsBase64(file) };
      } catch (cause) {
        setLocalError(cause instanceof Error ? cause.message : "Unable to read the PDF.");
        return;
      }
    } else if (syllabusKind === "URL" && url.trim()) syllabus = { kind: "URL", url: url.trim() };
    const practiceFilesToAdd: NonNullable<CoursePayload["practiceFilesToAdd"]> = practiceDrafts.map((item) =>
      item.kind === "URL" ? { kind: "URL", url: item.url } : { kind: "UPLOAD", file: item.file }
    );
    onSubmit({
      courseCode: courseCode.trim(),
      name: name.trim(),
      categoryId,
      durationDays: Number(durationDays),
      level,
      ...(value && value.status !== "UNASSIGNED" ? { status } : {}),
      ...(syllabus ? { syllabus } : {}),
      ...(practiceFilesToAdd.length ? { practiceFilesToAdd } : {}),
      ...(removedPracticeFileIds.length ? { practiceFileIdsToRemove: removedPracticeFileIds } : {}),
    });
  };

  const addPracticeUrl = () => {
    const trimmed = practiceUrl.trim();
    if (!trimmed) return;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error();
      const pathPart = parsed.pathname.split("/").filter(Boolean).pop() ?? parsed.hostname;
      let name = pathPart;
      try {
        name = decodeURIComponent(pathPart);
      } catch {
        /* Keep the encoded URL path as a readable fallback. */
      }
      setPracticeDrafts((items) => [...items, { key: crypto.randomUUID(), kind: "URL", url: parsed.toString(), name }]);
      setPracticeUrl("");
      setLocalError(null);
    } catch {
      setLocalError("Enter a valid HTTP or HTTPS Practice File URL.");
    }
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
        <Dropdown
          label="Category *"
          required
          searchable
          searchPlaceholder="Search Category..."
          value={categoryId}
          onChange={setCategoryId}
          placeholder="Pick a Category"
          options={categories.map((category) => ({ value: category.id, label: category.name }))}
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
          <h3 className="mb-2 text-sm text-gray-600">Syllabus</h3>
          <div className="mb-3 flex rounded-full border border-rose-600 bg-neutral-50 p-1">
            <Button
              type="button"
              size="sm"
              variant={syllabusKind === "UPLOAD" ? "primary" : "ghost"}
              className="flex-1"
              leftIcon="upload"
              onClick={() => setSyllabusKind("UPLOAD")}
            >
              Upload Syllabus
            </Button>
            <Button
              type="button"
              size="sm"
              variant={syllabusKind === "URL" ? "primary" : "ghost"}
              className="flex-1"
              leftIcon="link"
              onClick={() => setSyllabusKind("URL")}
            >
              Via URL
            </Button>
          </div>
          {syllabusKind === "UPLOAD" ? (
            <DropBox
              label={null}
              description="PDF, maximum 10 MB"
              file={file}
              onFileChange={setFile}
              accept="application/pdf,.pdf"
              showFilePreview={true}
              dropMessage={
                <span className="text-sm text-gray-600 font-sans">
                  Drag / Drop syllabus PDF here or <span className="text-rose-600 font-medium">Choose from Computer</span>
                </span>
              }
            />
          ) : (
            <Input
              label="Syllabus URL"
              type="url"
              maxLength={2048}
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://example.com/syllabus.pdf"
              className="border-rose-600"
            />
          )}

          {/* Existing Syllabus Versions List */}
          {(() => {
            const existingSyllabuses = value?.syllabuses?.length
              ? value.syllabuses
              : value?.latest_syllabus
              ? [value.latest_syllabus]
              : [];
            if (!existingSyllabuses.length) return null;
            return (
              <div className="mt-3 space-y-2">
                <span className="text-xs font-medium text-gray-600 font-sans">
                  Existing Syllabus Versions ({existingSyllabuses.length})
                </span>
                <ul className="space-y-2 font-sans">
                  {existingSyllabuses.map((syllabus, index) => (
                    <li
                      key={syllabus.id}
                      className="flex items-center gap-3 rounded-xl border border-rose-50 bg-[#FFFAFB] p-2.5 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]"
                    >
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-600">
                        <LordIcon src="file-text" size={18} colors="primary:#2563eb,secondary:#3b82f6" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="font-medium text-xs text-gray-700 font-sans">{syllabus.version}</p>
                          {index === 0 && (
                            <span className="rounded-full bg-blue-500/10 px-2 py-0.5 text-[10px] font-medium text-blue-600">
                              Latest
                            </span>
                          )}
                        </div>
                        <p className="truncate text-[11px] text-zinc-500 font-sans">{syllabus.url}</p>
                      </div>
                      <a
                        href={syllabus.download_url ?? syllabus.url}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Open ${syllabus.version}`}
                        className="flex size-7 items-center justify-center rounded-full text-blue-600 hover:bg-blue-50"
                      >
                        <LordIcon src="arrow-right" size={15} colors="primary:#2563eb,secondary:#3b82f6" />
                      </a>
                    </li>
                  ))}
                </ul>
                <p className="text-[11px] text-zinc-500 font-sans">
                  Adding a new syllabus above will create a new version and keep older versions.
                </p>
              </div>
            );
          })()}
        </section>
        <section className="mb-6 rounded-xl bg-white p-3">
          <h3 className="mb-2 text-sm text-gray-600">Practice File</h3>
          <div className="mb-3 flex rounded-full border border-rose-600 bg-neutral-50 p-1">
            <Button
              type="button"
              size="sm"
              variant={practiceKind === "UPLOAD" ? "primary" : "ghost"}
              className="flex-1"
              leftIcon="upload"
              onClick={() => setPracticeKind("UPLOAD")}
            >
              Upload File
            </Button>
            <Button
              type="button"
              size="sm"
              variant={practiceKind === "URL" ? "primary" : "ghost"}
              className="flex-1"
              leftIcon="link"
              onClick={() => setPracticeKind("URL")}
            >
              Via URL
            </Button>
          </div>
          {practiceKind === "UPLOAD" ? (
            <DropBox
              label={null}
              description="Multiple files, maximum 10 MB each"
              multiple
              onFilesChange={addPracticeFiles}
              showFilePreview={false}
              dropMessage={
                <span className="text-sm text-gray-600 font-sans">
                  Drag / Drop files here or <span className="text-rose-600 font-medium">Choose files from Computer</span>
                </span>
              }
            />
          ) : (
            <div className="flex gap-2">
              <Input
                aria-label="Practice File URL"
                type="url"
                maxLength={2048}
                value={practiceUrl}
                onChange={(event) => setPracticeUrl(event.target.value)}
                placeholder="https://example.com/practice-file"
                containerClassName="min-w-0 flex-1"
                className="border-rose-600"
              />
              <Button type="button" size="sm" onClick={addPracticeUrl} disabled={!practiceUrl.trim()} leftIcon="plus">
                Add URL
              </Button>
            </div>
          )}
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
                      src={item.kind === "UPLOAD" ? "file-text" : "link"}
                      size={18}
                      colors="primary:#de1641,secondary:#de1641"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="truncate text-xs font-medium text-gray-700 block font-sans">
                      {item.kind === "UPLOAD" ? item.file.name : item.name}
                    </span>
                    <span className="text-[10px] font-medium text-rose-600 font-sans">
                      {item.kind === "UPLOAD" ? formatDropBoxFileSize(item.file.size) : item.url}
                    </span>
                  </div>
                  <IconButton
                    label={`Remove ${item.kind === "UPLOAD" ? item.file.name : item.name}`}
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
        {!value && (
          <InfoBox className="mb-6">
            A PDF is stored in Cloudinary. Previous syllabus versions remain available for Training to select.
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
