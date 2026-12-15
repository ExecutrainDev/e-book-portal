"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { IconButton } from "./icon-button";
import { LordIcon } from "./lord-icon";
import { TabButton, TabList } from "./tabs";
import { EmptyState } from "./empty-state";

export type NotificationItem = {
  id: string;
  title: string;
  message: string;
  target_path?: string;
  read_at?: string | null;
  action_taken_at?: string | null;
  tone?: "danger" | "info";
  created_at?: string;
};

type NotificationsModalProps = {
  open: boolean;
  onClose: () => void;
  notifications: readonly NotificationItem[];
  actionRequiredCount?: number;
  actionTakenCount?: number;
  error?: string | null;
  onSelect?: (notification: NotificationItem) => void;
  className?: string;
};

export function NotificationsModal({
  open,
  onClose,
  notifications,
  actionRequiredCount,
  actionTakenCount,
  error,
  onSelect,
  className = "",
}: NotificationsModalProps) {
  const [activeTab, setActiveTab] = useState<"PENDING" | "ACTION_TAKEN">("PENDING");
  const panelRef = useRef<HTMLDivElement | null>(null);

  // Close when clicking outside or pressing Escape (no black layer backdrop)
  useEffect(() => {
    if (!open) return;

    function handleClickOutside(event: MouseEvent | TouchEvent) {
      const target = event.target as Node;
      if (panelRef.current && !panelRef.current.contains(target)) {
        if ((target as Element).closest?.("[data-notifications-trigger]")) {
          return;
        }
        onClose();
      }
    }

    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  const pendingItems = useMemo(
    () => notifications.filter((item) => !item.action_taken_at),
    [notifications]
  );

  const actionTakenItems = useMemo(
    () => notifications.filter((item) => !!item.action_taken_at),
    [notifications]
  );

  const currentItems = activeTab === "PENDING" ? pendingItems : actionTakenItems;

  if (!open) return null;

  return (
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="notifications-title"
        className={[
          "absolute right-0 top-[calc(100%+12px)] z-50",
          "w-[380px] sm:w-[440px] max-w-[calc(100vw-2rem)]",
          "rounded-3xl border border-rose-100 bg-white p-5",
          "shadow-2xl shadow-slate-900/15",
          className,
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <div className="flex flex-col gap-5">
          {/* Header */}
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex flex-1 items-center gap-2">
                <LordIcon
                  src="bell"
                  size={22}
                  trigger="hover"
                  colors="primary:#de1641,secondary:#de1641"
                  className="shrink-0"
                />
                  <h2
                    id="notifications-title"
                    className="font-sans text-base font-medium text-slate-900"
                  >
                    My Notifications
                  </h2>
              </div>
              <IconButton
                label="Close notifications"
                size="sm"
                icon="cross"
                onClick={onClose}
              />
            </div>
            <div className="h-px w-full bg-zinc-950/10" />
          </div>

          {/* Tab switcher: Action Required vs Action Taken (Full-Width, No Icon) */}
          <div className="flex w-full items-center">
            <TabList className="flex w-full">
              <TabButton
                active={activeTab === "PENDING"}
                onClick={() => setActiveTab("PENDING")}
                className="flex-1 justify-center text-center"
              >
                Action Required{(actionRequiredCount ?? pendingItems.length) > 0 ? ` (${actionRequiredCount ?? pendingItems.length})` : ""}
              </TabButton>
              <TabButton
                active={activeTab === "ACTION_TAKEN"}
                onClick={() => setActiveTab("ACTION_TAKEN")}
                className="flex-1 justify-center text-center"
              >
                Action Taken{(actionTakenCount ?? actionTakenItems.length) > 0 ? ` (${actionTakenCount ?? actionTakenItems.length})` : ""}
              </TabButton>
            </TabList>
          </div>

          {/* Content list */}
          <div className="flex max-h-[60vh] flex-col gap-2.5 overflow-y-auto pr-0.5">
            {error ? (
              <p
                role="alert"
                className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {error}
              </p>
            ) : currentItems.length === 0 ? (
              <div className="py-2">
                <EmptyState
                  size="sm"
                  icon="bookshelf"
                  description={
                    activeTab === "PENDING"
                      ? "No Action Required Found"
                      : "No Action Taken Found"
                  }
                />
              </div>
            ) : (
              currentItems.map((notification) => {
                const isActionTaken = Boolean(notification.action_taken_at);
                const isDanger = !isActionTaken && notification.tone !== "info";
                const isUnread = !isActionTaken && !notification.read_at;
                const title = isActionTaken && notification.title.endsWith("Baru Perlu Diproses")
                  ? notification.title.replace("Baru Perlu Diproses", "Telah Diproses")
                  : isActionTaken && notification.title.toLowerCase().includes("belum diproses")
                    ? "Pengingat SLA Telah Ditindaklanjuti"
                    : notification.title;

                return (
                  <button
                    key={notification.id}
                    type="button"
                    disabled={!onSelect}
                    onClick={() => onSelect?.(notification)}
                    className={[
                      "group flex w-full items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition-all",
                      isUnread
                        ? "border-rose-200 bg-rose-50/40 hover:bg-rose-50/80"
                        : "border-slate-100 bg-neutral-50/80 hover:bg-slate-100/70",
                      "disabled:cursor-default",
                    ].join(" ")}
                  >
                    <span className="flex min-w-0 flex-1 items-start gap-3">
                      <span className="mt-0.5 shrink-0">
                        {isDanger ? (
                          <LordIcon
                            src="warning-circle"
                            size={20}
                            trigger="hover"
                            colors="primary:#ef4444,secondary:#ef4444"
                            className="shrink-0"
                          />
                        ) : (
                          <LordIcon
                            src={activeTab === "ACTION_TAKEN" ? "check-circle" : "file-text"}
                            size={20}
                            trigger="hover"
                            colors={
                              activeTab === "ACTION_TAKEN"
                                ? "primary:#10b981,secondary:#10b981"
                                : "primary:#169BDE,secondary:#169BDE"
                            }
                            className="shrink-0"
                          />
                        )}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span
                          className={`truncate font-sans text-sm font-medium ${isDanger ? "text-red-600" : "text-[#169BDE]"
                            }`}
                        >
                          {title}
                        </span>
                        <span className="line-clamp-2 font-sans text-sm text-zinc-950/60">
                          {notification.message}
                        </span>
                      </span>
                    </span>
                    <LordIcon
                      src="chevron-right"
                      size={18}
                      trigger="hover"
                      target="button"
                      colors="primary:#94a3b8,secondary:#94a3b8"
                      className="shrink-0 transition-transform group-hover:translate-x-0.5"
                    />
                  </button>
                );
              })
            )}
          </div>
        </div>
    </div >
  );
}
