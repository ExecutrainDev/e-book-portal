"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { Checkbox } from "@mis/ui/checkbox";
import { DropBox } from "@mis/ui/drop-box";
import { IconButton } from "@mis/ui/icon-button";
import { InfoBox } from "@mis/ui/info-box";
import { Input } from "@mis/ui/input";
import { LordIcon } from "@mis/ui/lord-icon";
import { useToast } from "@mis/ui/toast";
import { useApi } from "@/hooks/use-api";
import type { AssignedClass } from "../page";

export type SessionPlanModalProps = {
  open: boolean;
  item: AssignedClass | null;
  onClose: () => void;
  onManageTests: () => void;
};

type TrainingDetailResponse = {
  training: {
    id: string;
    name: string;
    courseName: string;
    courseCode?: string;
    classCode?: string;
    trainingType: string;
    status: string;
    expectedStudents?: number;
    accountName?: string | null;
  };
  book: { id: string; name: string } | null;
  practiceFile: { id: string; name: string; url: string } | null;
  accounts: Array<{
    name: string;
    participants: Array<{ name: string; email: string; role?: string }>;
  }>;
  sessions: Array<{
    id: string;
    sessionNumber: number;
    startsAt: string;
    endsAt: string;
    agenda?: string | null;
    classLocation?: string | null;
    roomBookings?: Array<{ roomName?: string | null }>;
  }>;
};

type TrainingMaterial = {
  id: string;
  name: string;
  downloadUrl: string;
  sharedAt: string | null;
  uploadedByTrainer: boolean;
  createdAt: string;
};

type TrainingMaterialsResponse = {
  items: TrainingMaterial[];
  shareAvailable: boolean;
  shareAvailableDate: string;
};

const MAX_PRACTICE_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_PRACTICE_FILE_EXTENSIONS = [".pdf", ".ppt", ".pptx", ".doc", ".docx"];

function fileToBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const separator = result.indexOf(",");
      if (separator < 0) reject(new Error(`Could not encode ${file.name}`));
      else resolve(result.slice(separator + 1));
    };
    reader.readAsDataURL(file);
  });
}

