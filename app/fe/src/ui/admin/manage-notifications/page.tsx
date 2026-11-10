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

const MOCK_NOTIFICATION_TEMPLATES: NotificationTemplate[] = [
  {
    id: "tpl-1",
    trigger: "When Training Participant created",
    channel: "Email",
    templateName: "Kredensial akun portal",
    status: "ACTIVE",
    subject: "Selamat Datang di ExecuTrain - Informasi Akun Portal Siswa",
    description: "Dikirim otomatis kepada peserta ketika didaftarkan ke dalam sistem pelatihan.",
    bodyPreview: `Halo {{participant_name}},\n\nSelamat datang di ExecuTrain Indonesia! Akun portal pembelajaran Anda telah dibuat.\n\nUsername: {{username}}\nPassword Sementara: {{temporary_password}}\n\nSilakan masuk melalui tautan berikut: {{portal_url}}\n\nTerima kasih,\nTim ExecuTrain`,
    variables: ["{{participant_name}}", "{{username}}", "{{temporary_password}}", "{{portal_url}}"],
    updatedAt: "12 Agu 2026",
  },
  {
    id: "tpl-2",
    trigger: "H-1 before class",
    channel: "Email + Whatsapp",
    templateName: "Pengingat kelas",
    status: "ACTIVE",
    subject: "Pengingat: Kelas {{course_name}} Dimulai Besok",
    description: "Pengingat jadwal kelas dan link akses online/ruangan training dikirim 24 jam sebelum kelas dimulai.",
    bodyPreview: `Halo {{participant_name}},\n\nIni adalah pengingat bahwa kelas "{{course_name}}" Anda dijadwalkan besok:\n\nTanggal: {{start_date}}\nWaktu: {{time_range}} WIB\nRuangan/Link: {{room_or_link}}\nTrainer: {{trainer_name}}\n\nMohon hadir 10 menit lebih awal.\n\nSalam,\nExecuTrain`,
    variables: [
      "{{participant_name}}",
      "{{course_name}}",
      "{{start_date}}",
      "{{time_range}}",
      "{{room_or_link}}",
      "{{trainer_name}}",
    ],
    updatedAt: "14 Agu 2026",
  },
  {
    id: "tpl-3",
    trigger: "Class completed",
    channel: "Email",
    templateName: "Pengingat isi evaluasi",
    status: "ACTIVE",
    subject: "Evaluasi Pelatihan: {{course_name}}",
    description: "Permohonan pengisian form evaluasi dan feedback setelah sesi pelatihan berakhir.",
    bodyPreview: `Halo {{participant_name}},\n\nTerima kasih telah mengikuti pelatihan "{{course_name}}". Masukan Anda sangat berharga bagi kami untuk terus meningkatkan kualitas pelatihan.\n\nMohon luangkan 3 menit untuk mengisi formulir evaluasi:\n{{evaluation_link}}\n\nSalam hangat,\nExecuTrain Training Team`,
    variables: ["{{participant_name}}", "{{course_name}}", "{{evaluation_link}}"],
    updatedAt: "15 Agu 2026",
  },
  {
    id: "tpl-4",
    trigger: "Certificate Issuance",
    channel: "Email",
    templateName: "Sertifikat siap diunduh",
    status: "ACTIVE",
    subject: "Sertifikat Kelulusan Pelatihan: {{course_name}}",
    description: "Pemberitahuan bahwa sertifikat resmi telah diterbitkan dan dapat diunduh di portal siswa.",
    bodyPreview: `Selamat {{participant_name}}!\n\nSertifikat penyelesaian pelatihan "{{course_name}}" Anda telah resmi diterbitkan.\n\nNo. Sertifikat: {{certificate_no}}\nTanggal Terbit: {{issue_date}}\n\nUnduh sertifikat Anda di: {{certificate_download_url}}\n\nSukses selalu dalam karier Anda!\nExecuTrain Indonesia`,
    variables: [
      "{{participant_name}}",
      "{{course_name}}",
      "{{certificate_no}}",
      "{{issue_date}}",
      "{{certificate_download_url}}",
    ],
    updatedAt: "16 Agu 2026",
  },
  {
    id: "tpl-5",
    trigger: "Invoice due H-3",
    channel: "Email",
    templateName: "Pengingat pembayaran ke PIC",
    status: "ACTIVE",
    subject: "Pengingat Jatuh Tempo Invoice #{{invoice_number}} - {{company_name}}",
    description: "Pengingat tagihan invoice pelatihan yang akan jatuh tempo dalam 3 hari ke depan kepada PIC perusahaan.",
    bodyPreview: `Kepada Yth. Bapak/Ibu {{pic_name}},\n\nKami menginformasikan bahwa Invoice #{{invoice_number}} untuk pelatihan "{{course_name}}" akan jatuh tempo pada {{due_date}}.\n\nJumlah Tagihan: {{total_amount}}\nRekening Pembayaran: BCA 123-456-7890 a.n. PT ExecuTrain Indonesia\n\nAbaikan pesan ini jika pembayaran telah dilakukan.\n\nHormat kami,\nFinance ExecuTrain`,
    variables: [
      "{{pic_name}}",
      "{{invoice_number}}",
      "{{company_name}}",
      "{{course_name}}",
      "{{due_date}}",
      "{{total_amount}}",
    ],
    updatedAt: "17 Agu 2026",
  },
  {
    id: "tpl-6",
    trigger: "Class canceled / rescheduled",
    channel: "Email + Whatsapp",
    templateName: "Perubahan jadwal",
    status: "ACTIVE",
    subject: "Pemberitahuan Perubahan Jadwal: {{course_name}}",
    description: "Pemberitahuan mendesak terkait penjadwalan ulang atau pembatalan kelas pelatihan.",
    bodyPreview: `Halo {{participant_name}},\n\nKami menginformasikan adanya penyesuaian jadwal pada pelatihan "{{course_name}}".\n\nJadwal Baru:\nTanggal: {{new_date}}\nWaktu: {{new_time}} WIB\n\nKami memohon maaf atas ketidaknyamanan ini. Untuk pertanyaan lebih lanjut, hubungi tim support kami di support@executrain.co.id.\n\nTerima kasih,\nExecuTrain Management`,
    variables: ["{{participant_name}}", "{{course_name}}", "{{new_date}}", "{{new_time}}"],
    updatedAt: "18 Agu 2026",
  },
];

type ApiTemplate = Omit<NotificationTemplate, "channel" | "updatedAt"> & { channel: string; updatedAt: string };

function fromApi(item: ApiTemplate): NotificationTemplate {
  return { ...item, channel: "Email", updatedAt: formatDate(item.updatedAt) };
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

  const templates = [...systemTemplates, ...MOCK_NOTIFICATION_TEMPLATES];

  return (
    <AppShell title="Document & System | Manage Notifications">
      <div className="flex flex-col gap-6">
        {/* Top Header Card */}
        <section className="flex flex-col justify-between gap-4 rounded-3xl border border-rose-50 bg-white p-5 sm:flex-row sm:items-center">
          <div className="max-w-2xl">
            <h1 className="text-3xl font-medium text-gray-600">Manage Notification</h1>
            <p className="mt-1 text-sm text-zinc-950/60">
              All emails and messages sent by the system are managed as templates, so changes to
              the wording do not require deployment.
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

