"use client";

import {
  useState,
  useRef,
  useEffect,
  useCallback,
  useId,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Button } from "./button";
import { LordIcon } from "./lord-icon";

export interface DatePickerProps {
  /** Label displayed above the date picker trigger */
  label?: ReactNode;

  /** Placeholder when no date is selected */
  placeholder?: string;

  /** Selected date value: either "YYYY-MM-DD" or array of "YYYY-MM-DD" */
  value?: string | string[];

  /** Change callback */
  onChange?: (value: string | string[]) => void;

  /** Selection mode: "single" | "multiple" */
  mode?: "single" | "multiple";

  /** Disabled state */
  disabled?: boolean;

  /** Prevent selecting dates before today in Asia/Jakarta. Existing selected dates remain removable. */
  disablePast?: boolean;

  /** Required field indicator */
  required?: boolean;

  /** Custom container class */
  className?: string;

  /** Custom container class alias */
  containerClassName?: string;

  /** Custom trigger class */
  triggerClassName?: string;

  /** Custom popover class */
  popoverClassName?: string;

  /** Placement preference: "auto" | "right" | "bottom" | "bottom-end" */
  placement?: "auto" | "right" | "bottom" | "bottom-end";

  /** Clearable */
  clearable?: boolean;
}

function formatDateDisplay(dates: string[]): string {
  const sorted = [...new Set(dates.filter(Boolean))].sort();
  if (!sorted.length) return "";
  const groups = new Map<string, number[]>();
  for (const value of sorted) {
    const [year, month, day] = value.slice(0, 10).split("-").map(Number);
    const key = `${year}-${String(month).padStart(2, "0")}`;
    groups.set(key, [...(groups.get(key) ?? []), day]);
  }
  const years = new Set([...groups.keys()].map((key) => key.slice(0, 4)));
  const formatted = [...groups.entries()].map(([key, days]) => {
    const [year, month] = key.split("-").map(Number);
    const chunks: string[] = [];
    for (let index = 0; index < days.length; ) {
      let end = index;
      while (end + 1 < days.length && days[end + 1] === days[end] + 1) end += 1;
      chunks.push(end > index ? `${days[index]}–${days[end]}` : String(days[index]));
      index = end + 1;
    }
    const monthName = new Intl.DateTimeFormat("en-US", { month: "short" }).format(
      new Date(year, month - 1, 1),
    );
    return `${chunks.join(", ")} ${monthName}${years.size > 1 ? ` ${year}` : ""}`;
  });
  return `${formatted.join("; ")}${years.size === 1 ? ` ${[...years][0]}` : ""}`;
}

