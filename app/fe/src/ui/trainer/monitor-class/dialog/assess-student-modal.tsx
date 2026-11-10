"use client";

import { useState, useEffect } from "react";
import { Button } from "@mis/ui/button";
import { IconButton } from "@mis/ui/icon-button";
import { InfoBox } from "@mis/ui/info-box";
import { LordIcon } from "@mis/ui/lord-icon";
import { Modal } from "@mis/ui/modal";
import { useToast } from "@mis/ui/toast";

type Participant = {
  id: string;
  name: string;
  department: string;
  initials: string;
  gradient: string;
  isAssessed: boolean;
  scores: Record<string, number>;
};

const DEFAULT_PARTICIPANTS: Participant[] = [
  {
    id: "p1",
    name: "Damian Surya",
    department: "Finance",
    initials: "DS",
    gradient: "from-red-400 to-orange-600",
    isAssessed: true,
    scores: {
      participation: 4,
      comprehension: 5,
      diligence: 4,
      attendance: 5,
      computer_proficiency: 4,
      independence: 3,
      detail_oriented: 4,
      work_efficiency: 4,
    },
  },
  {
    id: "p2",
    name: "Rizky Ananda",
    department: "Operations",
    initials: "RA",
    gradient: "from-purple-400 to-fuchsia-600",
    isAssessed: false,
    scores: {},
  },
  {
    id: "p3",
    name: "Ahmad Syahputra",
    department: "IT Support",
    initials: "AS",
    gradient: "from-green-400 to-green-600",
    isAssessed: false,
    scores: {},
  },
  {
    id: "p4",
    name: "Bella Safitri",
    department: "Marketing",
    initials: "BS",
    gradient: "from-indigo-400 to-indigo-700",
    isAssessed: false,
    scores: {},
  },
  {
    id: "p5",
    name: "Fajar Nugraha",
    department: "Accounting",
    initials: "FN",
    gradient: "from-cyan-300 to-sky-500",
    isAssessed: false,
    scores: {},
  },
];

const ASSESSMENT_CRITERIA = [
  { id: "participation", label: "Active Participation" },
  { id: "comprehension", label: "Comprehension & Understanding" },
  { id: "diligence", label: "Diligence & Engagement" },
  { id: "attendance", label: "Attendance & Punctuality" },
  { id: "computer_proficiency", label: "Basic Computer Proficiency" },
  { id: "independence", label: "Independence & Problem Solving" },
  { id: "detail_oriented", label: "Attention to Detail & Accuracy" },
  { id: "work_efficiency", label: "Work Efficiency & Speed" },
];

type AssessStudentModalProps = {
  open: boolean;
  onClose: () => void;
  students?: Array<{
    id: string;
    name: string;
    companyRole?: string;
    account?: string;
  }>;
};

