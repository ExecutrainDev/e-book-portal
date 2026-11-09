"use client";

import { useState } from "react";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { IconButton } from "@mis/ui/icon-button";
import { Input } from "@mis/ui/input";
import { LordIcon } from "@mis/ui/lord-icon";
import { Modal } from "@mis/ui/modal";
import { useToast } from "@mis/ui/toast";
import type { AssignedClass } from "../page";

export type SessionPlanModalProps = {
  open: boolean;
  item: AssignedClass | null;
  onClose: () => void;
  onManageTests: () => void;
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

  // Mock accounts for Module & Agenda tab
  const accounts = [
    { name: "Global Insight", participants: 2 },
    { name: "IdeateInti", participants: 9 },
    { name: "PT Timah Jakarta", participants: 4 },
  ];

  const handleSave = () => {
    showToast("Session Plan saved successfully.");
    onClose();
  };

  const handleShareResource = () => {
    showToast("Resource shared to students successfully.");
  };

  const handleDeleteResource = (index: number) => {
    setResources((prev) => prev.filter((_, i) => i !== index));
    showToast("Resource removed.");
  };

  const handleAddFileMock = () => {
    const newName = `Course_Material_${resources.length + 1}.pdf`;
    setResources((prev) => [...prev, newName]);
    showToast(`Uploaded ${newName}`);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      className="max-h-[92vh] w-full max-w-[500px] flex flex-col gap-6 overflow-y-auto p-6"
    >
      {/* Modal Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <IconButton label="Close" icon="close" size="sm" onClick={onClose} />
          <h2 className="text-2xl font-medium text-gray-600 font-sans">Sessions Plan</h2>
        </div>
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

              {/* Class Type */}
              <div className="flex items-center justify-between gap-6">
                <div className="flex w-40 items-center gap-2 text-sm font-medium text-zinc-950/60 font-sans">
                  <LordIcon src="course" size={18} colors="primary:#475569,secondary:#64748b" />
                  <span>Class Type</span>
                </div>
                <div className="flex-1 text-sm font-sans">
                  {item?.accountType === "PUBLIC" ? (
                    <span className="text-gray-600">
                      Public (<span className="font-normal text-rose-600">{item.accountCount ?? 4} Account</span>)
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
                <div className="flex-1 text-sm font-normal text-gray-600 font-sans">
                  {item?.dateSessionDisplay ?? "Fri 14 Aug, Wed 19 Aug 2026"}
                </div>
              </div>

              {/* Room / Place */}
              <div className="flex items-center justify-between gap-6">
                <div className="flex w-40 items-center gap-2 text-sm font-medium text-zinc-950/60 font-sans">
                  <LordIcon src="building" size={18} colors="primary:#475569,secondary:#64748b" />
                  <span>Room / Place</span>
                </div>
                <div className="flex-1 text-sm font-normal text-gray-600 font-sans">
                  {item?.roomOrPlace ?? "Bright"}
                </div>
              </div>

              {/* Class Code Box */}
              <div className="flex flex-col gap-1 rounded-xl border border-blue-500 bg-blue-500/20 p-3">
                <div className="flex items-center gap-2 text-sm font-medium text-blue-500 font-sans">
                  <LordIcon src="link" size={16} colors="primary:#3b82f6,secondary:#3b82f6" />
                  <span>Class Code:</span>
                </div>
                <div className="text-2xl font-medium text-blue-500 font-sans">C867B1</div>
              </div>
            </div>
          </div>

          {/* Training Account Section */}
          <div className="flex flex-col gap-3">
            <span className="text-base font-medium text-rose-600 font-sans">Training Account</span>
            <div className="flex flex-col gap-3">
              {accounts.map((acc, index) => (
                <div
                  key={index}
                  className="flex items-center gap-4 rounded-xl border border-rose-50 bg-neutral-50 p-3"
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600">
                    <LordIcon src="building" size={18} colors="primary:#de1641,secondary:#de1641" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-gray-600 font-sans">{acc.name}</p>
                    <p className="text-sm font-sans">
                      <span className="font-normal text-rose-600">{acc.participants} </span>
                      <span className="font-normal text-zinc-950/60">Participant</span>
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Footer Action */}
          <div className="pt-2">
            <Button variant="primary" fullWidth leftIcon="save" onClick={handleSave}>
              Save Session Plan
            </Button>
          </div>
        </div>
      )}

      {/* Tab Content 2: Class Resource */}
      {activeTab === "resource" && (
        <div className="flex flex-col gap-6">
          {/* Class Resource Card */}
          <div className="flex flex-col gap-3">
            <span className="text-base font-medium text-rose-600 font-sans">Class Resource</span>
            <div className="flex flex-col gap-3 rounded-xl border border-rose-50 bg-neutral-50 p-3">
              {/* Upload Section */}
              <div className="flex flex-col gap-1">
                <span className="text-sm font-normal text-gray-600 font-sans">
                  Upload Additional Resource
                </span>
                <div
                  onClick={handleAddFileMock}
                  className="flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-rose-600 bg-neutral-50 p-6 transition-colors hover:bg-neutral-100"
                >
                  <span className="flex size-10 items-center justify-center rounded-full bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-sm">
                    <LordIcon src="upload" size={20} colors="primary:#ffffff,secondary:#ffffff" />
                  </span>
                  <p className="text-center text-sm font-normal text-gray-600 font-sans">
                    Drag / Drop the file here or{" "}
                    <span className="text-rose-600">Choose file from Computer</span>
                  </p>
                </div>
                <span className="text-xs font-normal text-zinc-950/60 font-sans">Maximal Size 10MB</span>
              </div>

              <div className="h-px bg-zinc-950/20" />

              {/* Resource Files List */}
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
                        variant="danger"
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

              <div className="h-px bg-zinc-950/20" />

              {/* Info Notice Box */}
              <div className="flex flex-col gap-2 rounded-2xl border border-blue-500 bg-blue-500/20 p-3">
                <div className="flex items-center gap-1.5 text-sm font-medium text-blue-500 font-sans">
                  <LordIcon src="book" size={16} colors="primary:#3b82f6,secondary:#3b82f6" />
                  <span>Class Resource</span>
                </div>
                <p className="text-xs font-normal text-slate-700 font-sans leading-relaxed">
                  Class resources will be available on the E-Courseware page for students, and you can share them at
                  least one day before the training begins.
                </p>
              </div>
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

          {/* Pre & Post Test Section */}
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
                leftIcon="file-text"
                onClick={onManageTests}
              >
                Manage Pre &amp; Post Test
              </Button>
            </div>
          </div>

          {/* Footer Action */}
          <div className="pt-2">
            <Button variant="primary" fullWidth leftIcon="save" onClick={handleSave}>
              Save Session Plan
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
