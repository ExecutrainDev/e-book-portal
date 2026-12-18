"use client";

import { forwardRef, type TextareaHTMLAttributes, type ReactNode } from "react";

export type DescriptionBoxProps = Omit<
  TextareaHTMLAttributes<HTMLTextAreaElement>,
  "size"
> & {
  /** Optional label text above the textarea */
  label?: ReactNode;

  /** Custom classes for the outer container */
  containerClassName?: string;

  /** Minimum height class (default: min-h-[64px]) */
  minHeightClassName?: string;
};

function renderDescriptionBoxLabel(label: ReactNode, required?: boolean) {
  if (!label) return null;
  if (typeof label === "string") {
    const starMatch = label.match(/^(.*?)\s*\*(\s*.*)$/);
    if (starMatch) {
      return (
        <>
          {starMatch[1]}
          <span className="text-[#00aeef] font-semibold"> *</span>
          {starMatch[2]}
        </>
      );
    }
    if (required) {
      return (
        <>
          {label}
          <span className="text-[#00aeef] font-semibold ml-0.5">*</span>
        </>
      );
    }
  }
  return (
    <>
      {label}
      {required && (
        <span className="text-[#00aeef] font-semibold ml-0.5">*</span>
      )}
    </>
  );
}

export const DescriptionBox = forwardRef<
  HTMLTextAreaElement,
  DescriptionBoxProps
>(function DescriptionBox(
  {
    label,
    className = "",
    containerClassName = "",
    minHeightClassName = "min-h-[64px]",
    disabled,
    required,
    ...props
  },
  ref
) {
  return (
    <label className={`block space-y-[3px] ${containerClassName}`}>
      {label && (
        <span className="block text-sm font-normal text-gray-600 font-sans">
          {renderDescriptionBoxLabel(label, required)}
        </span>
      )}

      <div
        className={[
          "group/desc flex flex-col justify-start items-start",
          "rounded-xl border border-zinc-950/20 bg-neutral-50 px-3 py-2.5",
          "transition-colors duration-150",
          "hover:border-sky-600",
          "focus-within:border-sky-600 focus-within:ring-2 focus-within:ring-sky-100 focus-within:bg-white",
          disabled ? "opacity-50 cursor-not-allowed bg-neutral-100" : "",
          className,
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <textarea
          ref={ref}
          disabled={disabled}
          required={required}
          className={[
            "w-full resize-y bg-transparent text-sm text-slate-900 outline-none",
            "placeholder:text-zinc-950/40 placeholder:transition-colors group-hover/desc:placeholder:text-sky-600/70",
            "disabled:cursor-not-allowed font-sans",
            minHeightClassName,
          ]
            .filter(Boolean)
            .join(" ")}
          {...props}
        />
      </div>
    </label>
  );
});

// Also alias descriptionBox for lowercase import preferences
export const descriptionBox = DescriptionBox;

