"use client";

import {
  useRef,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from "react";
import { LordIcon, type LordIconName } from "./lord-icon";

export type TabButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  active?: boolean;
  icon?: LordIconName | (string & {}) | ReactNode;
  children: ReactNode;
  className?: string;
};

/**
 * TabButton matching MIS ExecuTrain design system.
 * Keeps the precise pill sizing: h-8, px-3 py-2, text-xs, rounded-[100px].
 * Automatically triggers the LordIcon animation when hovering anywhere on the button.
 */
export function TabButton({
  active = false,
  icon,
  children,
  className = "",
  disabled,
  onMouseEnter,
  ...props
}: TabButtonProps) {
  const iconRef = useRef<HTMLElement | null>(null);

  const handleMouseEnter = (e: MouseEvent<HTMLButtonElement>) => {
    if (iconRef.current) {
      const el = iconRef.current as HTMLElement & { playFromBeginning?: () => void };
      if (typeof el.playFromBeginning === "function") {
        el.playFromBeginning();
      } else {
        el.dispatchEvent(new Event("mouseenter", { bubbles: true }));
      }
    }
    onMouseEnter?.(e);
  };

  return (
    <button
      type="button"
      disabled={disabled}
      onMouseEnter={handleMouseEnter}
      className={[
        "group inline-flex h-8 items-center gap-2 rounded-[100px] px-3 py-2 text-xs font-medium font-sans leading-none",
        "transition-all duration-200 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500",
        active
          ? "bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-sm hover:to-[#F90237]"
          : "bg-transparent text-rose-600 hover:bg-rose-50 hover:text-rose-700",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      {icon && (
        <span className="flex shrink-0 items-center justify-center leading-none">
          {typeof icon === "string" ? (
            <LordIcon
              ref={iconRef}
              src={icon as LordIconName}
              size={16}
              trigger="hover"
              target="button"
              colors={
                active
                  ? "primary:#ffffff,secondary:#ffffff"
                  : "primary:#de1641,secondary:#de1641"
              }
              className="shrink-0 transition-transform duration-150 group-hover:scale-110"
            />
          ) : (
            icon
          )}
        </span>
      )}
      <span className="font-sans leading-none">{children}</span>
    </button>
  );
}

export type TabListProps = HTMLAttributes<HTMLDivElement> & {
  children: ReactNode;
  className?: string;
};

export function TabList({ children, className = "", ...props }: TabListProps) {
  return (
    <div
      role="tablist"
      className={[
        "inline-flex w-fit items-center gap-2.5 rounded-[100px] border border-rose-600 bg-neutral-50 p-1",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      {children}
    </div>
  );
}

export type TabItem<T extends string = string> = {
  id: T;
  label: ReactNode;
  icon?: LordIconName | (string & {});
};

export type TabsProps<T extends string = string> = {
  tabs: readonly TabItem<T>[];
  activeTab: T;
  onChange: (id: T) => void;
  className?: string;
  tabListClassName?: string;
};

export function Tabs<T extends string = string>({
  tabs,
  activeTab,
  onChange,
  className = "",
  tabListClassName = "",
}: TabsProps<T>) {
  return (
    <div className={className}>
      <TabList className={tabListClassName}>
        {tabs.map((tab) => (
          <TabButton
            key={tab.id}
            active={tab.id === activeTab}
            icon={tab.icon}
            onClick={() => onChange(tab.id)}
          >
            {tab.label}
          </TabButton>
        ))}
      </TabList>
    </div>
  );
}
