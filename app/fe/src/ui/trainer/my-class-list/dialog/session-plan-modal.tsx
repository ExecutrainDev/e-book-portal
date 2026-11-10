"use client";

import { useState, useEffect, useMemo } from "react";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { DropBox } from "@mis/ui/drop-box";
import { IconButton } from "@mis/ui/icon-button";
import { InfoBox } from "@mis/ui/info-box";
import { Input } from "@mis/ui/input";
import { LordIcon } from "@mis/ui/lord-icon";
import { useToast } from "@mis/ui/toast";
import type { AssignedClass } from "../page";

export type SessionPlanModalProps = {
  open: boolean;
  item: AssignedClass | null;
  onClose: () => void;
  onManageTests: () => void;
};

type Participant = {
  name: string;
  email: string;
};

type AccountItem = {
  name: string;
  participants: Participant[];
};

export function SessionPlanModal({
  open,
  item,
  onClose,
  onManageTests,
}: SessionPlanModalProps) {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<"module" | "resource">("module");

  // State for Resource tab
  const [resources, setResources] = useState<string[]>([
    "Example Resource 1.pdf",
    "Example Resource 2.pdf",
  ]);
  const [remoteLabUrl, setRemoteLabUrl] = useState("www.remotelab.com");

  // Expanded account accordion to view participant/student names
  const [expandedAccount, setExpandedAccount] = useState<string | null>(null);

  const toggleAccountExpand = (name: string) => {
    setExpandedAccount((current) => (current === name ? null : name));
  };

  const isPublic = item?.accountType === "PUBLIC" || item?.classType === "Public";

  // Mock accounts and student lists
  // If Private: only and only 1 account
  // If Public: can be multiple accounts
  const accounts: AccountItem[] = useMemo(() => {
    if (!isPublic) {
      const pCount = item?.participantCount || 4;
      const telkomParticipants: Participant[] = [
        { name: "Rian Hidayat", email: "rian.h@telkom.co.id" },
        { name: "Siti Nurhaliza", email: "siti.n@telkom.co.id" },
        { name: "Tri Wahyuni", email: "tri.w@telkom.co.id" },
        { name: "Umar Bakri", email: "umar.b@telkom.co.id" },
        { name: "Vina Pandu", email: "vina.p@telkom.co.id" },
        { name: "Wahyu Setiawan", email: "wahyu.s@telkom.co.id" },
        { name: "Yoga Pratama", email: "yoga.p@telkom.co.id" },
        { name: "Zainal Abidin", email: "zainal.a@telkom.co.id" },
      ].slice(0, pCount);

      return [
        {
          name: item?.accountName || "PT Telkom Indonesia",
          participants: telkomParticipants,
        },
      ];
    }

    return [
      {
        name: "Global Insight",
        participants: [
          { name: "Andi Wijaya", email: "andi.w@globalinsight.com" },
          { name: "Dewi Sartika", email: "dewi.s@globalinsight.com" },
        ],
      },
      {
        name: "IdeateInti",
        participants: [
          { name: "Budi Santoso", email: "budi.s@ideateinti.com" },
          { name: "Citra Lestari", email: "citra.l@ideateinti.com" },
          { name: "Deni Pratama", email: "deni.p@ideateinti.com" },
          { name: "Eko Prasetyo", email: "eko.p@ideateinti.com" },
          { name: "Fajar Nugraha", email: "fajar.n@ideateinti.com" },
          { name: "Gita Gutawa", email: "gita.g@ideateinti.com" },
          { name: "Hadi Kusuma", email: "hadi.k@ideateinti.com" },
          { name: "Indah Permata", email: "indah.p@ideateinti.com" },
          { name: "Joko Anwar", email: "joko.a@ideateinti.com" },
        ],
      },
      {
        name: "PT Timah Jakarta",
        participants: [
          { name: "Kurniawan Putra", email: "kurniawan@timah.co.id" },
          { name: "Lukman Hakim", email: "lukman@timah.co.id" },
          { name: "Maya Rosalina", email: "maya@timah.co.id" },
          { name: "Nanda Saputra", email: "nanda@timah.co.id" },
        ],
      },
    ];
  }, [isPublic, item?.accountName, item?.participantCount]);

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

  const handleClose = () => {
    setClosing(true);
    setTimeout(() => {
      onClose();
    }, 250);
  };

  // Close on Escape key
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);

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

  if (!open && !mounted) return null;

  const handleSave = () => {
    showToast("Session Plan saved successfully.");
    handleClose();
  };

  const handleShareResource = () => {
    showToast("Resource shared to students successfully.");
  };

  const handleDeleteResource = (index: number) => {
    setResources((prev) => prev.filter((_, i) => i !== index));
    showToast("Resource removed.");
  };

  const handleFilesAdded = (files: File[]) => {
    if (!files.length) return;
    const names = files.map((f) => f.name);
    setResources((prev) => [...prev, ...names]);
    showToast(`Uploaded ${names.length} file(s)`);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className={`fixed inset-0 bg-black/40 transition-opacity ${closing ? "animate-fade-out" : "animate-fade-in"
          }`}
        onClick={handleClose}
        aria-hidden="true"
      />

      {/* Sidebar Drawer Panel (flush right, full height, w-[500px]) */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Sessions Plan"
        className={`relative z-10 flex h-full w-full max-w-[500px] flex-col justify-between gap-6 border-l border-gray-200 bg-white p-6 shadow-2xl overflow-y-auto ${closing ? "animate-slide-out-right" : "animate-slide-in-right"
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
                        {item?.courseName || "Power BI Fundamental"} {item?.courseCode ? `| ${item.courseCode}` : "| 002"}
                      </p>
                      <p className="text-xs font-medium text-rose-600 font-sans">Data Analytics</p>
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
                          Public (<span className="font-normal text-rose-600">{item?.accountCount ?? 4} Account</span>)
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
                      {item?.dateSessionDisplay || "14, 19 Aug 2026"}
                    </div>
                  </div>

                  {/* Room / Place with pushpin LordIcon */}
                  <div className="flex items-center justify-between gap-6">
                    <div className="flex w-40 items-center gap-2 text-sm font-medium text-zinc-950/60 font-sans">
                      <LordIcon src="pushpin" size={18} colors="primary:#475569,secondary:#64748b" />
                      <span>Room or Place</span>
                    </div>
                    <div className="flex-1 text-sm font-medium text-gray-600 font-sans">
                      {item?.roomOrPlace || "PT Sudrajat, Jakarta"}
                    </div>
                  </div>

                  {/* Class Code Callout with qr-code LordIcon */}
                  <div className="self-stretch p-3 bg-blue-500/20 rounded-xl outline outline-1 outline-offset-[-1px] outline-blue-500 inline-flex flex-col justify-start items-start gap-[3px]">
                    <div className="self-stretch flex flex-col justify-start items-start gap-6">
                      <div className="w-40 inline-flex justify-start items-center gap-2">
                        <LordIcon src="qr-code" size={18} colors="primary:#3b82f6,secondary:#3b82f6" />
                        <div className="justify-start text-blue-500 text-sm font-medium font-['DM_Sans']">
                          Class Code:
                        </div>
                      </div>
                    </div>
                    <div className="self-stretch flex flex-col justify-start items-start gap-3">
                        <div className="self-stretch justify-start text-blue-500 text-2xl font-medium font-sans">
                          {item?.classCode || item?.courseCode || "C867B1"}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Training Account Section (Single for Private, Multiple for Public) */}
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="text-base font-medium text-rose-600 font-sans">
                      Training Account {isPublic ? "(Public)" : "(Private)"}
                    </span>
                    <span className="text-xs text-zinc-400 font-sans">
                      {accounts.length} Account{accounts.length > 1 ? "s" : ""}
                    </span>
                  </div>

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
                                {acc.participants.length > 1 ? "s" : ""}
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
                                      Student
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
                </div>
              </div>
          )}

              {/* Tab Content 2: Class Resource */}
              {activeTab === "resource" && (
                <div className="flex flex-col gap-6">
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
                          <p className="text-[10px] text-zinc-400">PDF, PPT, DOCX up to 10MB</p>
                        </div>
                      }
                    />

                    {/* Uploaded Resources List */}
                    <div className="flex flex-col gap-2 rounded-xl border border-rose-50 bg-neutral-50 p-3">
                      <div className="flex flex-col gap-2">
                        {resources.map((res, index) => (
                          <div key={index} className="flex items-center justify-between gap-3">
                            <span className="truncate text-sm font-medium text-zinc-950/60 font-sans">
                              {res}
                            </span>
                            <div className="flex items-center gap-1">
                              <IconButton
                                label="Download"
                                icon="download"
                                size="sm"
                                variant="default"
                                onClick={() => showToast(`Downloading ${res}...`)}
                              />
                              <IconButton
                                label="Delete"
                                icon="trash"
                                size="sm"
                                variant="destructive"
                                onClick={() => handleDeleteResource(index)}
                              />
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Share Resource to Student */}
                      <Button
                        variant="primary"
                        size="sm"
                        fullWidth
                        rightIcon="send"
                        onClick={handleShareResource}
                      >
                        Share Resource to Student
                      </Button>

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
                        Class resources will be available on the E-Courseware page for students, and you can share them at
                        least one day before the training begins.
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
                        placeholder="www.remotelab.com"
                      />
                    </div>
                  </div>

                  {/* Pre & Post Test Section with leftIcon="pen" */}
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <span className="text-base font-medium text-rose-600 font-sans">Pre &amp; Post Test</span>
                      <Badge variant="success" showDot>
                        Question Is Set
                      </Badge>
                    </div>
                    <div className="flex flex-col gap-3 rounded-xl border border-rose-50 bg-neutral-50 p-3">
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
                  </div>
                </div>
              )}
            </div>

        {/* Footer Action */}
          <div className="pt-4 mt-auto">
            <Button variant="primary" fullWidth rightIcon="floppy-disk" onClick={handleSave}>
              Save Session Plan
            </Button>
          </div>
      </aside>
    </div>
  );
}
