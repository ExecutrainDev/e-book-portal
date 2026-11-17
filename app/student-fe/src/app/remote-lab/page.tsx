"use client";

import { useEffect, useState } from "react";
import { ROLES } from "@mis/shared-types";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { IconButton } from "@mis/ui/icon-button";
import { InfoBox } from "@mis/ui/info-box";
import { LordIcon } from "@mis/ui/lord-icon";
import { Modal } from "@mis/ui/modal";
import { createApiClient } from "@mis/api-client";
import { useStudentPortalAuth } from "@/providers/student-portal-auth-provider";
import { StudentPortalShell } from "@/components/student-portal-shell";

const apiRequest = createApiClient(
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000",
);

export type LabHistoryItem = {
  id: string;
  courseName: string;
  period: string;
  duration: string;
};

export type RemoteLabItem = {
  id: string;
  courseName: string;
  classCode: string;
  trainerName: string;
  isShared: boolean;
  status: "Active" | "Waiting for Trainer" | "Closed";
  startPeriod: string;
  endPeriod: string;
  labUrl?: string;
  vmId?: string;
  notes?: string;
};

const INITIAL_REMOTE_LABS: RemoteLabItem[] = [
  {
    id: "rl-1",
    courseName: "Power BI Fundamental — Lab Environment",
    classCode: "E001",
    trainerName: "Bagus Prasetyo",
    isShared: true,
    status: "Active",
    startPeriod: "August 14, 09:00",
    endPeriod: "August 19, 18:00",
    labUrl: "https://lab.executrain.co.id/session/powerbi-fund-01",
    vmId: "VM-PBI-2026-081",
    notes: "Trainer Bagus Prasetyo has enabled Remote Lab access for this training.",
  },
  {
    id: "rl-2",
    courseName: "Advanced DAX & Tabular Modeling — Lab Environment",
    classCode: "E002",
    trainerName: "Bagus Prasetyo",
    isShared: false,
    status: "Waiting for Trainer",
    startPeriod: "August 22, 09:00",
    endPeriod: "August 25, 18:00",
    vmId: "VM-DAX-2026-042",
    notes: "Trainer has not released the Remote Lab link for this session yet. Access will be unlocked automatically once shared by your trainer during class.",
  },
];

const MOCK_LAB_HISTORY: LabHistoryItem[] = [
  {
    id: "lh-1",
    courseName: "Excel 365 Data Analytics",
    period: "24, 27, 29 Jul 2026",
    duration: "14 hr 20 m",
  },
  {
    id: "lh-2",
    courseName: "Fundamental of Cloud",
    period: "20, 24 Jul 2026",
    duration: "6 hr 05 m",
  },
  {
    id: "lh-3",
    courseName: "SQL for Business Analysts",
    period: "10, 12 Jun 2026",
    duration: "12 hr 00 m",
  },
];

