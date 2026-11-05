"use client";

import { useId, useState, type ReactNode } from "react";
import { LordIcon } from "./lord-icon";

export interface CheckboxProps {
  /** Checked state (controlled) */
  checked?: boolean;

  /** Initial checked state (uncontrolled) */
  defaultChecked?: boolean;

  /** Change handler called when toggled */
  onChange?: (checked: boolean) => void;

  /** Label rendered next to the checkbox */
  label?: ReactNode;

  /** Name attribute */
  name?: string;

  /** Value attribute */
  value?: string;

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

export function Checkbox({
  checked,
  defaultChecked,
  onChange,
  label,
  name,
  value,
  disabled = false,
  required = false,
  className = "",
  labelClassName = "",
  id,
}: CheckboxProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [internalChecked, setInternalChecked] = useState(Boolean(defaultChecked));
  const isControlled = checked !== undefined;
  const isChecked = isControlled ? Boolean(checked) : internalChecked;

  return (
    <label
      htmlFor={inputId}
      className={[
        "inline-flex items-center gap-2 cursor-pointer select-none group/checkbox",
        disabled ? "cursor-not-allowed opacity-50" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <input
        id={inputId}
        type="checkbox"
        name={name}
        value={value}
        checked={checked}
        defaultChecked={defaultChecked}
        required={required}
        disabled={disabled}
        onChange={(e) => {
          if (!disabled) {
            if (!isControlled) {
              setInternalChecked(e.target.checked);
            }
            onChange?.(e.target.checked);
          }
        }}
        className="sr-only"
      />
      <LordIcon
        src="checklist-circle"
        size={20}
        trigger="hover"
        colors={
          disabled
            ? "primary:#d1d5db,secondary:#d1d5db"
            : isChecked
              ? "primary:#de1641,secondary:#de1641"
              : "primary:#a1a1aa,secondary:#a1a1aa"
        }
        className="shrink-0 transition-colors"
      />
      {label && (
        <span
          className={`text-sm font-normal font-sans transition-colors ${
            isChecked ? "text-gray-900 font-medium" : "text-zinc-950/70 group-hover/checkbox:text-zinc-900"
          } ${labelClassName}`}
        >
          {label}
        </span>
      )}
    </label>
  );
}

