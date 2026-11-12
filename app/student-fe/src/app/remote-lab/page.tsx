"use client";

import { useState } from "react";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { IconButton } from "@mis/ui/icon-button";
import { LordIcon } from "@mis/ui/lord-icon";
import { Modal } from "@mis/ui/modal";
import { StudentPortalShell } from "@/components/student-portal-shell";

export type LabHistoryItem = {
  id: string;
  courseName: string;
  period: string;
  duration: string;
};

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
];

export default function RemoteLabPage() {
  const [guideModalOpen, setGuideModalOpen] = useState(false);

  const handleOpenRemoteLab = () => {
    // Open Remote Lab interface in a new window/tab
    window.open("https://lab.executrain.co.id/session/powerbi-fund-01", "_blank");
  };

  return (
    <StudentPortalShell title="Remote Lab">
      <div className="w-full pr-6 py-6 inline-flex flex-col justify-start items-start gap-6 font-sans">
        {/* Header Card */}
        <div className="self-stretch p-5 bg-white rounded-3xl outline outline-1 outline-offset-[-1px] outline-rose-50 inline-flex justify-between items-center shadow-xs">
          <div className="w-[671px] inline-flex flex-col justify-start items-start gap-1.5">
            <h1 className="self-stretch justify-start text-gray-600 text-3xl font-medium font-sans">
              Remote Lab
            </h1>
            <p className="self-stretch justify-start text-zinc-950/60 text-sm font-normal font-sans">
              The remote lab is a link to the ongoing course during the course period.
            </p>
          </div>
        </div>

        {/* Two Column Layout matching Figma */}
        <div className="self-stretch flex flex-col lg:flex-row justify-start items-stretch gap-6">
          {/* Left Column: Active Remote Lab Card */}
          <div className="w-full lg:w-[560px] shrink-0 p-5 bg-white rounded-3xl outline outline-1 outline-offset-[-1px] outline-rose-50 flex flex-col justify-start items-start gap-6 shadow-xs">
            {/* Card Header */}
            <div className="self-stretch inline-flex justify-start items-center gap-3">
              <LordIcon
                src="desktop-alt"
                size={20}
                colors="primary:#de1641,secondary:#de1641"
              />
              <span className="flex-1 justify-start text-rose-600 text-base font-medium font-sans">
                Active Remote Lab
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

            {/* Active Lab Item Card - white background as requested */}
            <div className="self-stretch p-4 bg-white rounded-xl outline outline-1 outline-offset-[-1px] outline-rose-100 flex flex-col justify-center items-start gap-4 shadow-xs">
              <div className="self-stretch inline-flex justify-start items-center gap-3">
                <div className="size-10 px-3 py-2.5 bg-radial-[at_50%_0%] from-red-400 to-orange-600 rounded-[100px] flex justify-center items-center gap-3 shrink-0 shadow-xs">
                  <LordIcon
                    src="desktop-alt"
                    size={20}
                    colors="primary:#ffffff,secondary:#ffffff"
                  />
                </div>
                <div className="flex-1 inline-flex flex-col justify-start items-start gap-0.5 min-w-0">
                  <div className="self-stretch justify-start text-gray-700 text-base font-medium truncate font-sans">
                    Power BI Fundamental — Lab Environment
                  </div>
                  <div className="justify-start text-xs font-sans">
                    <span className="text-zinc-950/60 font-normal">Active from </span>
                    <span className="text-rose-600 font-medium">August 14, 09:00 </span>
                    <span className="text-zinc-950/60 font-normal">to </span>
                    <span className="text-rose-600 font-medium">August 19, 18:00</span>
                    <span className="text-zinc-950/60 font-normal"> WIB</span>
                  </div>
                </div>
                <div className="shrink-0">
                  <Badge variant="success" showDot>
                    Active
                  </Badge>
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
                    stroke="rgba(9, 9, 11, 0.2)"
                    strokeWidth="1"
                    strokeDasharray="10 5"
                  />
                </svg>
              </div>

              {/* Action Buttons */}
              <div className="inline-flex justify-start items-center gap-3 flex-wrap">
                <Button
                  variant="primary"
                  rightIcon="arrow-right"
                  className="cursor-pointer font-sans"
                  onClick={handleOpenRemoteLab}
                >
                  Open Remote Lab
                </Button>

                <Button
                  variant="ghost"
                  rightIcon="file-text"
                  className="text-rose-600 font-medium hover:bg-rose-50/50 cursor-pointer font-sans"
                  onClick={() => setGuideModalOpen(true)}
                >
                  Connection Guide
                </Button>
              </div>
            </div>

            {/* Info Notice Box */}
            <div className="self-stretch px-3 py-2.5 bg-blue-500/20 rounded-3xl outline outline-1 outline-offset-[-1px] outline-blue-500 flex flex-col justify-center items-start gap-1">
              <div className="inline-flex justify-start items-center gap-1.5">
                <LordIcon
                  src="info"
                  size={18}
                  colors="primary:#3b82f6,secondary:#3b82f6"
                />
                <span className="justify-start text-blue-600 text-sm font-medium font-sans">
                  Remote Lab Periode
                </span>
              </div>
              <p className="self-stretch justify-start text-slate-900/60 text-xs font-normal font-sans">
                Automatic access to remote lab will be closed after the course period
                ends.
              </p>
            </div>
          </div>

          {/* Right Column: Lab History - increased weight */}
          <div className="flex-1 min-w-[360px] p-5 bg-white rounded-3xl outline outline-1 outline-offset-[-1px] outline-rose-50 flex flex-col justify-start items-start gap-6 shadow-xs">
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

            {/* Lab History Table matching MIS-frontend style with enhanced weight */}
            <div className="overflow-x-auto rounded-xl border border-[#E9E9E9] w-full">
              <table className="w-full text-left text-sm font-sans">
                <thead className="border-b border-[#E9E9E9] bg-neutral-100 text-sm font-semibold text-gray-700">
                  <tr>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-gray-600">
                      COURSE
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-gray-600">
                      PERIODE
                    </th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-gray-600">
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

          <div className="flex flex-col gap-3">
            <h3 className="text-sm font-semibold text-gray-800 uppercase tracking-wider text-rose-600">
              How to Connect:
            </h3>
            <ol className="list-decimal list-inside space-y-2 text-zinc-600 text-xs">
              <li>
                Click the <strong>Open Remote Lab</strong> button to access the web-based
                remote desktop gateway directly in your browser without requiring extra
                software.
              </li>
              <li>
                Your student authentication token will be automatically applied to log you
                into your allocated virtual machine.
              </li>
              <li>
                All required tools (Power BI Desktop, SQL Management Studio, Sample
                Datasets) are pre-installed in the environment.
              </li>
              <li>
                Make sure to save your working files inside the{" "}
                <code className="bg-neutral-100 px-1 py-0.5 rounded text-rose-600">
                  C:\Student_Labs
                </code>{" "}
                folder before closing your session.
              </li>
            </ol>
          </div>

          <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-center gap-2">
            <LordIcon src="warning-circle" size={18} colors="primary:#d97706" />
            <span>
              If you experience disconnection or latency, ensure your network allows
              outbound WebSocket traffic on port 443.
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
              handleOpenRemoteLab();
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