export function DatePicker({
  label,
  placeholder = "Pick a Date / Time",
  value,
  onChange,
  mode = "multiple",
  disabled = false,
  disablePast = false,
  required = false,
  className = "",
  containerClassName = "",
  triggerClassName = "",
  popoverClassName = "",
  placement = "auto",
  clearable = false,
}: DatePickerProps) {
  const generatedId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  useEffect(() => {
    setMounted(true);
  }, []);

  // Normalize selected dates to an array
  const selectedDates: string[] = Array.isArray(value)
    ? value
    : value
      ? [value]
      : [];

  // Active viewing month
  const [viewDate, setViewDate] = useState(() => {
    const first = selectedDates[0] ? new Date(`${selectedDates[0]}T00:00:00`) : new Date();
    return new Date(first.getFullYear(), first.getMonth(), 1);
  });

  const year = viewDate.getFullYear();
  const monthIndex = viewDate.getMonth();
  const firstWeekday = (new Date(year, monthIndex, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  const cells = Array.from(
    { length: Math.ceil((firstWeekday + daysInMonth) / 7) * 7 },
    (_, index) => {
      const day = index - firstWeekday + 1;
      return day > 0 && day <= daysInMonth ? day : null;
    },
  );

  const chosenSet = new Set(selectedDates);
  const dateFor = (day: number) =>
    `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  const todayParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const todayPart = (type: string) => todayParts.find((part) => part.type === type)?.value ?? "";
  const todayStr = `${todayPart("year")}-${todayPart("month")}-${todayPart("day")}`;

  // Position calculation when opening or scrolling
  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const popoverWidth = 290;
    const popoverHeight = 350;

    const spaceRight = window.innerWidth - rect.right;
    const spaceLeft = rect.left;
    const spaceBottom = window.innerHeight - rect.bottom;

    let top: number;
    let left: number;

    // Prefer opening to the right if there's room (>= 300px)
    if (placement === "right" || (placement === "auto" && spaceRight >= popoverWidth + 16)) {
      left = rect.right + 10;
      top = Math.max(12, Math.min(rect.top - 8, window.innerHeight - popoverHeight - 12));
    }
    // Else if there's room on the left
    else if (spaceLeft >= popoverWidth + 16) {
      left = rect.left - popoverWidth - 10;
      top = Math.max(12, Math.min(rect.top - 8, window.innerHeight - popoverHeight - 12));
    }
    // Else if space below
    else if (spaceBottom >= popoverHeight + 16) {
      top = rect.bottom + 6;
      left = Math.max(12, Math.min(rect.left, window.innerWidth - popoverWidth - 12));
    }
    // Else open above
    else {
      top = Math.max(12, rect.top - popoverHeight - 6);
      left = Math.max(12, Math.min(rect.left, window.innerWidth - popoverWidth - 12));
    }

    setCoords({ top, left });
  }, [placement]);

  const handleToggle = () => {
    if (disabled) return;
    if (!isOpen) {
      updatePosition();
    }
    setIsOpen((prev) => !prev);
  };

  useEffect(() => {
    if (isOpen) {
      updatePosition();
    }
  }, [isOpen, updatePosition]);

  // Scroll & Resize listener to reposition
  useEffect(() => {
    if (!isOpen) return;
    const handleScrollOrResize = () => updatePosition();
    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);
    return () => {
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [isOpen, updatePosition]);

  // Click outside listener
  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(event: MouseEvent | TouchEvent) {
      const target = event.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        popoverRef.current &&
        !popoverRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, [isOpen]);

  const toggleDate = (dateStr: string) => {
    if (mode === "single") {
      onChange?.(dateStr);
      setIsOpen(false);
    } else {
      const isAlreadyChosen = chosenSet.has(dateStr);
      const next = isAlreadyChosen
        ? selectedDates.filter((d) => d !== dateStr)
        : [...selectedDates, dateStr].sort();
      onChange?.(next);
    }
  };

  const clearAll = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange?.(mode === "single" ? "" : []);
  };

  const displayText = formatDateDisplay(selectedDates);

  return (
    <div
      ref={containerRef}
      className={`relative flex flex-col gap-[3px] font-sans ${containerClassName} ${className}`}
    >
      {label && (
        <label
          htmlFor={generatedId}
          className="block text-sm font-medium text-gray-600 font-sans cursor-pointer"
          onClick={handleToggle}
        >
          {label}
          {required && <span className="text-[#de1641] font-semibold ml-0.5">*</span>}
        </label>
      )}

      {/* Trigger Button - Matches Dropdown shape and style */}
      <button
        id={generatedId}
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-expanded={isOpen}
        onClick={handleToggle}
        className={[
          "group/date-picker flex h-9 w-full items-center justify-between gap-2",
          "rounded-full border border-rose-600 bg-neutral-50 px-3 text-left text-sm",
          "transition-colors duration-150 outline-none",
          isOpen
            ? "border-rose-600 ring-2 ring-rose-100"
            : "hover:border-rose-600 focus-visible:ring-2 focus-visible:ring-rose-100",
          disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
          triggerClassName,
        ]
          .filter(Boolean)
          .join(" ")}
      >
        {/* Text always black font-sans */}
        <span className="block flex-1 truncate text-sm font-normal text-slate-900 font-sans">
          {displayText || placeholder}
        </span>

        <span className="flex shrink-0 items-center gap-1.5">
          {clearable && selectedDates.length > 0 && !disabled && (
            <span
              role="button"
              tabIndex={0}
              aria-label="Clear date selection"
              onClick={clearAll}
              className="rounded-full p-0.5 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700"
            >
              <LordIcon
                src="cross-circle"
                size={14}
                trigger="hover"
                colors="primary:#9ca3af,secondary:#9ca3af"
                className="shrink-0 transition-colors hover:[--lord-icon-primary:#de1641] hover:[--lord-icon-secondary:#de1641]"
              />
            </span>
          )}

          {/* LordIcon - Grey by default, animates and turns rose-600 on box hover / open */}
          <LordIcon
            src="calendar-dots"
            size={20}
            trigger="hover"
            target="button"
            colors={
              isOpen
                ? "primary:#de1641,secondary:#de1641"
                : "primary:#6b7280,secondary:#9ca3af"
            }
            className={`shrink-0 transition-colors duration-150 ${
              isOpen
                ? "[--lord-icon-primary:#de1641] [--lord-icon-secondary:#de1641]"
                : "group-hover/date-picker:[--lord-icon-primary:#de1641] group-hover/date-picker:[--lord-icon-secondary:#de1641]"
            }`}
          />
        </span>
      </button>

      {/* Popover Calendar Card - Rendered via Portal into body with z-[999999] */}
      {isOpen &&
        mounted &&
        createPortal(
          <div
            ref={popoverRef}
            style={{
              position: "fixed",
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              zIndex: 999999,
            }}
            className={[
              "w-72 rounded-3xl border border-rose-50 bg-white p-3.5 shadow-xl shadow-rose-950/5 backdrop-blur-sm font-sans",
              "flex flex-col gap-2.5 animate-in fade-in zoom-in-95 duration-150",
              popoverClassName,
            ]
              .filter(Boolean)
              .join(" ")}
          >
            {/* Calendar Header */}
            <div className="flex items-center justify-between border-b border-rose-50 pb-2">
              <button
                type="button"
                aria-label="Previous month"
                className="group/prev rounded-full p-1.5 text-zinc-600 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                onClick={() => setViewDate(new Date(year, monthIndex - 1, 1))}
              >
                <LordIcon
                  src="chevron-left"
                  size={16}
                  trigger="hover"
                  target="button"
                  colors="primary:#4b5563,secondary:#6b7280"
                  className="shrink-0 transition-colors group-hover/prev:[--lord-icon-primary:#de1641] group-hover/prev:[--lord-icon-secondary:#de1641]"
                />
              </button>
              <span className="text-sm font-medium text-slate-800 font-sans">
                {new Intl.DateTimeFormat("en-US", {
                  month: "long",
                  year: "numeric",
                }).format(viewDate)}
              </span>
              <button
                type="button"
                aria-label="Next month"
                className="group/next rounded-full p-1.5 text-zinc-600 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                onClick={() => setViewDate(new Date(year, monthIndex + 1, 1))}
              >
                <LordIcon
                  src="chevron-right"
                  size={16}
                  trigger="hover"
                  target="button"
                  colors="primary:#4b5563,secondary:#6b7280"
                  className="shrink-0 transition-colors group-hover/next:[--lord-icon-primary:#de1641] group-hover/next:[--lord-icon-secondary:#de1641]"
                />
              </button>
            </div>

            {/* Day of Week Headers */}
            <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-zinc-400 font-sans">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
                <span className="py-0.5" key={day}>
                  {day}
                </span>
              ))}
            </div>

            {/* Days Grid */}
            <div className="grid grid-cols-7 gap-1">
              {cells.map((day, index) => {
                if (day === null) {
                  return <span aria-hidden="true" key={`empty-${index}`} />;
                }
                const dStr = dateFor(day);
                const isSelected = chosenSet.has(dStr);
                const isToday = dStr === todayStr;
                const isPastDisabled = disablePast && dStr < todayStr && !isSelected;

                return (
                  <button
                    type="button"
                    key={dStr}
                    aria-pressed={isSelected}
                    disabled={isPastDisabled}
                    onClick={() => toggleDate(dStr)}
                    className={`mx-auto flex size-8 items-center justify-center rounded-full text-xs font-sans transition-all ${
                      isPastDisabled
                        ? "cursor-not-allowed text-slate-300"
                        : isSelected
                          ? "bg-radial-[at_50%_0%] from-red-400 to-rose-600 font-medium text-white shadow-sm"
                          : isToday
                            ? "border border-rose-500 font-medium text-rose-600 hover:bg-rose-50"
                            : "text-slate-700 hover:bg-rose-50 hover:text-rose-600"
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>

            {/* Footer Info & Actions */}
            <div className="flex items-center justify-between border-t border-rose-50 pt-2 text-xs text-zinc-950/60 font-sans">
              <span className="truncate pr-2 font-normal">
                {selectedDates.length
                  ? `${selectedDates.length} date(s) selected`
                  : "No date selected"}
              </span>
              <Button
                variant="primary"
                size="sm"
                onClick={() => setIsOpen(false)}
                className="!min-h-0 !h-7 !px-3.5 !text-xs font-sans font-medium"
              >
                Done
              </Button>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
