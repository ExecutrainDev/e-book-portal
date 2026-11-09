"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@mis/ui/button";
import { IconButton } from "@mis/ui/icon-button";
import { Input } from "@mis/ui/input";
import { Modal } from "@mis/ui/modal";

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
    <Modal
      open
      onClose={() => {
        if (!busy) onClose();
      }}
      className="w-full max-w-md p-6"
    >
      <form
        role="dialog"
        aria-modal="true"
        onSubmit={handleSubmit}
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
          <Button type="submit" rightIcon={value ? "floppy-disk" : "plus"} disabled={busy || !courseName.trim() || !aliasName.trim()}>
            {busy ? "Saving..." : value ? "Save Changes" : "Add Alias"}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}
