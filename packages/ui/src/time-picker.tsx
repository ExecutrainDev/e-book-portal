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

export interface TimePickerProps {
  /** Label displayed above the time picker trigger */
  label?: ReactNode;

  /** Selected time value (e.g. "08:30 - 17:00 WIB" or "08:30 - 17:00") */
  value?: string;

  /** Change callback */
  onChange?: (value: string) => void;

  /** Placeholder when nothing is selected */
  placeholder?: string;

  /** Disabled state */
  disabled?: boolean;

  /** Required field indicator */
  required?: boolean;

  /** Custom container class */
  className?: string;

  /** Custom trigger class */
  triggerClassName?: string;

  /** Custom popover class */
  popoverClassName?: string;

  /** Clearable */
  clearable?: boolean;
}

const HOURS = Array.from({ length: 16 }, (_, i) => String(i + 7).padStart(2, "0")); // 07 to 22
const MINUTES = ["00", "15", "30", "45"];
const TIMEZONES = ["WIB", "WITA", "WIT"];

const PRESETS = [
  { label: "08:30 – 17:00 (Full Day)", value: "08:30 - 17:00 WIB", startH: "08", startM: "30", endH: "17", endM: "00", tz: "WIB" },
  { label: "09:00 – 16:00 (Standard)", value: "09:00 - 16:00 WIB", startH: "09", startM: "00", endH: "16", endM: "00", tz: "WIB" },
  { label: "08:30 – 12:00 (Morning)", value: "08:30 - 12:00 WIB", startH: "08", startM: "30", endH: "12", endM: "00", tz: "WIB" },
  { label: "13:00 – 17:00 (Afternoon)", value: "13:00 - 17:00 WIB", startH: "13", startM: "00", endH: "17", endM: "00", tz: "WIB" },
];

function parseTimeRange(val?: string) {
  if (!val) return { startH: "08", startM: "30", endH: "17", endM: "00", tz: "WIB" };
  const match = val.match(/(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})(?:\s*(WIB|WITA|WIT))?/i);
  if (match) {
    return {
      startH: match[1].padStart(2, "0"),
      startM: match[2],
      endH: match[3].padStart(2, "0"),
      endM: match[4],
      tz: (match[5] ? match[5].toUpperCase() : "WIB"),
    };
  }
  return { startH: "08", startM: "30", endH: "17", endM: "00", tz: "WIB" };
}

