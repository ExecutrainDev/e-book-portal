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
        "inline-flex items-center gap-2 select-none group/checkbox",
        disabled ? "cursor-default pointer-events-none" : "cursor-pointer",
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
            ? isChecked
              ? "primary:#00aeef,secondary:#00aeef"
              : "primary:#d1d5db,secondary:#d1d5db"
            : isChecked
              ? "primary:#00aeef,secondary:#00aeef"
              : "primary:#a1a1aa,secondary:#a1a1aa"
        }
        className="shrink-0 transition-colors group-hover/checkbox:[--lord-icon-primary:#00aeef] group-hover/checkbox:[--lord-icon-secondary:#00aeef] group-active/checkbox:[--lord-icon-primary:#00aeef] group-active/checkbox:[--lord-icon-secondary:#00aeef]"
      />
      {label && (
        <span
          className={`text-sm font-normal font-sans transition-colors ${
            disabled
              ? isChecked
                ? "text-gray-800 font-medium"
                : "text-zinc-400"
              : isChecked
                ? "text-[#00aeef] font-medium group-hover/checkbox:text-sky-700 active:text-sky-700"
                : "text-zinc-950/70 group-hover/checkbox:text-[#00aeef] group-active/checkbox:text-[#00aeef]"
          } ${labelClassName}`}
        >
          {label}
        </span>
      )}
    </label>
  );
}

