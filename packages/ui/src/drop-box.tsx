"use client";

import type { ReactNode } from "react";
import { useRef, useState } from "react";

import { IconButton } from "./icon-button";
import { LordIcon } from "./lord-icon";

export type DropBoxProps = {
  label?: ReactNode;
  description?: string;
  file?: File | null;
  onFileChange?: (file: File | null) => void;
  multiple?: boolean;
  files?: File[];
  onFilesChange?: (files: File[]) => void;
  onRemoveFile?: (index: number) => void;
  showFilePreview?: boolean;
  dropMessage?: ReactNode;
  icon?: ReactNode;
  dropzoneClassName?: string;
  accept?: string;
};

export function formatDropBoxFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function renderDropBoxLabel(label: ReactNode) {
  if (!label) return null;
  if (typeof label === "string") {
    const starMatch = label.match(/^(.*?)\s*\*(\s*.*)$/);
    if (starMatch) {
      return (
        <>
          {starMatch[1]}
          <span className="text-[#de1641] font-semibold"> *</span>
          {starMatch[2]}
        </>
      );
    }
  }
  return label;
}

export function DropBox({
  label = "Label",
  description = "Description",
  file,
  onFileChange,
  multiple = false,
  files,
  onFilesChange,
  onRemoveFile,
  showFilePreview = true,
  dropMessage,
  icon,
  dropzoneClassName,
  accept,
}: DropBoxProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const downloadFile = (targetFile?: File | null) => {
    const f = targetFile ?? file;
    if (!f) return;
    const url = URL.createObjectURL(f);
    const link = document.createElement("a");
    link.href = url;
    link.download = f.name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  const defaultBoxClasses = `group/dropbox relative flex min-h-36 w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border p-6 text-center transition-all duration-200 ${
    dragging
      ? "border-rose-600 bg-rose-50 ring-2 ring-rose-200"
      : "border-rose-200/90 bg-neutral-50 hover:border-rose-500 hover:bg-rose-50/50 hover:shadow-xs"
  }`;

  return (
    <div className="flex flex-col gap-1 font-sans">
      {label && (
        <span className="text-sm text-gray-600 font-sans font-medium">
          {renderDropBoxLabel(label)}
        </span>
      )}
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
              Drag / Drop files here or{" "}
              <span className="text-rose-600 font-medium">Choose files from Computer</span>
            </span>
          )}
        </button>
      ) : (
        /* Uploaded State for Single File */
        <div className="flex items-center gap-3 rounded-xl border border-rose-50 bg-neutral-50 p-3 font-sans">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <LordIcon src="file-text" size={20} colors="primary:#de1641,secondary:#de1641" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-gray-700 font-sans">{file.name}</p>
            <p className="text-xs font-medium text-rose-600 font-sans">
              {formatDropBoxFileSize(file.size)}
            </p>
          </div>
          <IconButton
            label="Download file"
            variant="default"
            size="sm"
            icon="download"
            onClick={() => downloadFile(file)}
          />
          <IconButton
            label="Remove file"
            variant="danger"
            size="sm"
            icon="trash"
            onClick={() => {
              onFileChange?.(null);
              if (inputRef.current) inputRef.current.value = "";
            }}
          />
        </div>
      )}

      {/* Uploaded State for Multiple Files List */}
      {multiple && showFilePreview && files && files.length > 0 && (
        <ul className="mt-2 space-y-2 font-sans">
          {files.map((item, index) => (
            <li
              key={`${item.name}-${index}`}
              className="flex items-center gap-3 rounded-xl border border-rose-50 bg-neutral-50 p-3 font-sans"
            >
              <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600">
                <LordIcon src="file-text" size={20} colors="primary:#de1641,secondary:#de1641" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-gray-700 font-sans">{item.name}</p>
                <p className="text-xs font-medium text-rose-600 font-sans">
                  {formatDropBoxFileSize(item.size)}
                </p>
              </div>
              <IconButton
                label={`Remove ${item.name}`}
                variant="danger"
                size="sm"
                icon="trash"
                onClick={() => onRemoveFile?.(index)}
              />
            </li>
          ))}
        </ul>
      )}

      {description && <span className="text-xs text-zinc-950/60 font-sans">{description}</span>}
    </div>
  );
}
