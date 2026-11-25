"use client";

import React, { type ReactNode } from "react";
import { LordIcon, type LordIconName } from "./lord-icon";

export type InfoBoxVariant = "default" | "destructive" | "solid" | "success";

export interface InfoBoxProps {
  title?: ReactNode;
  variant?: InfoBoxVariant;
  icon?: LordIconName;
  children: ReactNode;
  className?: string;
  action?: ReactNode;
}

export function InfoBox({
  title,
  variant = "default",
  icon = "info",
  children,
  className = "",
  action,
}: InfoBoxProps) {
  const isDestructive = variant === "destructive";
  const isSolid = variant === "solid";
  const isSuccess = variant === "success";

  const containerStyle = isDestructive
    ? "border-red-500 bg-red-500/10 [border-dasharray:10px] border border-dashed rounded-xl"
    : isSuccess
    ? "border-emerald-500 bg-emerald-500/10 [border-dasharray:10px] border border-dashed rounded-xl"
    : isSolid
    ? "outline outline-1 outline-offset-[-1px] outline-blue-500 bg-blue-500/20 rounded-3xl"
    : "border-blue-500 bg-blue-500/10 [border-dasharray:10px] border border-dashed rounded-xl";

  const iconColors = isDestructive
    ? "primary:#ef4444,secondary:#ef4444"
    : isSuccess
    ? "primary:#10b981,secondary:#10b981"
    : "primary:#3b82f6,secondary:#3b82f6";

  const titleColor = isDestructive ? "text-red-600" : isSuccess ? "text-emerald-700" : isSolid ? "text-blue-500" : "text-blue-600";
  const defaultTextColor = isDestructive ? "text-red-600" : isSuccess ? "text-emerald-700" : isSolid ? "text-slate-900/60" : "text-blue-600";

  return (
    <div
      role="note"
      className={`w-full p-3 font-sans ${containerStyle} ${
        title ? "flex flex-col gap-1.5" : "inline-flex items-start gap-2.5"
      } ${className}`}
    >
      {title ? (
        <>
          <div className="flex items-center justify-between gap-3 w-full">
            <div className={`flex items-center gap-1.5 text-sm font-medium ${titleColor}`}>
              <LordIcon src={icon} size={18} colors={iconColors} />
              <span>{title}</span>
            </div>
            {action && <div className="shrink-0">{action}</div>}
          </div>
          <div className={`text-xs font-normal font-sans leading-relaxed ${isSolid ? "text-slate-900/60" : "text-slate-900/70"}`}>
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
