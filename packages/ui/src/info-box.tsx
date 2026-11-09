"use client";

import React, { type ReactNode } from "react";
import { LordIcon, type LordIconName } from "./lord-icon";

export type InfoBoxVariant = "default" | "destructive";

export interface InfoBoxProps {
  title?: string;
  variant?: InfoBoxVariant;
  icon?: LordIconName;
  children: ReactNode;
  className?: string;
}

export function InfoBox({
  title,
  variant = "default",
  icon = "info-circle",
  children,
  className = "",
}: InfoBoxProps) {
  const isDestructive = variant === "destructive";

  const containerStyle = isDestructive
    ? "border-red-500 bg-red-500/10 [border-dasharray:10px]"
    : "border-blue-500 bg-blue-500/10 [border-dasharray:10px]";

  const iconColors = isDestructive
    ? "primary:#ef4444,secondary:#ef4444"
    : "primary:#3b82f6,secondary:#3b82f6";

  const titleColor = isDestructive ? "text-red-600" : "text-blue-600";
  const defaultTextColor = isDestructive ? "text-red-600" : "text-blue-600";

  return (
    <div
      role="note"
      className={`w-full p-3 rounded-xl border border-dashed font-sans ${containerStyle} ${
        title ? "flex flex-col gap-1.5" : "inline-flex items-start gap-2.5"
      } ${className}`}
    >
      {title ? (
        <>
          <div className={`flex items-center gap-1.5 text-sm font-medium ${titleColor}`}>
            <LordIcon src={icon} size={18} colors={iconColors} />
            <span>{title}</span>
          </div>
          <div className="text-xs font-normal text-slate-900/70 font-sans leading-relaxed">
            {children}
          </div>
        </>
      ) : (
        <>
          <div className="shrink-0 mt-0.5">
            <LordIcon src={icon} size={18} colors={iconColors} />
          </div>
          <div className={`text-xs font-normal font-sans leading-relaxed ${defaultTextColor}`}>
            {children}
          </div>
        </>
      )}
    </div>
  );
}