export function SessionPlanModal({
  open,
  item,
  onClose,
  onManageTests,
}: SessionPlanModalProps) {
  const router = useRouter();
  const api = useApi();
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<"module" | "resource">("module");

  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<TrainingDetailResponse | null>(null);
  const [testRequired, setTestRequired] = useState(false);
  const [trainerTestsEnabled, setTrainerTestsEnabled] = useState(false);
  const [testToggleBusy, setTestToggleBusy] = useState(false);
  const [testReady, setTestReady] = useState(false);

  const [resources, setResources] = useState<TrainingMaterial[]>([]);
  const [resourcesLoading, setResourcesLoading] = useState(false);
  const [resourcesBusy, setResourcesBusy] = useState(false);
  const [resourcesError, setResourcesError] = useState("");
  const [shareAvailable, setShareAvailable] = useState(false);
  const [shareAvailableDate, setShareAvailableDate] = useState("");
  const [remoteLabUrl, setRemoteLabUrl] = useState("");
  const [saveBusy, setSaveBusy] = useState(false);

  // Expanded account accordion to view participant/student names
  const [expandedAccount, setExpandedAccount] = useState<string | null>(null);

  const toggleAccountExpand = (name: string) => {
    setExpandedAccount((current) => (current === name ? null : name));
  };

  useEffect(() => {
    if (!open || !item?.id) {
      setDetail(null);
      return;
    }
    let isCancelled = false;
    setLoading(true);
    api<TrainingDetailResponse>(`/api/v1/internal/trainers/me/trainings/${item.id}/detail`)
      .then((res) => {
        if (!isCancelled) {
          setDetail(res);
          setRemoteLabUrl((res as { remoteLabUrl?: string }).remoteLabUrl ?? "https://lab.executrain.co.id/session/powerbi-fund-01");
          if (res.accounts && res.accounts.length > 0) {
            setExpandedAccount(res.accounts[0].name);
          }
        }
      })
      .catch((err) => {
        if (!isCancelled) {
          console.error("Failed to load training details:", err);
        }
      })
      .finally(() => {
        if (!isCancelled) setLoading(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [open, item?.id, api]);

  useEffect(() => {
    if (!open || !item?.id) {
      setTestRequired(false);
      setTrainerTestsEnabled(false);
      setTestReady(false);
      return;
    }
    let cancelled = false;
    api<{ required: boolean; rfRequired?: boolean; trainerEnabled?: boolean; assessments: Array<{ id: string | null }> }>(
      `/api/v1/internal/assessments/trainings/${item.id}`
    )
      .then((result) => {
        if (!cancelled) {
          const isRfRequired = Boolean(result.rfRequired);
          setTestRequired(isRfRequired);
          setTrainerTestsEnabled(Boolean(isRfRequired || result.trainerEnabled));
          setTestReady(result.assessments.every((test) => Boolean(test.id)));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setTestRequired(false);
          setTrainerTestsEnabled(false);
          setTestReady(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, item?.id, api]);

  const handleToggleTest = async (checked: boolean) => {
    if (!item?.id || testToggleBusy) return;
    setTrainerTestsEnabled(checked);
    setTestToggleBusy(true);
    try {
      await api(`/api/v1/internal/trainers/me/trainings/${item.id}/trainer-tests`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: checked }),
      });
      showToast(checked ? "Pre & Post Test option enabled." : "Pre & Post Test option disabled.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to update test option.";
      showToast(msg);
      setTrainerTestsEnabled(!checked);
    } finally {
      setTestToggleBusy(false);
    }
  };

  const loadResources = useCallback(async () => {
    if (!item?.id) return;
    setResourcesLoading(true);
    setResourcesError("");
    try {
      const result = await api<TrainingMaterialsResponse>(`/api/v1/internal/training-materials/trainings/${item.id}`);
      setResources(result.items ?? []);
      setShareAvailable(result.shareAvailable);
      setShareAvailableDate(result.shareAvailableDate);
    } catch (cause) {
      setResourcesError(cause instanceof Error ? cause.message : "Could not load Practice Files.");
    } finally {
      setResourcesLoading(false);
    }
  }, [api, item?.id]);

  useEffect(() => {
    if (open && item?.id) void loadResources();
  }, [open, item?.id, loadResources]);

  const isPublic =
    detail?.training.trainingType === "PUBLIC" ||
    item?.accountType === "PUBLIC" ||
    item?.classType === "Public";

  const accounts = detail?.accounts ?? [];
  const trainerUploadedResources = resources.filter((resource) => resource.uploadedByTrainer);
  const assignedCourseMaterial = resources.find((resource) => !resource.uploadedByTrainer);

  // Animated slide-in / slide-out state
  const [mounted, setMounted] = useState(false);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      setClosing(false);
    } else if (mounted) {
      setClosing(true);
      const timer = setTimeout(() => {
        setMounted(false);
        setClosing(false);
      }, 250);
      return () => clearTimeout(timer);
    }
  }, [open, mounted]);

  const handleClose = useCallback(() => {
    setClosing(true);
    setTimeout(() => {
      onClose();
    }, 250);
  }, [onClose]);

  // Close on Escape key
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, handleClose]);

  // Lock body scroll when drawer is open
  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const canShareResource = shareAvailable && resources.some((resource) => !resource.sharedAt);

  if (!open && !mounted) return null;

  const handleDownload = (url: string, filename: string) => {
    if (!url) return;
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`Downloading ${filename}...`);
  };

  const handleSave = async () => {
    if (!item?.id || saveBusy) return;
    setSaveBusy(true);
    try {
      await api(`/api/v1/internal/trainers/me/trainings/${item.id}/remote-lab`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          remoteLabUrl: remoteLabUrl.trim(),
          trainerTestsEnabled,
        }),
      });
      showToast("Session Plan & Remote Lab URL saved successfully.");
      handleClose();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Failed to save Remote Lab URL.";
      showToast(message);
    } finally {
      setSaveBusy(false);
    }
  };

  const handleShareResource = async () => {
    if (!item?.id || !canShareResource || resourcesBusy) return;
    setResourcesBusy(true);
    setResourcesError("");
    try {
      const result = await api<{ sharedCount: number }>(`/api/v1/internal/training-materials/trainings/${item.id}/share`, { method: "POST" });
      await loadResources();
      showToast(`Shared ${result.sharedCount} Practice File(s) with the enrolled Students.`);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Could not share Practice Files.";
      setResourcesError(message);
      showToast(message);
    } finally {
      setResourcesBusy(false);
    }
  };

  const handleDeleteResource = async (resource: TrainingMaterial) => {
    if (!item?.id || !resource.uploadedByTrainer || resourcesBusy) return;
    setResourcesBusy(true);
    setResourcesError("");
    try {
      await api(`/api/v1/internal/training-materials/trainings/${item.id}/${resource.id}`, { method: "DELETE" });
      await loadResources();
      showToast("Practice File removed.");
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Could not remove the Practice File.";
      setResourcesError(message);
      showToast(message);
    } finally {
      setResourcesBusy(false);
    }
  };

  const handleFilesAdded = async (files: File[]) => {
    if (!files.length || !item?.id || resourcesBusy) return;
    const validFiles: File[] = [];
    const rejectedFiles: string[] = [];
    for (const file of files) {
      const extension = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
      if (!ALLOWED_PRACTICE_FILE_EXTENSIONS.includes(extension)) {
        rejectedFiles.push(`${file.name}: unsupported file type`);
      } else if (!file.size || file.size > MAX_PRACTICE_FILE_BYTES) {
        rejectedFiles.push(`${file.name}: maximum size is 10 MB`);
      } else {
        validFiles.push(file);
      }
    }
    if (rejectedFiles.length) setResourcesError(rejectedFiles.join(". "));
    if (!validFiles.length) return;

    setResourcesBusy(true);
    setResourcesError(rejectedFiles.join(". "));
    let uploadedCount = 0;
    try {
      for (const file of validFiles) {
        await api(`/api/v1/internal/training-materials/trainings/${item.id}/upload`, {
          method: "POST",
          body: JSON.stringify({ fileName: file.name, contentBase64: await fileToBase64(file) }),
        });
        uploadedCount += 1;
      }
      await loadResources();
      if (rejectedFiles.length) setResourcesError(rejectedFiles.join(". "));
      if (uploadedCount) showToast(`Uploaded ${uploadedCount} Practice File(s).`);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Could not upload Practice Files.";
      await loadResources();
      setResourcesError([rejectedFiles.join(". "), message].filter(Boolean).join(". "));
      if (uploadedCount) showToast(`${uploadedCount} file(s) uploaded; the remaining upload failed.`);
      else showToast(message);
    } finally {
      setResourcesBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className={`fixed inset-0 bg-black/40 transition-opacity ${
          closing ? "animate-fade-out" : "animate-fade-in"
        }`}
        onClick={handleClose}
        aria-hidden="true"
      />

      {/* Sidebar Drawer Panel (flush right, full height, w-[500px]) */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Sessions Plan"
        className={`relative z-10 flex h-full w-full max-w-[500px] flex-col justify-between gap-6 border-l border-gray-200 bg-white p-6 shadow-2xl overflow-y-auto ${
          closing ? "animate-slide-out-right" : "animate-slide-in-right"
        }`}
      >
        <div className="flex flex-col gap-6">
          {/* Drawer Header */}
          <div className="flex items-center gap-3">
            <IconButton label="Close" icon="close" size="sm" onClick={handleClose} />
            <h2 className="text-2xl font-medium text-gray-600 font-sans">Sessions Plan</h2>
          </div>

          {/* Tab Switcher */}
          <div className="flex items-center gap-1.5 rounded-full border border-rose-600 bg-neutral-50 p-1">
            <button
              type="button"
              onClick={() => setActiveTab("module")}
              className={[
                "flex h-8 flex-1 items-center justify-center gap-2 rounded-full px-3 py-2 text-xs font-medium font-sans transition-all",
                activeTab === "module"
                  ? "bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-sm"
                  : "text-rose-600 hover:bg-rose-50",
              ].join(" ")}
            >
              <LordIcon
                src="file-text"
                size={16}
                colors={
                  activeTab === "module"
                    ? "primary:#ffffff,secondary:#ffffff"
                    : "primary:#de1641,secondary:#de1641"
                }
              />
              <span>Module &amp; Agenda</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("resource")}
              className={[
                "flex h-8 flex-1 items-center justify-center gap-2 rounded-full px-3 py-2 text-xs font-medium font-sans transition-all",
                activeTab === "resource"
                  ? "bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-sm"
                  : "text-rose-600 hover:bg-rose-50",
              ].join(" ")}
            >
              <LordIcon
                src="book"
                size={16}
                colors={
                  activeTab === "resource"
                    ? "primary:#ffffff,secondary:#ffffff"
                    : "primary:#de1641,secondary:#de1641"
                }
              />
              <span>Class Resource</span>
            </button>
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3">
              <div className="size-8 animate-spin rounded-full border-2 border-rose-600 border-t-transparent" />
              <p className="text-sm text-zinc-500 font-sans">Loading session details...</p>
            </div>
          ) : (
            <>
              {/* Tab Content 1: Module & Agenda */}
              {activeTab === "module" && (
                <div className="flex flex-col gap-6">
                  {/* Course Detail Section */}
                  <div className="flex flex-col gap-3">
                    <span className="text-base font-medium text-rose-600 font-sans">Course Detail</span>
                    <div className="flex flex-col gap-3 rounded-xl border border-rose-50 bg-neutral-50 p-3">
                      {/* Course Identity */}
                      <div className="flex items-center gap-3">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-radial-[at_50%_0%] from-red-400 to-orange-600 text-white shadow-sm">
                          <LordIcon src="book" size={20} colors="primary:#ffffff,secondary:#ffffff" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-gray-600 font-sans">
                            {detail?.training.courseName || item?.courseName || "Course"}
                            {(detail?.training.courseCode || item?.courseCode) && (
                              <span className="text-zinc-400 font-normal"> | {detail?.training.courseCode || item?.courseCode}</span>
                            )}
                          </p>
                          <p className="text-xs font-medium text-rose-600 font-sans">
                            {item?.participantCount ?? detail?.training.expectedStudents ?? 0} Students
                          </p>
                        </div>
                      </div>

                      <div className="h-px bg-zinc-950/20" />

                      {/* Class Type with figures LordIcon */}
                      <div className="flex items-center justify-between gap-6">
                        <div className="flex w-40 items-center gap-2 text-sm font-medium text-zinc-950/60 font-sans">
                          <LordIcon src="figures" size={18} colors="primary:#475569,secondary:#64748b" />
                          <span>Class Type</span>
                        </div>
                        <div className="flex-1 text-sm font-sans">
                          {isPublic ? (
                            <span className="text-gray-600">
                              Public (<span className="font-normal text-rose-600">{accounts.length || item?.accountCount || 1} Account</span>)
                            </span>
                          ) : (
                            <span className="font-medium text-gray-600">{item?.classType ?? "Private"}</span>
                          )}
                        </div>
                      </div>

                      {/* All Session */}
                      <div className="flex items-center justify-between gap-6">
                        <div className="flex w-40 items-center gap-2 text-sm font-medium text-zinc-950/60 font-sans">
                          <LordIcon src="calendar-dots" size={18} colors="primary:#475569,secondary:#64748b" />
                          <span>All Session</span>
                        </div>
                        <div className="flex-1 text-sm font-medium text-gray-600 font-sans">
                          {item?.dateSessionDisplay || "No sessions scheduled"}
                        </div>
                      </div>

                      {/* Room / Place with pushpin LordIcon */}
                      <div className="flex items-center justify-between gap-6">
                        <div className="flex w-40 items-center gap-2 text-sm font-medium text-zinc-950/60 font-sans">
                          <LordIcon src="pushpin" size={18} colors="primary:#475569,secondary:#64748b" />
                          <span>Room or Place</span>
                        </div>
                        <div className="flex-1 text-sm font-medium text-gray-600 font-sans">
                          {item?.roomOrPlace || "ExecuTrain Center"}
                        </div>
                      </div>

                      {/* Book assigned to this Training */}
                      <div className="flex items-center justify-between gap-6">
                        <div className="flex w-40 items-center gap-2 text-sm font-medium text-zinc-950/60 font-sans">
                          <LordIcon src="bookmark" size={18} colors="primary:#475569,secondary:#64748b" />
                          <span>Book</span>
                        </div>
                        <div className="flex flex-1 items-center justify-between gap-2 overflow-hidden">
                          <span
                            className="truncate text-sm font-medium text-gray-600 font-sans"
                            title={detail?.book?.name || "No book assigned"}
                          >
                            {detail?.book?.name || "No book assigned"}
                          </span>
                          {detail?.book && (
                            <IconButton
                              label="View Book"
                              icon="eye"
                              size="sm"
                              variant="default"
                              onClick={() => {
                                const readerUrl = `/trainer/book-reader?trainingId=${encodeURIComponent(detail.training.id)}&title=${encodeURIComponent(detail.book!.name)}`;
                                router.push(readerUrl);
                              }}
                            />
                          )}
                        </div>
                      </div>

                      {/* Class Code Callout with qr-code LordIcon (Full Width) */}
                      <div className="w-full p-3 bg-blue-500/20 rounded-xl outline outline-1 outline-offset-[-1px] outline-blue-500 flex flex-col justify-start items-start gap-[3px]">
                        <div className="w-full flex flex-col justify-start items-start gap-6">
                          <div className="w-40 inline-flex justify-start items-center gap-2">
                            <LordIcon src="qr-code" size={18} colors="primary:#3b82f6,secondary:#3b82f6" />
                            <div className="justify-start text-blue-500 text-sm font-medium font-sans">
                              Class Code:
                            </div>
                          </div>
                        </div>
                        <div className="w-full flex flex-col justify-start items-start gap-3">
                          <div className="w-full justify-start text-blue-500 text-2xl font-medium font-sans">
                            {detail?.training.classCode || item?.classCode || "Class Code unavailable"}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Training Account Section */}
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <span className="text-base font-medium text-rose-600 font-sans">
                        Training Account {isPublic ? "(Public)" : "(Private)"}
                      </span>
                      <span className="text-xs text-zinc-400 font-sans">
                        {accounts.length} Account{accounts.length !== 1 ? "s" : ""}
                      </span>
                    </div>

                    {accounts.length === 0 ? (
                      <div className="rounded-xl border border-rose-50 bg-neutral-50 p-4 text-center text-xs text-zinc-400 font-sans">
                        No enrolled participants yet.
                      </div>
                    ) : (
                      <div className="flex flex-col gap-3">
                        {accounts.map((acc) => {
                          const isExpanded = expandedAccount === acc.name;
                          return (
                            <div
                              key={acc.name}
                              className="flex flex-col rounded-xl border border-rose-50 bg-neutral-50 p-3 transition-all"
                            >
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600">
                                    <LordIcon src="building" size={16} colors="primary:#de1641,secondary:#de1641" />
                                  </span>
                                  <span className="text-sm font-medium text-gray-600 font-sans">
                                    {acc.name}
                                  </span>
                                </div>

                                {/* Interactive button to view participant / student names */}
                                <button
                                  type="button"
                                  onClick={() => toggleAccountExpand(acc.name)}
                                  className="flex items-center gap-1.5 rounded-full bg-rose-50/60 px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-100 transition-colors"
                                  title="Click to view participant list"
                                >
                                  <span>
                                    {acc.participants.length} Participant
                                    {acc.participants.length !== 1 ? "s" : ""}
                                  </span>
                                  <LordIcon
                                    src={isExpanded ? "chevron-up" : "chevron-down"}
                                    size={14}
                                    colors="primary:#de1641,secondary:#de1641"
                                  />
                                </button>
                              </div>

                              {/* Expandable student list */}
                              {isExpanded && (
                                <div className="mt-3 flex flex-col gap-2 border-t border-rose-100 pt-2.5 animate-in fade-in duration-200">
                                  <span className="text-xs font-medium uppercase tracking-wider text-zinc-500 font-sans">
                                    Enrolled Students
                                  </span>
                                  <div className="flex max-h-48 flex-col gap-1.5 overflow-y-auto pr-1">
                                    {acc.participants.map((student, idx) => (
                                      <div
                                        key={idx}
                                        className="flex items-center justify-between rounded-lg border border-rose-50 bg-white p-2.5"
                                      >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-xs font-medium text-white">
                                            {student.name
                                              .split(" ")
                                              .map((n) => n[0])
                                              .slice(0, 2)
                                              .join("")}
                                          </span>
                                          <div className="flex flex-col min-w-0">
                                            <span className="truncate text-sm font-medium text-gray-700 font-sans">
                                              {student.name}
                                            </span>
                                            <span className="truncate text-xs text-zinc-500 font-sans">
                                              {student.email}
                                            </span>
                                          </div>
                                        </div>
                                        <span className="shrink-0 rounded-full bg-blue-500/10 px-2.5 py-0.5 text-xs font-medium text-blue-500 font-sans">
                                          {student.role || "Student"}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Tab Content 2: Class Resource */}
              {activeTab === "resource" && (
                <div className="flex flex-col gap-6">
                  {/* Practice File Section (Assigned by Admin - Read-Only / Download Only) */}
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <span className="text-base font-medium text-rose-600 font-sans">Practice File</span>
                      <Badge variant={assignedCourseMaterial?.sharedAt ? "success" : "neutral"}>
                        {assignedCourseMaterial?.sharedAt ? "Shared with Students" : "Assigned by Admin"}
                      </Badge>
                    </div>
                    <div className="flex flex-col gap-3 rounded-xl border border-rose-50 bg-neutral-50 p-3">
                      {detail?.practiceFile ? (
                        <div className="flex items-center justify-between gap-3">
                          <span
                            className="truncate text-sm font-medium text-gray-700 font-sans"
                            title={detail.practiceFile.name}
                          >
                            {detail.practiceFile.name}
                          </span>
                          <IconButton
                            label="Download Practice File"
                            icon="download"
                            size="sm"
                            variant="default"
                            onClick={() => handleDownload(detail.practiceFile!.url, detail.practiceFile!.name)}
                          />
                        </div>
                      ) : (
                        <div className="flex items-center justify-center py-2 text-xs text-zinc-400 font-sans">
                          No practice file assigned for this training.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Upload Additional Resource using DropBox Component */}
                  <div className="flex flex-col gap-3">
                    <span className="text-base font-medium text-rose-600 font-sans">
                      Upload Additional Resource
                    </span>

                    <DropBox
                      label={null}
                      multiple
                      showFilePreview={false}
                      accept=".pdf,.ppt,.pptx,.doc,.docx"
                      dropzoneClassName="!border-dashed !border-2 !border-rose-200 !bg-neutral-50 hover:!bg-neutral-100 !rounded-2xl !p-6"
                      onFilesChange={handleFilesAdded}
                      dropMessage={
                        <div className="text-center font-sans">
                          <p className="text-xs font-medium text-gray-600">
                            Drag &amp; Drop or <span className="text-rose-600 underline">Choose File</span> to upload
                          </p>
                          <p className="text-[10px] text-zinc-400">PDF, PPT, PPTX, DOC, DOCX up to 10 MB per file</p>
                        </div>
                      }
                    />

                    {/* Uploaded Resources List */}
                    <div className="flex flex-col gap-3 rounded-xl border border-rose-50 bg-neutral-50 p-3">
                      {resourcesError && <p role="alert" className="rounded-lg bg-red-50 p-2 text-xs text-red-600">{resourcesError}</p>}
                      {resourcesLoading ? (
                        <p role="status" className="py-1 text-center text-xs text-zinc-500">Loading Practice Files...</p>
                      ) : trainerUploadedResources.length === 0 ? (
                        <p className="text-center text-xs text-zinc-400 py-1 font-sans">
                          No additional Practice Files have been uploaded yet.
                        </p>
                      ) : (
                        <div className="flex flex-col gap-2">
                          {trainerUploadedResources.map((res) => (
                            <div key={res.id} className="flex items-center justify-between gap-3 border-b border-rose-100/50 pb-2 last:border-b-0 last:pb-0">
                              <div className="flex min-w-0 flex-col">
                                <span className="truncate text-sm font-medium text-zinc-950/70 font-sans" title={res.name}>
                                  {res.name}
                                </span>
                                <span className="text-[10px] text-zinc-500">{res.sharedAt ? "Shared with enrolled Students" : "Not shared"}</span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <IconButton
                                  label="Download"
                                  icon="download"
                                  size="sm"
                                  variant="default"
                                  onClick={() => handleDownload(res.downloadUrl, res.name)}
                                />
                                {res.uploadedByTrainer && <IconButton
                                  label="Delete"
                                  icon="trash"
                                  size="sm"
                                  variant="destructive"
                                  onClick={() => void handleDeleteResource(res)}
                                  disabled={resourcesBusy}
                                />}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Share Resource to Student */}
                      <Button
                        variant="primary"
                        size="sm"
                        fullWidth
                        rightIcon="send"
                        disabled={!canShareResource || resourcesBusy || resourcesLoading}
                        onClick={() => void handleShareResource()}
                      >
                        {resourcesBusy ? "Processing..." : "Share Practice File"}
                      </Button>

                      {!canShareResource && (
                        <p className="text-center text-xs font-medium text-rose-600 font-sans">
                          {shareAvailable
                            ? "Upload an unshared file to enable sharing."
                            : shareAvailableDate
                              ? `Sharing available starting H-1 (${shareAvailableDate}, Asia/Jakarta).`
                              : "Sharing will be available after a Training session is scheduled."}
                        </p>
                      )}

                      {/* Line on info box stripped 10px */}
                      <div className="my-1 flex w-full items-center py-1">
                        <svg className="h-[1px] w-full overflow-visible" xmlns="http://www.w3.org/2000/svg">
                          <line
                            x1="0"
                            y1="0"
                            x2="100%"
                            y2="0"
                            stroke="rgba(9, 9, 11, 0.2)"
                            strokeWidth="1"
                            strokeDasharray="10 5"
                          />
                        </svg>
                      </div>

                      {/* Info Notice Box using InfoBox component */}
                      <InfoBox title="Class Resource">
                        Shared Practice Files are available only to Students enrolled in this Training. Sharing opens at H-1 before its first session.
                      </InfoBox>
                    </div>
                  </div>

                  {/* Remote Lab Section */}
                  <div className="flex flex-col gap-3">
                    <span className="text-base font-medium text-rose-600 font-sans">Remote Lab</span>
                    <div className="flex flex-col gap-3 rounded-xl border border-rose-50 bg-neutral-50 p-3">
                      <Input
                        label="Remote Lab URL"
                        leftIcon="link"
                        value={remoteLabUrl}
                        onChange={(e) => setRemoteLabUrl(e.target.value)}
                        placeholder="e.g. https://remotelab.example.com"
                      />
                    </div>
                  </div>

                  {/* Pre & Post Test Section */}
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <span className="text-base font-medium text-rose-600 font-sans">Pre &amp; Post Test</span>
                      {trainerTestsEnabled && (
                        <Badge variant="success" showDot>
                          {testReady ? "Questions Are Set" : "Questions Needed"}
                        </Badge>
                      )}
                    </div>
                    <div className="flex flex-col gap-3 rounded-xl border border-rose-50 bg-neutral-50 p-3">
                      <Checkbox
                        checked={trainerTestsEnabled}
                        disabled={testRequired || testToggleBusy}
                        onChange={(checked) => void handleToggleTest(checked)}
                        label={
                          testRequired
                            ? "Required by Sales (Request Form)"
                            : "Add Pre & Post Test"
                        }
                      />
                      {!testRequired && (
                        <p className="text-xs text-zinc-500 pl-7">
                          Check to add Pre-Test and Post-Test for this training without sales permission.
                        </p>
                      )}

                      {/* If it's being checked, show the div to manage those 2 tests */}
                      {trainerTestsEnabled && (
                        <div className="pt-2 border-t border-rose-100 flex flex-col gap-2">
                          <Button
                            variant="primary"
                            size="sm"
                            fullWidth
                            leftIcon="pen"
                            onClick={onManageTests}
                          >
                            Manage Pre &amp; Post Test
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Action */}
        <div className="pt-4 mt-auto">
          <Button variant="primary" fullWidth rightIcon="floppy-disk" onClick={handleSave} disabled={saveBusy}>
            {saveBusy ? "Saving..." : "Save Session Plan"}
          </Button>
        </div>
      </aside>
    </div>
  );
}