export function TimePicker({
  label,
  value,
  onChange,
  placeholder = "Pick Training Hours",
  disabled = false,
  required = false,
  className = "",
  triggerClassName = "",
  popoverClassName = "",
  clearable = true,
}: TimePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  const initial = parseTimeRange(value);
  const [startHour, setStartHour] = useState(initial.startH);
  const [startMinute, setStartMinute] = useState(initial.startM);
  const [endHour, setEndHour] = useState(initial.endH);
  const [endMinute, setEndMinute] = useState(initial.endM);
  const [timezone, setTimezone] = useState(initial.tz);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const containerId = useId();

  useEffect(() => {
    setMounted(true);
  }, []);

  // Sync internal state when value prop changes
  useEffect(() => {
    if (value) {
      const parsed = parseTimeRange(value);
      setStartHour(parsed.startH);
      setStartMinute(parsed.startM);
      setEndHour(parsed.endH);
      setEndMinute(parsed.endM);
      setTimezone(parsed.tz);
    }
  }, [value]);

  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  const updateCoords = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const popoverWidth = 320;
    const popoverHeight = 360;

    let left = rect.left;
    if (left + popoverWidth > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - popoverWidth - 12);
    }

    let top = rect.bottom + 6;
    if (top + popoverHeight > window.innerHeight - 12) {
      top = Math.max(12, rect.top - popoverHeight - 6);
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
      const target = event.target as Node;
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

    function handleScrollOrResize() {
      updateCoords();
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [isOpen, updateCoords]);

  const applyCustomTime = (sh = startHour, sm = startMinute, eh = endHour, em = endMinute, tz = timezone) => {
    const formatted = `${sh}:${sm} - ${eh}:${em} ${tz}`;
    onChange?.(formatted);
    closePicker();
  };

  const applyPreset = (preset: typeof PRESETS[number]) => {
    setStartHour(preset.startH);
    setStartMinute(preset.startM);
    setEndHour(preset.endH);
    setEndMinute(preset.endM);
    setTimezone(preset.tz);
    onChange?.(preset.value);
    closePicker();
  };

  const clearSelection = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange?.("");
  };

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {label && (
        <label
          htmlFor={containerId}
          className="block text-sm font-medium text-gray-600 font-sans"
        >
          {label} {required && <span className="text-[#de1641] font-semibold">*</span>}
        </label>
      )}

      <button
        ref={triggerRef}
        id={containerId}
        type="button"
        disabled={disabled}
        onClick={() => (isOpen ? closePicker() : openPicker())}
        className={[
          "group/time-picker inline-flex h-9 sm:h-10 w-full items-center justify-between gap-2 rounded-full border border-rose-600 bg-white px-3 sm:px-4 py-2 text-left transition-colors font-sans",
          "focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-700",
          disabled ? "cursor-not-allowed opacity-50 bg-neutral-100 border-gray-300" : "cursor-pointer hover:border-rose-700",
          triggerClassName,
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <span className={`block flex-1 truncate text-sm font-normal font-sans ${value ? "text-slate-900" : "text-zinc-400"}`}>
          {value || placeholder}
        </span>

        <span className="flex shrink-0 items-center gap-1.5">
          {clearable && Boolean(value) && !disabled && (
            <span
              role="button"
              tabIndex={0}
              aria-label="Clear time selection"
              onClick={clearSelection}
              className="rounded-full p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer"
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
        </span>
      </button>

      {/* Popover Card */}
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
              "w-[340px] rounded-3xl border border-rose-50 bg-white p-4 shadow-xl shadow-rose-950/10 backdrop-blur-sm font-sans flex flex-col gap-3.5 animate-in fade-in zoom-in-95 duration-150",
              popoverClassName,
            ]
              .filter(Boolean)
              .join(" ")}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-rose-50 pb-2">
              <div className="flex items-center gap-2">
                <LordIcon src="clock" size={18} colors="primary:#de1641,secondary:#de1641" />
                <span className="text-sm font-medium text-gray-800">Training Hours</span>
              </div>
              <button
                type="button"
                onClick={closePicker}
                className="rounded-full p-1 text-zinc-400 hover:bg-neutral-100 hover:text-zinc-600 transition-colors cursor-pointer"
                aria-label="Close time picker"
              >
                <LordIcon src="close" size={14} colors="primary:#71717a,secondary:#71717a" />
              </button>
            </div>

            {/* Presets */}
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-zinc-500">Quick Presets</span>
              <div className="grid grid-cols-2 gap-1.5">
                {PRESETS.map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className={`rounded-xl border px-2.5 py-1.5 text-left text-xs font-sans transition-all cursor-pointer ${
                      value === preset.value
                        ? "border-rose-600 bg-rose-50 text-rose-700 font-medium shadow-xs"
                        : "border-gray-200 bg-neutral-50/70 text-gray-700 hover:border-rose-300 hover:bg-rose-50/40"
                    }`}
                  >
                    <span className="block font-medium">{preset.value.replace(" WIB", "")}</span>
                    <span className="block text-[10px] text-zinc-500">
                      {preset.label.split("(")[1]?.replace(")", "")}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Hours Selector */}
            <div className="space-y-2 border-t border-rose-50 pt-3">
              <span className="text-xs font-medium text-zinc-500">Custom Hours</span>
              <div className="grid grid-cols-2 gap-3">
                {/* Start Time */}
                <div className="space-y-1">
                  <span className="block text-[11px] font-medium text-gray-600">Start Time</span>
                  <div className="flex items-center gap-1">
                    <select
                      value={startHour}
                      onChange={(e) => setStartHour(e.target.value)}
                      className="h-8 flex-1 rounded-lg border border-gray-200 bg-neutral-50 px-1.5 text-xs text-gray-800 outline-none focus:border-rose-600 focus:bg-white"
                    >
                      {HOURS.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                    <span className="text-xs font-semibold text-zinc-400">:</span>
                    <select
                      value={startMinute}
                      onChange={(e) => setStartMinute(e.target.value)}
                      className="h-8 flex-1 rounded-lg border border-gray-200 bg-neutral-50 px-1.5 text-xs text-gray-800 outline-none focus:border-rose-600 focus:bg-white"
                    >
                      {MINUTES.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* End Time */}
                <div className="space-y-1">
                  <span className="block text-[11px] font-medium text-gray-600">End Time</span>
                  <div className="flex items-center gap-1">
                    <select
                      value={endHour}
                      onChange={(e) => setEndHour(e.target.value)}
                      className="h-8 flex-1 rounded-lg border border-gray-200 bg-neutral-50 px-1.5 text-xs text-gray-800 outline-none focus:border-rose-600 focus:bg-white"
                    >
                      {HOURS.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                    <span className="text-xs font-semibold text-zinc-400">:</span>
                    <select
                      value={endMinute}
                      onChange={(e) => setEndMinute(e.target.value)}
                      className="h-8 flex-1 rounded-lg border border-gray-200 bg-neutral-50 px-1.5 text-xs text-gray-800 outline-none focus:border-rose-600 focus:bg-white"
                    >
                      {MINUTES.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Timezone */}
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] font-medium text-gray-600">Timezone:</span>
                <div className="flex items-center gap-1">
                  {TIMEZONES.map((tz) => (
                    <button
                      key={tz}
                      type="button"
                      onClick={() => setTimezone(tz)}
                      className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                        timezone === tz
                          ? "bg-rose-600 text-white"
                          : "bg-neutral-100 text-gray-600 hover:bg-neutral-200"
                      }`}
                    >
                      {tz}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2 border-t border-rose-50 pt-2.5">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={closePicker}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => applyCustomTime()}
              >
                Set Hours
              </Button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

