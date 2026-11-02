"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@mis/ui/button";
import { IconButton } from "@mis/ui/icon-button";
import { Input } from "@mis/ui/input";

export type CourseCategoryFormValue = { id?: string; category_code?: string; name: string };

export function CourseCategoryDialog({ value, busy, onClose, onSubmit }: {
  value: CourseCategoryFormValue;
  busy: boolean;
  onClose: () => void;
  onSubmit: (input: { name: string }) => void;
}) {
  const [name, setName] = useState(value.name);
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape" && !busy) onClose(); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [busy, onClose]);
  const submit = (event: FormEvent) => { event.preventDefault(); onSubmit({ name: name.trim() }); };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-zinc-950/40 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <form role="dialog" aria-modal="true" aria-labelledby="course-category-dialog-title" onSubmit={submit} className="w-full max-w-md rounded-3xl border border-rose-50 bg-white p-5 shadow-xl">
        <header className="mb-6 flex items-start justify-between gap-4">
          <h2 id="course-category-dialog-title" className="text-2xl font-medium text-gray-600">{value.id ? "Edit Course Category" : "Add Course Category"}</h2>
          <IconButton label="Close" icon="close" onClick={onClose} disabled={busy} />
        </header>
        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-600">Category Code</label>
          <input value={value.category_code ?? "Generated automatically"} readOnly className="mt-1 h-9 w-full rounded-full border border-rose-100 bg-neutral-50 px-3 text-sm text-slate-500 outline-none" />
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
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" rightIcon="plus" disabled={busy || !name.trim()}>{busy ? "Saving…" : value.id ? "Save Changes" : "Add Category"}</Button>
        </footer>
      </form>
    </div>
  );
}
