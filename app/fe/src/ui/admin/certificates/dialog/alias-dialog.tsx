"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@mis/ui/button";
import { IconButton } from "@mis/ui/icon-button";
import { Input } from "@mis/ui/input";

export type CourseAlias = {
  id: string;
  courseName: string;
  aliasName: string;
  usedSince: string;
};

export function AliasDialog({
  value,
  busy = false,
  onClose,
  onSubmit,
}: {
  value?: CourseAlias | null;
  busy?: boolean;
  onClose: () => void;
  onSubmit: (data: { courseName: string; aliasName: string; usedSince: string }) => void;
}) {
  const [courseName, setCourseName] = useState(value?.courseName ?? "");
  const [aliasName, setAliasName] = useState(value?.aliasName ?? "");
  const [usedSince, setUsedSince] = useState(value?.usedSince ?? "March 2026");

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [busy, onClose]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!courseName.trim() || !aliasName.trim()) return;
    onSubmit({
      courseName: courseName.trim(),
      aliasName: aliasName.trim(),
      usedSince: usedSince.trim() || "March 2026",
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-3xl border border-rose-50 bg-white p-6 shadow-xl"
      >
        <header className="mb-6 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-medium text-gray-600">
              {value ? "Edit Course Alias" : "Add Course Alias"}
            </h2>
            <p className="mt-1 text-sm text-zinc-500">
              Configure course name printed on student certificates
            </p>
          </div>
          <IconButton label="Close" icon="cross" size="sm" onClick={onClose} disabled={busy} />
        </header>

        <div className="mb-4">
          <Input
            label="Course Within System"
            placeholder="e.g. Advanced Tableau Techniques"
            value={courseName}
            onChange={(e) => setCourseName(e.target.value)}
            required
            autoFocus
          />
        </div>

        <div className="mb-4">
          <Input
            label="Certificate Alias"
            placeholder="e.g. Tableau — Visual Analytics Mastery"
            value={aliasName}
            onChange={(e) => setAliasName(e.target.value)}
            required
          />
        </div>

        <div className="mb-6">
          <Input
            label="Used Since"
            placeholder="e.g. March 2026"
            value={usedSince}
            onChange={(e) => setUsedSince(e.target.value)}
            required
          />
        </div>

        <footer className="flex justify-end gap-3">
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy || !courseName.trim() || !aliasName.trim()}>
            {busy ? "Saving..." : value ? "Save Changes" : "Add Alias"}
          </Button>
        </footer>
      </form>
    </div>
  );
}

