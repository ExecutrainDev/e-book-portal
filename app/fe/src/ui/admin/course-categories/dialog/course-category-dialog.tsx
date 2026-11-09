"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@mis/ui/button";
import { IconButton } from "@mis/ui/icon-button";
import { Input } from "@mis/ui/input";
import { Modal } from "@mis/ui/modal";

export type CourseCategoryFormValue = { id?: string; category_code?: string; name: string };

export function CourseCategoryDialog({
  value,
  busy,
  onClose,
  onSubmit,
}: {
  value: CourseCategoryFormValue;
  busy: boolean;
  onClose: () => void;
  onSubmit: (input: { name: string }) => void;
}) {
  const [name, setName] = useState(value.name);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit({ name: name.trim() });
  };

  return (
    <Modal
      open
      onClose={() => {
        if (!busy) onClose();
      }}
      className="w-full max-w-md"
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="course-category-dialog-title"
        onSubmit={submit}
      >
        <header className="mb-6 flex items-start justify-between gap-4">
          <h2 id="course-category-dialog-title" className="text-2xl font-medium text-gray-600">
            {value.id ? "Edit Course Category" : "Add Course Category"}
          </h2>
          <IconButton label="Close" icon="close" onClick={onClose} disabled={busy} />
        </header>

        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-600">Category Code</label>
          <input
            value={value.category_code ?? "Generated automatically"}
            readOnly
            className="mt-1 h-9 w-full rounded-full border border-rose-100 bg-neutral-50 px-3 text-sm text-slate-500 outline-none"
          />
        </div>

        <Input
          label="Category Name"
          autoFocus
          required
          maxLength={150}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Example: Data Analytics"
          containerClassName="mb-6"
        />

        <footer className="flex justify-end gap-3">
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="submit"
            rightIcon={value.id ? "floppy-disk" : "plus"}
            disabled={busy || !name.trim()}
          >
            {busy ? "Saving…" : value.id ? "Save Changes" : "Add Category"}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}