export function AssessStudentModal({ open, onClose, students }: AssessStudentModalProps) {
  const { showToast } = useToast();

  const [participants, setParticipants] = useState<Participant[]>(DEFAULT_PARTICIPANTS);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [view, setView] = useState<"list" | "assess">("list");
  const [currentScores, setCurrentScores] = useState<Record<string, number>>({});

  useEffect(() => {
    if (students && students.length > 0) {
      const gradients = [
        "from-red-400 to-orange-600",
        "from-purple-400 to-fuchsia-600",
        "from-blue-400 to-indigo-600",
        "from-emerald-400 to-teal-600",
        "from-amber-400 to-rose-600",
        "from-cyan-400 to-sky-600",
      ];
      setParticipants((prev) => {
        const prevDataMap = new Map(prev.map((p) => [p.id, p]));
        return students.map((s, index) => {
          const prevItem = prevDataMap.get(s.id);
          const initials =
            s.name
              .split(" ")
              .filter(Boolean)
              .map((part) => part[0])
              .slice(0, 2)
              .join("")
              .toUpperCase() || "ST";

          return {
            id: s.id,
            name: s.name,
            department: s.companyRole || s.account || "Participant",
            initials,
            gradient: gradients[index % gradients.length],
            isAssessed: prevItem?.isAssessed ?? false,
            scores: prevItem?.scores ?? {},
          };
        });
      });
    }
  }, [students, open]);

  const selectedStudent = participants.find((p) => p.id === selectedStudentId);

  const handleOpenAssess = (student: Participant) => {
    setSelectedStudentId(student.id);
    // Initialize with existing scores or default 3
    const initialScores: Record<string, number> = {};
    for (const c of ASSESSMENT_CRITERIA) {
      initialScores[c.id] = student.scores[c.id] ?? 3;
    }
    setCurrentScores(initialScores);
    setView("assess");
  };

  const handleScoreChange = (criterionId: string, score: number) => {
    setCurrentScores((prev) => ({
      ...prev,
      [criterionId]: score,
    }));
  };

  const handleSaveAssessment = () => {
    if (!selectedStudent) return;

    setParticipants((prev) =>
      prev.map((p) =>
        p.id === selectedStudent.id
          ? {
              ...p,
              isAssessed: true,
              scores: { ...currentScores },
            }
          : p,
      ),
    );

    showToast(`Assessment saved for ${selectedStudent.name}!`);
    // User instruction: when clicked on save assessment it goes back to assess student modal
    setView("list");
  };

  const handleCloseAll = () => {
    setView("list");
    setSelectedStudentId(null);
    onClose();
  };

  return (
    <Modal open={open} onClose={handleCloseAll} className="max-w-[420px] w-full p-5">
      {view === "list" ? (
        /* View 1: All Participants List */
        <div className="flex flex-col gap-6">
          {/* Header */}
          <div className="flex items-start justify-between">
            <h2 className="text-2xl font-medium text-gray-600 font-sans">Assess Student</h2>
            <IconButton label="Close" icon="close" size="sm" onClick={handleCloseAll} />
          </div>

          {/* Participant List */}
          <div className="flex flex-col gap-3">
            <span className="text-base font-medium text-rose-600 font-sans">All Participant</span>

            <div className="flex flex-col gap-3 max-h-80 overflow-y-auto pr-1 [scrollbar-width:thin] [scrollbar-color:#e5e7eb_transparent]">
              {participants.map((participant, index) => (
                <div key={participant.id} className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-3">
                    {/* Avatar Initials Badge */}
                    <div
                      className={`size-10 px-3 py-2.5 bg-radial-[at_50%_0%] ${participant.gradient} rounded-[100px] flex justify-center items-center shrink-0 shadow-xs`}
                    >
                      <span className="text-white text-base font-medium font-sans">
                        {participant.initials}
                      </span>
                    </div>

                    {/* Name & Department */}
                    <div className="flex-1 flex flex-col justify-start items-start gap-0.5 min-w-0">
                      <span className="truncate text-sm font-medium text-gray-600 font-sans">
                        {participant.name}
                      </span>
                      <span className="truncate text-xs text-zinc-950/60 font-sans">
                        {participant.department}
                      </span>
                    </div>

                    {/* Action Button & Status */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      {participant.isAssessed && (
                        <LordIcon
                          src="check-circle"
                          size={16}
                          colors="primary:#22c55e,secondary:#22c55e"
                          className="shrink-0"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => handleOpenAssess(participant)}
                        onMouseEnter={(e) => {
                          const icon = e.currentTarget.querySelector("lord-icon") as { play?: () => void } | null;
                          if (icon && typeof icon.play === "function") {
                            icon.play();
                          }
                        }}
                        className="group h-8 px-3 py-1.5 bg-neutral-50 rounded-[100px] outline outline-1 outline-offset-[-1px] outline-rose-50 flex items-center gap-1.5 hover:bg-rose-50 hover:text-rose-600 hover:outline-rose-200 transition-colors cursor-pointer"
                      >
                        <LordIcon
                          src={participant.isAssessed ? "pen" : "star"}
                          size={14}
                          trigger="hover"
                          target="button"
                          colors={participant.isAssessed ? "primary:#22c55e,secondary:#22c55e" : "primary:#de1641,secondary:#de1641"}
                        />
                        <span className="text-gray-600 group-hover:text-rose-600 text-xs font-medium font-sans transition-colors">
                          {participant.isAssessed ? "Edit Assessment" : "Make Assessment"}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Separator line between rows except last */}
                  {index < participants.length - 1 && (
                    <div className="h-0 outline outline-1 outline-offset-[-0.50px] outline-rose-50" />
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Stripped 10px dashed separator line */}
          <div className="flex w-full items-center py-1">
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

          {/* Footer Action Buttons */}
          <div className="flex items-center justify-end gap-3">
            <Button
              variant="ghost"
              className="!text-rose-600 hover:!bg-rose-50 font-sans"
              onClick={handleCloseAll}
            >
              Close
            </Button>
            <Button
              variant="primary"
              rightIcon="floppy-disk"
              onClick={() => {
                showToast("All student assessments saved!");
                handleCloseAll();
              }}
              className="font-sans"
            >
              Save
            </Button>
          </div>
        </div>
      ) : (
        /* View 2: Make Assessment Form for Selected Participant */
        <div className="flex flex-col gap-6">
          {/* Header */}
          <div className="flex items-start justify-between">
            <div className="flex flex-col gap-1">
              <h2 className="text-2xl font-medium text-gray-600 font-sans">Make Assessment:</h2>
              <div className="text-base font-medium font-sans">
                <span className="text-rose-600">{selectedStudent?.name}, </span>
                <span className="text-zinc-950/60">{selectedStudent?.department}</span>
              </div>
            </div>
            <IconButton label="Close" icon="close" size="sm" onClick={() => setView("list")} />
          </div>

          {/* Stripped 10px Info Notice Box */}
          <InfoBox title="Description">
            1 = Very Poor; 2 = Poor; 3 = Fair; 4 = Good; 5 = Very Good
          </InfoBox>

          {/* Scrollable Questions list in English */}
          <div className="w-full max-h-72 overflow-y-auto pr-1 flex flex-col gap-5 [scrollbar-width:thin] [scrollbar-color:#e5e7eb_transparent] border-b border-stone-200 pb-4">
            {ASSESSMENT_CRITERIA.map((criterion, index) => {
              const currentScore = currentScores[criterion.id] ?? 3;
              return (
                <div key={criterion.id} className="flex flex-col gap-1.5">
                  <span className="text-sm font-normal text-gray-600 font-sans">
                    {index + 1}. {criterion.label}
                  </span>

                  {/* 1 to 5 Score Buttons */}
                  <div className="inline-flex items-center gap-1.5 w-full">
                    {[1, 2, 3, 4, 5].map((score) => {
                      const isSelected = currentScore === score;
                      return (
                        <button
                          key={score}
                          type="button"
                          onClick={() => handleScoreChange(criterion.id, score)}
                          className={`flex-1 h-8 px-3 py-2 rounded-[100px] flex justify-center items-center gap-2 text-xs font-medium font-sans transition-all cursor-pointer ${
                            isSelected
                              ? "bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-xs"
                              : "bg-rose-600/10 text-rose-600 hover:bg-rose-600/20"
                          }`}
                        >
                          {score}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Stripped 10px dashed separator line */}
          <div className="flex w-full items-center py-1">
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

          {/* Footer Action Buttons */}
          <div className="flex items-center justify-end gap-3">
            <Button
              variant="ghost"
              className="!text-rose-600 hover:!bg-rose-50 font-sans"
              onClick={() => setView("list")}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              rightIcon="floppy-disk"
              onClick={handleSaveAssessment}
              className="font-sans"
            >
              Save Assessment
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

