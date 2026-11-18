"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@mis/ui/badge";
import { IconButton } from "@mis/ui/icon-button";
import { useToast } from "@mis/ui/toast";
import { useApi } from "@/hooks/use-api";
import { formatDate } from "@/lib/date-format";
import {
  NotificationEditDialog,
  type NotificationTemplateDraft,
} from "./dialog/notification-edit-dialog";
import {
  NotificationPreviewDialog,
  type NotificationTemplate,
} from "./dialog/notification-preview-dialog";

type ApiTemplate = Omit<NotificationTemplate, "channel" | "updatedAt"> & { channel: string; updatedAt: string };

function fromApi(item: ApiTemplate): NotificationTemplate {
  return {
    ...item,
    channel: item.channel === "IN_APP" ? "In-app" : "Email",
    updatedAt: formatDate(item.updatedAt),
  };
}

export default function ManageNotificationsPage() {
  const { showToast } = useToast();
  const api = useApi();
  const [selectedTemplate, setSelectedTemplate] = useState<NotificationTemplate | null>(null);
  const [editingTemplate, setEditingTemplate] = useState<NotificationTemplate | null>(null);
  const [systemTemplates, setSystemTemplates] = useState<NotificationTemplate[]>([]);

  const load = useCallback(async () => {
    try {
      const response = await api<{ items: ApiTemplate[] }>("/api/v1/internal/notification-templates");
      setSystemTemplates(response.items.map(fromApi));
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : "Could not load notification templates");
    }
  }, [api, showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveTemplate(draft: NotificationTemplateDraft) {
    if (!editingTemplate) return;
    const response = await api<{ item: ApiTemplate }>(
      `/api/v1/internal/notification-templates/${editingTemplate.id}`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      }
    );
    const saved = fromApi(response.item);
    setSystemTemplates((current) => current.map((item) => (item.id === saved.id ? saved : item)));
    setEditingTemplate(null);
    showToast("Notification template saved");
  }

  const templates = systemTemplates;

  return (
    <AppShell title="Document & System | Manage Notifications">
      <div className="flex flex-col gap-6">
        {/* Top Header Card */}
        <section className="flex flex-col justify-between gap-4 rounded-3xl border border-rose-50 bg-white p-5 sm:flex-row sm:items-center">
          <div className="max-w-2xl">
            <h1 className="text-3xl font-medium text-gray-600">Manage Notification</h1>
            <p className="mt-1 text-sm text-zinc-950/60">
              Manage the email templates currently connected to system notifications.
            </p>
          </div>
        </section>

        {/* Content Card with Template List */}
        <section className="flex flex-col gap-6 rounded-3xl border border-rose-50 bg-white p-5">
          <h2 className="text-2xl font-medium text-rose-600">Notification Template List</h2>

          <div className="overflow-x-auto rounded-xl border border-[#E9E9E9]">
            <table className="w-full min-w-[880px] text-left text-sm">
              <thead className="border-b border-[#E9E9E9] bg-neutral-100 text-sm font-normal text-zinc-950/60">
                <tr>
                  <th scope="col" className="w-80 px-3 py-3 font-normal uppercase text-zinc-950/40">
                    TRIGGER
                  </th>
                  <th scope="col" className="w-52 px-3 py-3 font-normal uppercase text-zinc-950/40">
                    CHANNEL
                  </th>
                  <th scope="col" className="w-72 px-3 py-3 font-normal uppercase text-zinc-950/40">
                    TEMPLATE
                  </th>
                  <th scope="col" className="w-36 px-3 py-3 font-normal uppercase text-zinc-950/40">
                    STATUS
                  </th>
                  <th scope="col" className="w-36 px-3 py-3 font-normal uppercase text-zinc-950/40">
                    ACTION
                  </th>
                </tr>
              </thead>
              <tbody>
                {templates.map((tpl) => (
                  <tr
                    key={tpl.id}
                    className="cursor-pointer border-t border-[#E9E9E9] text-zinc-700 transition-colors hover:bg-neutral-50/50"
                    onClick={() => setSelectedTemplate(tpl)}
                  >
                    <td className="px-3 py-3.5 text-sm font-medium text-zinc-950/60">
                      {tpl.trigger}
                    </td>
                    <td className="px-3 py-3.5 text-sm font-medium text-zinc-950/60">
                      {tpl.channel}
                    </td>
                    <td className="px-3 py-3.5 text-sm font-medium text-zinc-950/60">
                      {tpl.templateName}
                    </td>
                    <td className="px-3 py-3.5">
                      <Badge variant={tpl.status === "ACTIVE" ? "success" : "danger"} showDot>
                        {tpl.status === "ACTIVE" ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="flex items-center gap-2">
                        <IconButton
                          size="sm"
                          icon="eye"
                          label="Preview template"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedTemplate(tpl);
                          }}
                        />
                        <IconButton
                          size="sm"
                          icon="pencil-line"
                          label="Edit template"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (tpl.triggerKey) {
                              setEditingTemplate(tpl);
                              return;
                            }
                            showToast(
                              `Edit template "${tpl.templateName}" modal will be configured.`
                            );
                          }}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {selectedTemplate && (
        <NotificationPreviewDialog
          template={selectedTemplate}
          onClose={() => setSelectedTemplate(null)}
        />
      )}
      {editingTemplate && (
        <NotificationEditDialog
          template={editingTemplate}
          onClose={() => setEditingTemplate(null)}
          onSave={saveTemplate}
        />
      )}
    </AppShell>
  );
}

