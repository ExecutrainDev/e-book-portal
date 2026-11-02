"use client";

import { useRef } from "react";
import { CalendarDays } from "lucide-react";
import { Input, type InputProps } from "@mis/ui/input";

type DateInputProps = Omit<InputProps, "type" | "rightIcon" | "onRightIconClick">;

export function DateInput({ onClick, ...props }: DateInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const openPicker = () => {
    const input = inputRef.current as (HTMLInputElement & { showPicker?: () => void }) | null;
    if (!input) return;
    try {
      if (typeof input.showPicker === "function") input.showPicker();
      else input.focus();
    } catch {
      input.focus();
    }
  };

  return <Input
    {...props}
    ref={inputRef}
    type="date"
    lang="en-GB"
    onClick={(event) => { onClick?.(event); openPicker(); }}
    rightIcon={<CalendarDays size={16} />}
    onRightIconClick={openPicker}
    rightIconActionLabel="Open date picker"
    hideNativeDateIcon
  />;
}