export default function RemoteLabPage() {
  const { keycloak, activeRole } = useStudentPortalAuth();
  const [labs, setLabs] = useState<RemoteLabItem[]>(INITIAL_REMOTE_LABS);
  const [guideModalOpen, setGuideModalOpen] = useState(false);
  const [selectedLab, setSelectedLab] = useState<RemoteLabItem>(INITIAL_REMOTE_LABS[0]);

  // Fetch real trainer-shared remote lab data from internal API
  useEffect(() => {
    let isMounted = true;
    async function fetchRemoteLabs() {
      if (!keycloak?.token || activeRole !== ROLES.STUDENT) return;
      try {
        await keycloak.updateToken(30);
        const res = await apiRequest<{
          items?: Array<{
            id: string;
            courseName: string;
            trainerName?: string;
            remoteLabUrl?: string | null;
            remoteLabShared?: boolean;
            startPeriod?: string;
            endPeriod?: string;
            status?: string;
          }>;
        }>("/api/v1/internal/courseware/me", keycloak.token, activeRole);

        if (isMounted && res?.items && res.items.length > 0) {
          const mappedLabs: RemoteLabItem[] = res.items.map((item) => {
            const hasLab = Boolean(item.remoteLabUrl);
            return {
              id: item.id,
              courseName: `${item.courseName} — Lab Environment`,
              classCode: "",
              trainerName: item.trainerName || "Sarah Jenkins",
              isShared: hasLab,
              status: hasLab ? "Active" : "Waiting for Trainer",
              startPeriod: item.startPeriod || "TBA",
              endPeriod: item.endPeriod || "TBA",
              labUrl: item.remoteLabUrl || undefined,
              vmId: `VM-${item.courseName.slice(0, 3).toUpperCase()}-2026`,
              notes: hasLab
                ? `Trainer ${item.trainerName || "Sarah Jenkins"} has enabled Remote Lab access for this training.`
                : "Trainer has not released the Remote Lab link for this session yet. Access will be unlocked automatically once shared by your trainer during class.",
            };
          });
          setLabs(mappedLabs);
          const firstActive = mappedLabs.find((l) => l.isShared) || mappedLabs[0];
          setSelectedLab(firstActive);
        }
      } catch (err) {
        console.error("Failed to fetch remote labs:", err);
      }
    }

    void fetchRemoteLabs();
    return () => {
      isMounted = false;
    };
  }, [keycloak, activeRole]);

  const handleOpenRemoteLab = (labUrl?: string) => {
    const targetUrl = labUrl || "https://lab.executrain.co.id/session/powerbi-fund-01";
    window.open(targetUrl, "_blank", "noopener,noreferrer");
  };

  const handleOpenGuide = (lab: RemoteLabItem) => {
    setSelectedLab(lab);
    setGuideModalOpen(true);
  };

  const activeSharedLabsCount = labs.filter((l) => l.isShared).length;

  return (
    <StudentPortalShell title="Remote Lab">
      <div className="w-full pr-6 py-6 inline-flex flex-col justify-start items-start gap-6 font-sans">
        {/* Header Card */}
        <div className="self-stretch p-5 bg-white rounded-3xl outline outline-1 outline-offset-[-1px] outline-rose-50 inline-flex justify-between items-center shadow-xs">
          <div className="w-full max-w-3xl inline-flex flex-col justify-start items-start gap-1.5">
            <div className="flex items-center gap-3">
              <h1 className="text-gray-600 text-3xl font-medium font-sans">
                Remote Lab
              </h1>
              <Badge variant="neutral">
                {activeSharedLabsCount} {activeSharedLabsCount === 1 ? "Lab" : "Labs"} Available
              </Badge>
            </div>
            <p className="self-stretch justify-start text-zinc-950/60 text-sm font-normal font-sans">
              Access your virtual cloud training lab environments allocated for your enrolled courses.
              Lab links become active once shared by your course trainer during the active training period.
            </p>
          </div>
        </div>

        {/* Two Column Layout */}
        <div className="self-stretch flex flex-col xl:flex-row justify-start items-stretch gap-6">
          {/* Left Column: Course Remote Labs */}
          <div className="w-full xl:w-[620px] shrink-0 p-5 bg-white rounded-3xl outline outline-1 outline-offset-[-1px] outline-rose-50 flex flex-col justify-start items-start gap-6 shadow-xs">
            {/* Card Header */}
            <div className="self-stretch inline-flex justify-between items-center">
              <div className="inline-flex items-center gap-3">
                <LordIcon
                  src="desktop-alt"
                  size={20}
                  colors="primary:#de1641,secondary:#de1641"
                />
                <span className="text-rose-600 text-base font-medium font-sans">
                  Active & Scheduled Labs
                </span>
              </div>
              <span className="text-xs text-zinc-400 font-sans">
                Student: <strong className="text-gray-700">student@executrain.co.id</strong>
              </span>
            </div>

            {/* Dashed Separator */}
            <div className="flex w-full items-center">
              <svg
                className="h-[1px] w-full overflow-visible"
                xmlns="http://www.w3.org/2000/svg"
              >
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

            {/* List of Enrolled Lab Environments */}
            <div className="self-stretch flex flex-col gap-4">
              {labs.map((lab) => {
                const isShared = lab.isShared;

                return (
                  <div
                    key={lab.id}
                    className={`self-stretch p-4 rounded-xl outline outline-1 outline-offset-[-1px] flex flex-col justify-center items-start gap-3.5 shadow-xs transition-all ${
                      isShared
                        ? "bg-white outline-rose-100"
                        : "bg-neutral-50/70 outline-neutral-200/80"
                    }`}
                  >
                    <div className="self-stretch inline-flex justify-between items-start gap-3">
                      <div className="inline-flex items-center gap-3 min-w-0">
                        <div
                          className={`size-10 px-3 py-2.5 rounded-[100px] flex justify-center items-center gap-3 shrink-0 shadow-xs ${
                            isShared
                              ? "bg-radial-[at_50%_0%] from-amber-400 to-orange-500 text-white"
                              : "bg-neutral-200 text-neutral-400"
                          }`}
                        >
                          <LordIcon
                            src="desktop-alt"
                            size={20}
                            colors={isShared ? "primary:#ffffff,secondary:#ffffff" : "primary:#9ca3af,secondary:#9ca3af"}
                          />
                        </div>
                        <div className="inline-flex flex-col justify-start items-start gap-0.5 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-gray-700 text-base font-medium truncate font-sans">
                              {lab.courseName}
                            </span>
                          </div>
                          <div className="text-xs font-sans">
                            <span className="text-zinc-950/60 font-normal">Active: </span>
                            <span className={isShared ? "text-rose-600 font-medium" : "text-neutral-600 font-medium"}>
                              {lab.startPeriod}
                            </span>
                            <span className="text-zinc-950/60 font-normal"> to </span>
                            <span className={isShared ? "text-rose-600 font-medium" : "text-neutral-600 font-medium"}>
                              {lab.endPeriod}
                            </span>
                            <span className="text-zinc-950/60 font-normal"> WIB</span>
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0 pt-0.5">
                        {isShared ? (
                          <Badge variant="success" showDot>
                            Active
                          </Badge>
                        ) : (
                          <Badge variant="neutral" showDot={false}>
                            Waiting for Trainer
                          </Badge>
                        )}
                      </div>
                    </div>


                    {/* Dashed Separator */}
                    <div className="flex w-full items-center">
                      <svg
                        className="h-[1px] w-full overflow-visible"
                        xmlns="http://www.w3.org/2000/svg"
                      >
                        <line
                          x1="0"
                          y1="0"
                          x2="100%"
                          y2="0"
                          stroke="rgba(9, 9, 11, 0.15)"
                          strokeWidth="1"
                          strokeDasharray="8 4"
                        />
                      </svg>
                    </div>

                    {/* Action Buttons */}
                    <div className="inline-flex justify-start items-center gap-3 flex-wrap">
                      {isShared ? (
                        <>
                          <Button
                            variant="primary"
                            rightIcon="arrow-right"
                            className="cursor-pointer font-sans"
                            onClick={() => handleOpenRemoteLab(lab.labUrl)}
                          >
                            Open Remote Lab
                          </Button>

                          <Button
                            variant="ghost"
                            rightIcon="file-text"
                            className="text-rose-600 font-medium hover:bg-rose-50/50 cursor-pointer font-sans"
                            onClick={() => handleOpenGuide(lab)}
                          >
                            Connection Guide
                          </Button>
                        </>
                      ) : (
                        <Button
                          variant="gray"
                          disabled
                          leftIcon="clock"
                          className="opacity-70 cursor-not-allowed font-sans text-xs"
                        >
                          Locked (Waiting for Trainer)
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Info Notice Box */}
            <InfoBox
              title="Remote Lab Periode"
              variant="solid"
              icon="info"
              className="self-stretch"
            >
              Automatic access to remote lab will be closed after the course period ends.
              Make sure to save your work before the end of each session.
            </InfoBox>
          </div>

          {/* Right Column: Lab History */}
          <div className="flex-1 min-w-[340px] p-5 bg-white rounded-3xl outline outline-1 outline-offset-[-1px] outline-rose-50 flex flex-col justify-start items-start gap-6 shadow-xs">
            {/* Card Header */}
            <div className="self-stretch inline-flex justify-start items-center gap-3">
              <LordIcon
                src="clock"
                size={20}
                colors="primary:#de1641,secondary:#de1641"
              />
              <span className="flex-1 justify-start text-rose-600 text-base font-semibold font-sans">
                Lab History
              </span>
            </div>

            {/* Dashed Separator */}
            <div className="flex w-full items-center">
              <svg
                className="h-[1px] w-full overflow-visible"
                xmlns="http://www.w3.org/2000/svg"
              >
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

            {/* Lab History Table matching MIS ExecuTrain design */}
            <div className="overflow-x-auto rounded-xl border border-[#E9E9E9] w-full">
              <table className="w-full text-left text-sm font-sans">
                <thead className="border-b border-[#E9E9E9] bg-neutral-100 text-sm font-normal text-zinc-950/60">
                  <tr>
                    <th className="px-4 py-3 font-normal text-zinc-950/40 uppercase">
                      COURSE
                    </th>
                    <th className="px-4 py-3 font-normal text-zinc-950/40 uppercase">
                      PERIODE
                    </th>
                    <th className="px-4 py-3 font-normal text-zinc-950/40 uppercase">
                      USE DURATION
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9E9E9]">
                  {MOCK_LAB_HISTORY.map((item) => (
                    <tr
                      key={item.id}
                      className="transition-colors hover:bg-neutral-50/50"
                    >
                      <td className="px-4 py-3.5 font-medium text-gray-800">
                        {item.courseName}
                      </td>
                      <td className="px-4 py-3.5 font-medium text-zinc-950/70 whitespace-pre-line">
                        {item.period}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-rose-600">
                        {item.duration}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Connection Guide Modal */}
      <Modal
        open={guideModalOpen}
        onClose={() => setGuideModalOpen(false)}
        className="max-w-2xl w-full p-6 bg-white rounded-3xl border border-rose-50 shadow-2xl flex flex-col gap-5 font-sans"
      >
        <header className="flex items-center justify-between border-b border-rose-50 pb-3">
          <div className="flex items-center gap-3">
            <LordIcon
              src="desktop-alt"
              size={24}
              colors="primary:#de1641,secondary:#de1641"
            />
            <h2 className="text-2xl font-medium text-gray-700 font-sans">
              Remote Lab Connection Guide
            </h2>
          </div>
          <IconButton
            label="Close"
            icon="cross"
            size="sm"
            onClick={() => setGuideModalOpen(false)}
          />
        </header>

        <div className="flex flex-col gap-4 text-sm text-zinc-700 leading-relaxed font-sans">
          {/* Server & Account Badges */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3 bg-neutral-50 rounded-xl border border-rose-50 flex items-center justify-between">
              <div className="flex flex-col">
                <span className="text-xs text-zinc-400 font-sans">Lab Server</span>
                <span className="text-sm font-semibold text-gray-800 font-sans">
                  lab.executrain.co.id (Port 443 / SSL)
                </span>
              </div>
              <Badge variant="success" showDot>
                Online
              </Badge>
            </div>

            <div className="p-3 bg-neutral-50 rounded-xl border border-rose-50 flex items-center justify-between">
              <div className="flex flex-col">
                <span className="text-xs text-zinc-400 font-sans">Allocated Account</span>
                <span className="text-sm font-semibold text-gray-800 font-sans">
                  student@executrain.co.id
                </span>
              </div>
              <span className="text-xs px-2 py-0.5 rounded bg-rose-50 text-rose-600 font-medium">
                {selectedLab.vmId || "VM-PBI-2026-081"}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-rose-600">
              How to Connect:
            </h3>
            <ol className="list-decimal list-inside space-y-2 text-zinc-600 text-xs">
              <li>
                Click the <strong>Open Remote Lab</strong> or <strong>Launch Lab</strong> button below to open the secure web-based remote desktop portal.
              </li>
              <li>
                Your student session authentication (<code className="bg-neutral-100 px-1 py-0.5 rounded text-rose-600">student@executrain.co.id</code>) will automatically authenticate into your pre-provisioned virtual machine (<code className="bg-neutral-100 px-1 py-0.5 rounded text-gray-700">{selectedLab.vmId || "VM-PBI-2026-081"}</code>).
              </li>
              <li>
                All course tools, datasets, and labs for <strong>{selectedLab.courseName}</strong> are preloaded and configured by Trainer {selectedLab.trainerName}.
              </li>
              <li>
                Always store your finished work and progress files inside <code className="bg-neutral-100 px-1 py-0.5 rounded text-rose-600">C:\Student_Labs</code> before disconnecting.
              </li>
            </ol>
          </div>

          <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-center gap-2">
            <LordIcon src="warning-circle" size={18} colors="primary:#d97706" />
            <span>
              If you experience network latency or disconnection, ensure your browser or enterprise firewall permits outbound WebSocket connections on port 443.
            </span>
          </div>
        </div>

        <footer className="flex justify-end items-center gap-3 pt-3 border-t border-rose-50">
          <Button
            variant="gray"
            onClick={() => setGuideModalOpen(false)}
            className="cursor-pointer font-sans"
          >
            Close
          </Button>
          <Button
            variant="primary"
            rightIcon="arrow-right"
            onClick={() => {
              setGuideModalOpen(false);
              handleOpenRemoteLab(selectedLab.labUrl);
            }}
            className="cursor-pointer font-sans"
          >
            Launch Lab
          </Button>
        </footer>
      </Modal>
    </StudentPortalShell>
  );
}
