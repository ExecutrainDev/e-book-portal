"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@mis/ui/button";
import { Dropdown } from "@mis/ui/dropdown";
import { IconButton } from "@mis/ui/icon-button";
import { Input } from "@mis/ui/input";
import { Modal } from "@mis/ui/modal";

export const PRODUCT_TYPE_OPTIONS = [
  { value: "A", label: "A - Business User" },
  { value: "B", label: "B - Power User" },
  { value: "C", label: "C - Technical" },
  { value: "D", label: "D - Blended" },
  { value: "E", label: "E - Softskill" },
] as const;

export type CourseProductType = (typeof PRODUCT_TYPE_OPTIONS)[number]["value"];
export type CourseCategoryFormValue = {
  id?: string;
  category_code?: string;
  name: string;
  product_type?: CourseProductType | "";
};

export function CourseCategoryDialog({
  value,
  busy,
  onClose,
  onSubmit,
}: {
  value: CourseCategoryFormValue;
  busy: boolean;
  onClose: () => void;
  onSubmit: (input: { name: string; product_type: CourseProductType }) => void;
}) {
  const [name, setName] = useState(value.name);
  const [productType, setProductType] = useState<string>(value.product_type ?? "");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!productType) return;
    onSubmit({ name: name.trim(), product_type: productType as CourseProductType });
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
          containerClassName="mb-4"
        />

        <Dropdown
          label="Product Type *"
          placeholder="Select Product Type"
          options={[...PRODUCT_TYPE_OPTIONS]}
          value={productType}
          onChange={setProductType}
          disabled={busy}
          containerClassName="mb-6"
        />

        <footer className="flex justify-end gap-3">
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="submit"
            rightIcon={value.id ? "floppy-disk" : "plus"}
            disabled={busy || !name.trim() || !productType}
          >
            {busy ? "Saving…" : value.id ? "Save Changes" : "Add Category"}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}
