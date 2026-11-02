"use client";

import { useId, type ReactNode } from "react";

export interface RadioButtonProps {
  /** Checked state (controlled) */
  checked?: boolean;

  /** Initial checked state (uncontrolled) */
  defaultChecked?: boolean;

  /** Change handler called when selected */
  onChange?: (checked: boolean) => void;

  /** Label rendered next to the radio button */
  label?: ReactNode;

  /** Value string when part of a group */
  value?: string;

  /** Name attribute for HTML form submission */
  name?: string;

  /** Disabled state */
  disabled?: boolean;

  /** Required field */
  required?: boolean;

  /** Custom container class */
  className?: string;

  /** Custom label class */
  labelClassName?: string;

  /** Accessible element ID */
  id?: string;
}

export function RadioButton({
  checked,
  defaultChecked,
  onChange,
  label,
  value,
  name,
  disabled = false,
  required = false,
  className = "",
  labelClassName = "",
  id,
}: RadioButtonProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <label
      htmlFor={inputId}
      className={[
        "inline-flex items-center gap-2 cursor-pointer select-none group/radio",
        disabled ? "cursor-not-allowed opacity-50" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <input
        id={inputId}
        type="radio"
        name={name}
        value={value}
        checked={checked}
        defaultChecked={defaultChecked}
        required={required}
        disabled={disabled}
        onChange={(e) => {
          if (!disabled) {
            onChange?.(e.target.checked);
          }
        }}
        className="sr-only"
      />
      <div
        className={`size-3 rounded-full border border-rose-600 bg-white flex items-center justify-center shrink-0 transition-all ${
          checked ? "border-rose-600" : "group-hover/radio:border-rose-700"
        }`}
      >
        {checked && <div className="size-1.5 rounded-full bg-rose-600" />}
      </div>
      {label && (
        <span
          className={`text-zinc-950/60 text-sm font-normal font-sans transition-colors ${
            checked ? "text-gray-900" : "group-hover/radio:text-zinc-900"
          } ${labelClassName}`}
        >
          {label}
        </span>
      )}
    </label>
  );
}

