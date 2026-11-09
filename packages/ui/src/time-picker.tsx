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
import { Dropdown } from "./dropdown";
import { LordIcon } from "./lord-icon";

export interface TimePickerProps {
  /** Label displayed above the time picker trigger */
  label?: ReactNode;

  /** Selected time value (e.g. "08:30 - 17:00 WIB" or "08:30 - 17:00") */
  value?: string;

  /** Change callback */
  onChange?: (value: string) => void;

  /** Selection mode: "range" (default) or "single" */
  mode?: "range" | "single";

  /** Placeholder when nothing is selected */
  placeholder?: string;

  /** Disabled state */
  disabled?: boolean;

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
}

const TIME_OPTIONS = Array.from({ length: 31 }, (_, i) => {
  const totalMinutes = 7 * 60 + i * 30; // 07:00 to 22:00 in 30-minute intervals
  const h = String(Math.floor(totalMinutes / 60)).padStart(2, "0");
  const m = String(totalMinutes % 60).padStart(2, "0");
  return `${h}:${m}`;
});

function parseTimeRange(val?: string) {
  if (!val) return { start: "08:30", end: "17:00" };
  const match = val.match(/(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/i);
  if (match) {
    return {
      start: match[1],
      end: match[2],
    };
  }
  return { start: "08:30", end: "17:00" };
}

function parseSingleTime(val?: string) {
  if (!val) return "08:30";
  const match = val.match(/(\d{1,2}:\d{2})/);
  return match ? match[1] : "08:30";
}

function ensureOption(list: string[], time: string) {
  if (!time || list.includes(time)) return list;
  return [...list, time].sort();
}

export function TimePicker({
  label,
  value,
  onChange,
  mode = "range",
  placeholder,
  disabled = false,
  required = false,
  className = "",
  containerClassName = "",
  triggerClassName = "",
  popoverClassName = "",
}: TimePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  const initial = parseTimeRange(value);
  const [startTime, setStartTime] = useState(initial.start);
  const [endTime, setEndTime] = useState(initial.end);
  const [singleTime, setSingleTime] = useState(() => parseSingleTime(value));

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const containerId = useId();

  useEffect(() => {
    setMounted(true);
  }, []);

  // Sync internal state when value prop changes
  useEffect(() => {
    if (value) {
      if (mode === "single") {
        setSingleTime(parseSingleTime(value));
      } else {
        const parsed = parseTimeRange(value);
        setStartTime(parsed.start);
        setEndTime(parsed.end);
      }
    }
  }, [value, mode]);

  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  const updateCoords = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const popoverWidth = 280;
    const popoverHeight = 185;

    const spaceRight = window.innerWidth - rect.right;
    const spaceLeft = rect.left;

    let top: number;
    let left: number;

    // Prefer opening to the right if there's room (>= 296px)
    if (spaceRight >= popoverWidth + 16) {
      left = rect.right + 10;
      top = Math.max(12, Math.min(rect.top - 8, window.innerHeight - popoverHeight - 12));
    }
    // Else if there's room on the left
    else if (spaceLeft >= popoverWidth + 16) {
      left = rect.left - popoverWidth - 10;
      top = Math.max(12, Math.min(rect.top - 8, window.innerHeight - popoverHeight - 12));
    }
    // Else fall back to bottom
    else {
      left = Math.max(12, Math.min(rect.left, window.innerWidth - popoverWidth - 12));
      top = Math.max(12, Math.min(rect.bottom + 6, window.innerHeight - popoverHeight - 12));
    }

    setCoords({ top, left });
  }, []);

  const openPicker = () => {
    if (disabled) return;
    updateCoords();
    setIsOpen(true);
  };

  const closePicker = () => {
    setIsOpen(false);
  };

  // Click outside and scroll listener
  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(event: MouseEvent) {
      const target = event.target as HTMLElement;
      // Do not close if clicking inside a dropdown listbox or menu (which is portaled to body)
      if (
        target?.closest?.('[role="listbox"]') ||
        target?.closest?.('[data-portal="dropdown"]') ||
        target?.closest?.(".group\\/dropdown")
      ) {
        return;
      }
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        popoverRef.current &&
        !popoverRef.current.contains(target)
      ) {
        closePicker();
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        closePicker();
      }
    }

    window.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("scroll", updateCoords, true);
    window.addEventListener("resize", updateCoords);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("scroll", updateCoords, true);
      window.removeEventListener("resize", updateCoords);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, updateCoords]);

  const applyCustomTime = () => {
    if (mode === "single") {
      onChange?.(singleTime);
    } else {
      const formatted = `${startTime} - ${endTime} WIB`;
      onChange?.(formatted);
    }
    closePicker();
  };

  const startOptions = ensureOption(TIME_OPTIONS, startTime);
  const endOptions = ensureOption(TIME_OPTIONS, endTime);
  const singleOptions = ensureOption(TIME_OPTIONS, singleTime);

  const defaultPlaceholder = mode === "single" ? "Pick a Time" : "Pick Training Hours";
  const displayPlaceholder = placeholder || defaultPlaceholder;

  return (
    <div className={`flex flex-col gap-1.5 ${containerClassName} ${className}`}>
      {label && (
        <label
          htmlFor={containerId}
          className="block text-sm font-medium text-gray-600 font-sans"
        >
          {label} {required && <span className="text-[#de1641] font-semibold ml-0.5">*</span>}
        </label>
      )}

      {/* Trigger Button - No clear 'X' button */}
      <button
        ref={triggerRef}
        id={containerId}
        type="button"
        disabled={disabled}
        onClick={() => (isOpen ? closePicker() : openPicker())}
        className={[
          "group/time-picker inline-flex h-9 sm:h-10 w-full items-center justify-between gap-2 rounded-full border border-rose-600 bg-white px-3 sm:px-4 py-2 text-left transition-colors font-sans",
          "focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-700",
          disabled
            ? "cursor-not-allowed opacity-50 bg-neutral-100 border-gray-300"
            : "cursor-pointer hover:border-rose-700",
          triggerClassName,
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <span
          className={`block flex-1 truncate text-sm font-normal font-sans ${
            value ? "text-slate-900" : "text-zinc-400"
          }`}
        >
          {value || displayPlaceholder}
        </span>

        <LordIcon
          src="clock"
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
              : "group-hover/time-picker:[--lord-icon-primary:#de1641] group-hover/time-picker:[--lord-icon-secondary:#de1641]"
          }`}
        />
      </button>

      {/* Popover Card - Positioned to the right like DatePicker */}
      {isOpen &&
        mounted &&
        createPortal(
          <div
            ref={popoverRef}
            style={{
              position: "fixed",
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              zIndex: 999990,
            }}
            className={[
              "w-[280px] rounded-2xl border border-rose-50 bg-white p-3.5 shadow-xl shadow-rose-950/10 backdrop-blur-sm font-sans flex flex-col gap-3 animate-in fade-in zoom-in-95 duration-150",
              popoverClassName,
            ]
              .filter(Boolean)
              .join(" ")}
          >
            {/* Header: No 'X' button */}
            <div className="flex items-center gap-2 border-b border-rose-50 pb-2">
              <LordIcon src="clock" size={16} colors="primary:#de1641,secondary:#de1641" />
              <span className="text-sm font-medium text-gray-800">
                {mode === "single" ? (typeof label === "string" ? label : "Pick Time") : "Training Hours"}
              </span>
            </div>

            {/* Custom Hours: Start Time & End Time Dropdowns or Single Time Dropdown */}
            {mode === "single" ? (
              <div className="w-full">
                <Dropdown
                  label={<span className="text-xs font-medium text-gray-600 font-sans">Time</span>}
                  value={singleTime}
                  onChange={(val) => setSingleTime(val)}
                  options={singleOptions.map((t) => ({ label: t, value: t }))}
                  searchable
                  searchPlaceholder="Search time..."
                />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <Dropdown
                  label={<span className="text-xs font-medium text-gray-600 font-sans">Start Time</span>}
                  value={startTime}
                  onChange={(val) => setStartTime(val)}
                  options={startOptions.map((t) => ({ label: t, value: t }))}
                  searchable
                  searchPlaceholder="Search..."
                />
                <Dropdown
                  label={<span className="text-xs font-medium text-gray-600 font-sans">End Time</span>}
                  value={endTime}
                  onChange={(val) => setEndTime(val)}
                  options={endOptions.map((t) => ({ label: t, value: t }))}
                  searchable
                  searchPlaceholder="Search..."
                />
              </div>
            )}

            {/* Actions: Cancel & Set */}
            <div className="flex items-center justify-end gap-2 border-t border-rose-50 pt-2.5">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="!h-7 !px-2.5 !text-xs font-medium font-sans"
                onClick={closePicker}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                className="!h-7 !px-3 !text-xs font-medium font-sans"
                onClick={applyCustomTime}
              >
                {mode === "single" ? "Set Time" : "Set Hours"}
              </Button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
