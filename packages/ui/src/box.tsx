"use client";

import type { ChangeEvent, ReactNode } from "react";
import { LordIcon, type LordIconName } from "./lord-icon";
import { DropdownSelect } from "./dropdown-select";

export type BoxOption = {
  label: string;
  value: string;
};

export type BoxProps = {
  label?: ReactNode;
  placeholder?: string;
  value?: string;
  onChange?: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => void;
  type?: string;
  options?: BoxOption[];
  multiline?: boolean;
  rows?: number;
  leftIcon?: ReactNode | LordIconName | (string & {});
  rightIcon?: ReactNode | LordIconName | (string & {});
  className?: string;
  name?: string;
  required?: boolean;
  disabled?: boolean;
};

export function Box({
  label,
  placeholder = "Placeholder",
  value,
  onChange,
  type = "text",
  options,
  multiline = false,
  rows = 3,
  leftIcon,
  rightIcon,
  className = "",
  name,
  required,
  disabled,
}: BoxProps) {
  const controlClass = [
    "group/box flex w-full items-center gap-2 border border-zinc-950/60 bg-neutral-50",
    "transition-colors duration-150",
    "hover:border-sky-600",
    "focus-within:border-sky-600 focus-within:ring-2 focus-within:ring-sky-100",
    multiline ? "min-h-16 items-start rounded-xl p-3" : "h-9 rounded-full px-3",
    disabled ? "opacity-50 cursor-not-allowed" : "",
  ].join(" ");

  const fieldClass = [
    "min-w-0 flex-1 bg-transparent text-sm text-slate-900 outline-none",
    "placeholder:text-zinc-950 placeholder:opacity-40 placeholder:transition-all group-hover/box:placeholder:text-sky-600 group-hover/box:placeholder:opacity-100 disabled:opacity-50",
    className,
  ].join(" ");

  const renderIcon = (icon: ReactNode | LordIconName | (string & {}), position: "left" | "right") => {
    if (!icon) return null;
    if (typeof icon === "string") {
      return (
        <LordIcon
          src={icon as LordIconName}
          size={20}
          trigger="hover"
          target="label,div"
          colors="primary:#6b7280,secondary:#9ca3af"
          className="shrink-0 transition-colors duration-150 group-hover/box:[--lord-icon-primary:#00aeef] group-hover/box:[--lord-icon-secondary:#00aeef] group-focus-within/box:[--lord-icon-primary:#00aeef] group-focus-within/box:[--lord-icon-secondary:#00aeef]"
        />
      );
    }
    return (
      <span className="shrink-0 text-zinc-950/60 transition-colors duration-150 group-hover/box:text-sky-600 group-focus-within/box:text-sky-600">
        {icon}
      </span>
    );
  };

  return (
    <label className="flex min-w-0 flex-col gap-[3px] text-sm font-medium text-gray-600">
      {label && <span>{label}</span>}
      {options ? (
        <DropdownSelect
          name={name}
          value={value}
          onChange={onChange as ((event: ChangeEvent<HTMLSelectElement>) => void) | undefined}
          required={required}
          disabled={disabled}
          placeholder={placeholder}
          leftIcon={leftIcon}
          rightIcon={rightIcon}
          className="w-full"
        >
          <option value="">{placeholder}</option>
          {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </DropdownSelect>
      ) : (
      <span className={controlClass}>
        {renderIcon(leftIcon, "left")}
        {multiline ? (
          <textarea
            name={name}
            value={value}
            onChange={onChange}
            placeholder={placeholder}
            rows={rows}
            required={required}
            disabled={disabled}
            className={`${fieldClass} resize-y`}
          />
        ) : (
          <input
            name={name}
            type={type}
            value={value}
            onChange={onChange}
            placeholder={placeholder}
            required={required}
            disabled={disabled}
            className={`${fieldClass} min-w-0 flex-1`}
          />
        )}
        {renderIcon(rightIcon, "right")}
      </span>
      )}
    </label>
  );
}

