import type { ReactNode } from "react";

type BadgeVariant =
  | "success"
  | "danger"
  | "warning"
  | "neutral"
  | "info"
  | "orange";

type BadgeProps = {
  children: ReactNode;
  variant?: BadgeVariant;
  showDot?: boolean;
  className?: string;
};

const variants: Record<BadgeVariant, string> = {
  success:
    "bg-green-500/20 text-green-500 outline outline-1 outline-offset-[-1px] outline-green-500",

  danger:
    "bg-red-500/10 text-red-500 outline outline-1 outline-offset-[-1px] outline-red-500",

  warning:
    "bg-amber-300/20 text-amber-500 outline outline-1 outline-offset-[-1px] outline-amber-300",

  neutral:
    "bg-zinc-300/20 text-zinc-500 outline outline-1 outline-offset-[-1px] outline-zinc-400",

  info:
    "bg-blue-500/20 text-blue-500 outline outline-1 outline-offset-[-1px] outline-blue-500",

  orange:
    "bg-orange-400/20 text-orange-400 outline outline-1 outline-offset-[-1px] outline-orange-400",
};

export function Badge({
  children,
  variant = "neutral",
  showDot = false,
  className = "",
}: BadgeProps) {
  return (
    <span
      className={[
        "inline-flex items-center",
        "gap-2 rounded-[100px]",
        "px-3 py-1",
        "text-xs font-medium",
        variants[variant],
        className,
      ].join(" ")}
    >
      {showDot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}
