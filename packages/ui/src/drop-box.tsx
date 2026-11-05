"use client";

import type { ReactNode } from "react";
import { useRef, useState } from "react";

import { IconButton } from "./icon-button";
import { LordIcon } from "./lord-icon";

type DropBoxProps = {
  label?: string | null;
  description?: string;
  file?: File | null;
  onFileChange?: (file: File | null) => void;
  multiple?: boolean;
  onFilesChange?: (files: File[]) => void;
  showFilePreview?: boolean;
  dropMessage?: ReactNode;
  icon?: ReactNode;
  dropzoneClassName?: string;
  accept?: string;
};

export function DropBox({
  label = "Label",
  description = "Description",
  file,
  onFileChange,
  multiple = false,
  onFilesChange,
  showFilePreview = true,
  dropMessage,
  icon,
  dropzoneClassName,
  accept,
}: DropBoxProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const downloadFile = () => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  const defaultBoxClasses = `group/dropbox relative flex min-h-36 w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border p-6 text-center transition-all duration-200 ${
    dragging
      ? "border-rose-600 bg-rose-50 ring-2 ring-rose-200"
      : "border-rose-200/90 bg-neutral-50 hover:border-rose-500 hover:bg-rose-50/50 hover:shadow-xs"
  }`;

  return (
    <div className="flex flex-col gap-1">
      {label && <span className="text-sm text-gray-600 font-sans">{label}</span>}
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="sr-only"
        onChange={(event) => {
          const selectedFiles = Array.from(event.target.files ?? []);
          if (multiple) onFilesChange?.(selectedFiles);
          else onFileChange?.(selectedFiles[0] ?? null);
          event.currentTarget.value = "";
        }}
      />
      {!file || !showFilePreview || multiple ? (
        <button
          type="button"
          className={dropzoneClassName ? `${defaultBoxClasses} ${dropzoneClassName}` : defaultBoxClasses}
          onClick={() => inputRef.current?.click()}
          onDragEnter={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragOver={(event) => {
            event.preventDefault();
            event.dataTransfer.dropEffect = "copy";
            setDragging(true);
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            event.stopPropagation();
            setDragging(false);
            const droppedFiles = Array.from(event.dataTransfer.files);
            if (multiple) onFilesChange?.(droppedFiles);
            else onFileChange?.(droppedFiles[0] ?? null);
          }}
        >
          <span className="flex size-10 items-center justify-center rounded-[100px] bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-xs group-hover/dropbox:scale-105 transition-transform duration-200">
            {icon ?? (
              <LordIcon
                src="upload"
                size={20}
                trigger="hover"
                target="button"
                colors="primary:#ffffff,secondary:#ffffff"
              />
            )}
          </span>
          {dropMessage ?? (
            <span className="text-sm text-gray-600 font-sans">
              Tarik / Lepaskan file disini atau{" "}
              <span className="text-rose-600 font-medium">Pilih file Dari Komputer</span>
            </span>
          )}
        </button>
      ) : (
        <div className="flex items-center gap-3 rounded-xl border border-rose-50 bg-neutral-50 p-3">
          <LordIcon src="file-text" size={20} colors="primary:#de1641,secondary:#de1641" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-medium text-gray-600">{file.name}</p>
            <p className="text-sm font-medium text-rose-600">
              {(file.size / 1024 / 1024).toFixed(1)}Mb
            </p>
          </div>
          <IconButton
            label="Download file"
            variant="primary"
            icon="download"
            onClick={downloadFile}
          />
          <IconButton
            label="Remove file"
            variant="danger"
            icon="trash"
            onClick={() => {
              onFileChange?.(null);
              if (inputRef.current) inputRef.current.value = "";
            }}
          />
        </div>
      )}
      {description && <span className="text-sm text-zinc-950/60 font-sans">{description}</span>}
    </div>
  );
}
