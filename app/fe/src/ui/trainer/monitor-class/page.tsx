"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { Dropdown } from "@mis/ui/dropdown";
import { IconButton } from "@mis/ui/icon-button";
import { LordIcon } from "@mis/ui/lord-icon";
import { Modal } from "@mis/ui/modal";
import { useToast } from "@mis/ui/toast";
import { AttachDocumentationModal } from "./dialog/attach-documentation-modal";
import { AssessStudentModal } from "./dialog/assess-student-modal";

type AttendanceRecord = {
  id: string;
  participant: string;
  account: string;
  session1: "Present" | "Absent";
  session2: "Present" | "Absent";
  session3: "Present" | "Absent";
  evaluation: "Taken" | "Not Taken";
};

type TestRecord = {
  id: string;
  participant: string;
  account: string;
  preTest: string;
  postTest: string;
  knowledgeGain: string;
  gainType: "high" | "moderate";
};

const MOCK_ATTENDANCE: AttendanceRecord[] = [
  {
    id: "att-1",
    participant: "Rizky Ananda",
    account: "PT Hexindo Adiperkasa",
    session1: "Present",
    session2: "Present",
    session3: "Absent",
    evaluation: "Not Taken",
  },
  {
    id: "att-2",
    participant: "Ahmad Syahputra",
    account: "PT Hexindo Adiperkasa",
    session1: "Present",
    session2: "Present",
    session3: "Present",
    evaluation: "Taken",
  },
  {
    id: "att-3",
    participant: "Bella Safitri",
    account: "PT Hexindo Adiperkasa",
    session1: "Present",
    session2: "Present",
    session3: "Absent",
    evaluation: "Not Taken",
  },
  {
    id: "att-4",
    participant: "Dimas Prasetyo",
    account: "PT Hexindo Adiperkasa",
    session1: "Present",
    session2: "Present",
    session3: "Absent",
    evaluation: "Not Taken",
  },
  {
    id: "att-5",
    participant: "Eka Wulandari",
    account: "PT Hexindo Adiperkasa",
    session1: "Present",
    session2: "Present",
    session3: "Absent",
    evaluation: "Not Taken",
  },
  {
    id: "att-6",
    participant: "Fajar Nugraha",
    account: "PT Hexindo Adiperkasa",
    session1: "Present",
    session2: "Present",
    session3: "Present",
    evaluation: "Taken",
  },
  {
    id: "att-7",
    participant: "Gita Gutawa",
    account: "PT Hexindo Adiperkasa",
    session1: "Present",
    session2: "Present",
    session3: "Absent",
    evaluation: "Not Taken",
  },
];

const MOCK_TESTS: TestRecord[] = [
  {
    id: "tst-1",
    participant: "Rizky Ananda",
    account: "PT Hexindo Adiperkasa",
    preTest: "4.00",
    postTest: "10.00",
    knowledgeGain: "6.00",
    gainType: "high",
  },
  {
    id: "tst-2",
    participant: "Ahmad Syahputra",
    account: "PT Hexindo Adiperkasa",
    preTest: "4.00",
    postTest: "6.00",
    knowledgeGain: "2.00",
    gainType: "moderate",
  },
  {
    id: "tst-3",
    participant: "Bella Safitri",
    account: "PT Hexindo Adiperkasa",
    preTest: "4.00",
    postTest: "10.00",
    knowledgeGain: "6.00",
    gainType: "high",
  },
  {
    id: "tst-4",
    participant: "Dimas Prasetyo",
    account: "PT Hexindo Adiperkasa",
    preTest: "4.00",
    postTest: "10.00",
    knowledgeGain: "6.00",
    gainType: "high",
  },
  {
    id: "tst-5",
    participant: "Eka Wulandari",
    account: "PT Hexindo Adiperkasa",
    preTest: "4.00",
    postTest: "10.00",
    knowledgeGain: "6.00",
    gainType: "high",
  },
  {
    id: "tst-6",
    participant: "Fajar Nugraha",
    account: "PT Hexindo Adiperkasa",
    preTest: "4.00",
    postTest: "10.00",
    knowledgeGain: "6.00",
    gainType: "high",
  },
  {
    id: "tst-7",
    participant: "Gita Gutawa",
    account: "PT Hexindo Adiperkasa",
    preTest: "4.00",
    postTest: "10.00",
    knowledgeGain: "6.00",
    gainType: "high",
  },
];

export default function TrainerMonitorClassPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [selectedClass, setSelectedClass] = useState("C867B1");
  const [activeTab, setActiveTab] = useState<"attendance" | "test">("attendance");
  const [presentCodeOpen, setPresentCodeOpen] = useState(false);
  const [currentSessionNumber, setCurrentSessionNumber] = useState(3);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [attachDocOpen, setAttachDocOpen] = useState(false);
  const [assessStudentOpen, setAssessStudentOpen] = useState(false);

  const classOptions = [
    { label: "Power BI Fundamental | 002", value: "C867B1" },
    { label: "Data Science with Python | DS101", value: "DS101" },
  ];

  const handleSendReminder = (participantName: string) => {
    showToast(`Reminder notification sent to ${participantName}`);
  };

  return (
    <AppShell title="Trainer | Monitor Class">
      <div className="flex flex-col gap-6">
        {/* Header Banner */}
        <section className="flex flex-col justify-between gap-4 rounded-3xl border border-rose-50 bg-white p-5 lg:flex-row lg:items-center">
          <div className="flex flex-wrap items-center gap-6">
            <h1 className="text-3xl font-medium text-gray-600 font-sans">Monitor Class</h1>

            {/* Pick Active Class */}
            <Dropdown
              label="Pick Active Class"
              value={selectedClass}
              onChange={setSelectedClass}
              options={classOptions}
              containerClassName="w-80 sm:w-96"
            />
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-3">
            <div className="relative">
              <Button
                variant="ghost"
                size="sm"
                leftIcon="check-list"
                className="outline outline-1 outline-offset-[-1px] outline-rose-50 !bg-neutral-50 !text-gray-600 hover:!bg-neutral-100 hover:outline-rose-300 font-sans cursor-pointer"
                onClick={() => setMoreMenuOpen((prev) => !prev)}
              >
                More
              </Button>

              {moreMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setMoreMenuOpen(false)}
                  />
                  <div className="absolute right-0 top-full mt-2 w-56 bg-white rounded-2xl shadow-[0px_4px_24px_0px_rgba(0,0,0,0.08)] border border-rose-50 p-2 flex flex-col gap-1.5 z-30">
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        setAttachDocOpen(true);
                      }}
                      className="group self-stretch h-9 px-3 py-2 rounded-[100px] inline-flex justify-start items-center gap-2.5 text-gray-600 hover:bg-rose-50 hover:text-rose-600 transition-colors text-xs font-medium font-sans cursor-pointer"
                    >
                      <LordIcon
                        src="image"
                        size={18}
                        trigger="hover"
                        target="button"
                        colors="primary:#4b5563,secondary:#4b5563"
                        className="transition-colors group-hover:[--lord-icon-primary:#de1641] group-hover:[--lord-icon-secondary:#de1641]"
                      />
                      <span>Attach Documentation</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        setAssessStudentOpen(true);
                      }}
                      className="group self-stretch h-9 px-3 py-2 rounded-[100px] inline-flex justify-start items-center gap-2.5 text-gray-600 hover:bg-rose-50 hover:text-rose-600 transition-colors text-xs font-medium font-sans cursor-pointer"
                    >
                      <LordIcon
                        src="star"
                        size={18}
                        trigger="hover"
                        target="button"
                        colors="primary:#4b5563,secondary:#4b5563"
                        className="transition-colors group-hover:[--lord-icon-primary:#de1641] group-hover:[--lord-icon-secondary:#de1641]"
                      />
                      <span>Assess Student</span>
                    </button>
                  </div>
                </>
              )}
            </div>

            <Button
              variant="primary"
              size="sm"
              leftIcon="tv"
              onClick={() => router.push("/trainer/monitor-class/present-code")}
            >
              Present Code
            </Button>
          </div>
        </section>

        {/* Dynamic Metric Cards depending on Tab */}
        {activeTab === "attendance" ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {/* Participants */}
            <div className="flex h-28 flex-col justify-start gap-1 rounded-3xl border border-rose-600 bg-white p-4">
              <div className="flex items-center gap-1.5">
                <LordIcon src="avatar" size={18} colors="primary:#475569,secondary:#64748b" />
                <span className="text-sm font-medium text-slate-900/60 font-sans">Participants</span>
              </div>
              <div className="text-3xl font-medium text-rose-600 font-sans">12</div>
              <div className="text-sm font-medium text-gray-600 font-sans">PT Hexindo Adiperkasa</div>
            </div>

            {/* Attendance Session (dynamically changes according to session) */}
            <div className="flex h-28 flex-col justify-start gap-1 rounded-3xl border border-rose-600 bg-white p-4">
              <div className="flex items-center gap-1.5">
                <LordIcon src="calendar-check" size={18} colors="primary:#475569,secondary:#64748b" />
                <span className="text-sm font-medium text-slate-900/60 font-sans">
                  Attendance Session {currentSessionNumber}
                </span>
              </div>
              <div className="text-3xl font-medium text-rose-600 font-sans">9 / 12</div>
              <div className="text-sm font-medium font-sans">
                <span className="text-green-500">75% </span>
                <span className="text-slate-900">Current session</span>
              </div>
            </div>

            {/* Not Check-Out */}
            <div className="flex h-28 flex-col justify-start gap-1 rounded-3xl border border-rose-600 bg-white p-4">
              <div className="flex items-center gap-1.5">
                <LordIcon src="cross-circle" size={18} colors="primary:#475569,secondary:#64748b" />
                <span className="text-sm font-medium text-slate-900/60 font-sans">Not Check-Out</span>
              </div>
              <div className="text-3xl font-medium text-rose-600 font-sans">3</div>
              <div className="text-sm font-medium text-slate-900 font-sans">Session starts at 09:00</div>
            </div>

            {/* Evaluation Filled */}
            <div className="flex h-28 flex-col justify-start gap-1 rounded-3xl border border-rose-600 bg-white p-4">
              <div className="flex items-center gap-1.5">
                <LordIcon src="pen" size={18} colors="primary:#475569,secondary:#64748b" />
                <span className="text-sm font-medium text-slate-900/60 font-sans">Evaluation Filled</span>
              </div>
              <div className="text-3xl font-medium text-rose-600 font-sans">0 / 12</div>
              <div className="text-sm font-medium text-slate-900 font-sans">Open after session</div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {/* Pre-Test Taken */}
            <div className="flex h-28 flex-col justify-start gap-1 rounded-3xl border border-rose-600 bg-white p-4">
              <div className="flex items-center gap-1.5">
                <LordIcon src="pen-nib" size={18} colors="primary:#475569,secondary:#64748b" />
                <span className="text-sm font-medium text-slate-900/60 font-sans">Pre-Test Taken</span>
              </div>
              <div className="text-3xl font-medium text-rose-600 font-sans">12 / 12</div>
              <div className="text-sm font-medium text-gray-600 font-sans">Average 52</div>
            </div>

            {/* Post-Test Taken */}
            <div className="flex h-28 flex-col justify-start gap-1 rounded-3xl border border-rose-600 bg-white p-4">
              <div className="flex items-center gap-1.5">
                <LordIcon src="pen-nib" size={18} colors="primary:#475569,secondary:#64748b" />
                <span className="text-sm font-medium text-slate-900/60 font-sans">Post-Test Taken</span>
              </div>
              <div className="text-3xl font-medium text-rose-600 font-sans">0 / 12</div>
              <div className="text-sm font-medium text-slate-900 font-sans">Open After Last Session</div>
            </div>

            {/* Knowledge Gain */}
            <div className="flex h-28 flex-col justify-start gap-1 rounded-3xl border border-rose-600 bg-white p-4">
              <div className="flex items-center gap-1.5">
                <LordIcon src="badge-check" size={18} colors="primary:#475569,secondary:#64748b" />
                <span className="text-sm font-medium text-slate-900/60 font-sans">Knowledge Gain</span>
              </div>
              <div className="text-3xl font-medium text-rose-600 font-sans">-</div>
              <div className="text-sm font-medium text-slate-900 font-sans">Available After Post-Test</div>
            </div>
          </div>
        )}

        {/* Main Content Card */}
        <section className="flex flex-col gap-6 rounded-3xl border border-rose-50 bg-white p-5">
          {/* Card Top Bar with Course info & Tabs */}
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            {/* Course Identity & Class Code */}
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-radial-[at_50%_0%] from-red-400 to-orange-600 text-white shadow-sm">
                <LordIcon src="book" size={20} colors="primary:#ffffff,secondary:#ffffff" />
              </span>
              <div className="flex flex-col gap-0.5">
                <h2 className="text-2xl font-medium text-gray-600 font-sans">
                  Power BI Fundamental | 002
                </h2>
                <span className="text-sm font-medium text-zinc-950/60 font-sans">
                  Session: 14, 17, 19 Aug 2026
                </span>
              </div>

              {/* Class Code Pill */}
              <div className="inline-flex items-center gap-2 rounded-full border border-blue-500 bg-blue-500/20 px-3 py-1.5">
                <span className="text-sm font-medium text-blue-500 font-sans">Class Code:</span>
                <span className="text-base font-medium text-blue-500 font-sans">C867B1</span>
              </div>
            </div>

            {/* Tab Switcher */}
            <div className="inline-flex items-center gap-1.5 rounded-full border border-rose-600 bg-neutral-50 p-1 self-start xl:self-auto">
              <button
                type="button"
                onClick={() => setActiveTab("attendance")}
                className={[
                  "flex h-8 items-center gap-2 rounded-full px-3 py-2 text-xs font-medium font-sans transition-all",
                  activeTab === "attendance"
                    ? "bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-sm"
                    : "text-rose-600 hover:bg-rose-50",
                ].join(" ")}
              >
                <LordIcon
                  src="avatars-group"
                  size={16}
                  colors={
                    activeTab === "attendance"
                      ? "primary:#ffffff,secondary:#ffffff"
                      : "primary:#de1641,secondary:#de1641"
                  }
                />
                <span>Participant Attendance</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("test")}
                className={[
                  "flex h-8 items-center gap-2 rounded-full px-3 py-2 text-xs font-medium font-sans transition-all",
                  activeTab === "test"
                    ? "bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-sm"
                    : "text-rose-600 hover:bg-rose-50",
                ].join(" ")}
              >
                <LordIcon
                  src="pen-nib"
                  size={16}
                  colors={
                    activeTab === "test"
                      ? "primary:#ffffff,secondary:#ffffff"
                      : "primary:#de1641,secondary:#de1641"
                  }
                />
                <span>Pre / Post Test</span>
              </button>
            </div>
          </div>

          {/* Table Container */}
          <div className="overflow-x-auto rounded-xl border border-[#E9E9E9]">
            {activeTab === "attendance" ? (
              /* Participant Attendance Table */
              <table className="w-full min-w-[950px] text-left text-sm font-sans">
                <thead className="border-b border-[#E9E9E9] bg-neutral-100 text-sm font-medium text-gray-600">
                  <tr>
                    <th className="px-3.5 py-3 text-xs font-medium uppercase tracking-wider text-gray-600">
                      PARTICIPANT
                    </th>
                    <th className="px-3.5 py-3 text-xs font-medium uppercase tracking-wider text-gray-600">
                      ACCOUNT
                    </th>
                    <th className="px-3.5 py-3 text-xs font-medium uppercase tracking-wider text-gray-600">
                      <span className="text-zinc-950/60 text-[11px] font-medium">SESSION 1</span>
                      <br />
                      <span className="text-gray-600 text-sm font-medium">14 AUG 2026</span>
                    </th>
                    <th className="px-3.5 py-3 text-xs font-medium uppercase tracking-wider text-gray-600">
                      <span className="text-zinc-950/60 text-[11px] font-medium">SESSION 2</span>
                      <br />
                      <span className="text-gray-600 text-sm font-medium">17 AUG 2026</span>
                    </th>
                    <th className="px-3.5 py-3 text-xs font-medium uppercase tracking-wider text-gray-600">
                      <span className="text-zinc-950/60 text-[11px] font-medium">SESSION 3</span>
                      <br />
                      <span className="text-gray-600 text-sm font-medium">19 AUG 2026</span>
                    </th>
                    <th className="px-3.5 py-3 text-xs font-medium uppercase tracking-wider text-gray-600">
                      EVALUATION
                    </th>
                    <th className="px-3.5 py-3 text-xs font-medium uppercase tracking-wider text-gray-600">
                      ACTION
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9E9E9]">
                  {MOCK_ATTENDANCE.map((row) => (
                    <tr key={row.id} className="transition-colors hover:bg-neutral-50/50">
                      <td className="px-3.5 py-3 font-medium text-zinc-950/60">
                        {row.participant}
                      </td>
                      <td className="px-3.5 py-3 font-medium text-zinc-950/60">
                        {row.account}
                      </td>
                      <td className="px-3.5 py-3">
                        <Badge variant={row.session1 === "Present" ? "success" : "orange"} showDot={false}>
                          {row.session1}
                        </Badge>
                      </td>
                      <td className="px-3.5 py-3">
                        <Badge variant={row.session2 === "Present" ? "success" : "orange"} showDot={false}>
                          {row.session2}
                        </Badge>
                      </td>
                      <td className="px-3.5 py-3">
                        <Badge variant={row.session3 === "Present" ? "success" : "orange"} showDot={false}>
                          {row.session3}
                        </Badge>
                      </td>
                      <td className="px-3.5 py-3">
                        <Badge
                          variant={row.evaluation === "Taken" ? "info" : "neutral"}
                          showDot
                        >
                          {row.evaluation}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3">
                        {row.evaluation === "Not Taken" ? (
                          <Button
                            variant="primary"
                            size="sm"
                            rightIcon="send"
                            onClick={() => handleSendReminder(row.participant)}
                          >
                            Send Reminder
                          </Button>
                        ) : (
                          <span className="font-medium text-zinc-950/60">-</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              /* Pre / Post Test Table */
              <table className="w-full min-w-[750px] text-left text-sm font-sans">
                <thead className="border-b border-[#E9E9E9] bg-neutral-100 text-sm font-medium text-gray-600">
                  <tr>
                    <th className="px-3.5 py-3 text-xs font-medium uppercase tracking-wider text-gray-600">
                      PARTICIPANT
                    </th>
                    <th className="px-3.5 py-3 text-xs font-medium uppercase tracking-wider text-gray-600">
                      ACCOUNT
                    </th>
                    <th className="px-3.5 py-3 text-xs font-medium uppercase tracking-wider text-gray-600">
                      PRE-TEST
                    </th>
                    <th className="px-3.5 py-3 text-xs font-medium uppercase tracking-wider text-gray-600">
                      POST-TEST
                    </th>
                    <th className="px-3.5 py-3 text-xs font-medium uppercase tracking-wider text-gray-600">
                      KNOWLEDGE GAIN
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9E9E9]">
                  {MOCK_TESTS.map((row) => (
                    <tr key={row.id} className="transition-colors hover:bg-neutral-50/50">
                      <td className="px-3.5 py-3 font-medium text-zinc-950/60">
                        {row.participant}
                      </td>
                      <td className="px-3.5 py-3 font-medium text-zinc-950/60">
                        {row.account}
                      </td>
                      <td className="px-3.5 py-3 font-medium text-zinc-950/60">
                        {row.preTest}
                      </td>
                      <td className="px-3.5 py-3 font-medium text-zinc-950/60">
                        {row.postTest}
                      </td>
                      <td className="px-3.5 py-3">
                        <Badge
                          variant={row.gainType === "high" ? "info" : "orange"}
                          showDot={false}
                        >
                          {row.knowledgeGain}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* Attach Documentation Modal */}
        <AttachDocumentationModal
          open={attachDocOpen}
          onClose={() => setAttachDocOpen(false)}
        />

        {/* Assess Student Modal */}
        <AssessStudentModal
          open={assessStudentOpen}
          onClose={() => setAssessStudentOpen(false)}
        />
      </div>
    </AppShell>
  );
}

