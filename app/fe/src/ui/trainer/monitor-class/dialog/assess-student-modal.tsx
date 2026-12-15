"use client";

import { useState, useEffect, useRef } from "react";
import { Button } from "@mis/ui/button";
import { IconButton } from "@mis/ui/icon-button";
import { InfoBox } from "@mis/ui/info-box";
import { LordIcon } from "@mis/ui/lord-icon";
import { Modal } from "@mis/ui/modal";
import { useToast } from "@mis/ui/toast";
import { useApi } from "@/hooks/use-api";

type Participant = {
  id: string;
  name: string;
  department: string;
  initials: string;
  gradient: string;
  isAssessed: boolean;
  scores: Record<string, number>;
  note: string;
};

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
  trainingId?: string;
  students?: Array<{
    id: string;
    name: string;
    companyRole?: string;
    account?: string;
  }>;
};

export function AssessStudentModal({ open, onClose, students, trainingId }: AssessStudentModalProps) {
  const { showToast } = useToast();
  const api = useApi();
  const studentsRef = useRef(students ?? []);
  useEffect(() => {
    studentsRef.current = students ?? [];
  }, [students]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [view, setView] = useState<"list" | "assess">("list");
  const [currentScores, setCurrentScores] = useState<Record<string, number>>({});
  const [currentNote, setCurrentNote] = useState("");
  const [trainerReportNote, setTrainerReportNote] = useState("");
  const [trainerReportSuggestions, setTrainerReportSuggestions] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !trainingId) return;
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const result = await api<{
          assessments: Array<{ participantId: string; scores: Record<string, number>; note: string | null }>;
          trainerReportNote: string | null;
          trainerReportSuggestions: string | null;
        }>(`/api/v1/internal/trainer-assessments/trainings/${trainingId}`);
        if (cancelled) return;
        const saved = new Map(result.assessments.map(item => [item.participantId, item]));
        const gradients = ["from-cyan-300 to-sky-500", "from-indigo-400 to-indigo-700", "from-green-400 to-green-600", "from-purple-400 to-fuchsia-600", "from-amber-400 to-orange-500"];
        setParticipants(studentsRef.current.map((student, index) => {
          const scores = saved.get(student.id)?.scores ?? {};
          return {
            id: student.id,
            name: student.name,
            department: student.companyRole || student.account || "Participant",
            initials: student.name.split(" ").filter(Boolean).map(part => part[0]).slice(0, 2).join("").toUpperCase() || "ST",
            gradient: gradients[index % gradients.length],
            isAssessed: Object.keys(scores).length === ASSESSMENT_CRITERIA.length,
            scores,
            note: saved.get(student.id)?.note ?? "",
          };
        }));
        setTrainerReportNote(result.trainerReportNote ?? "");
        setTrainerReportSuggestions(result.trainerReportSuggestions ?? "");
      } catch (loadError) {
        if (cancelled) return;
        console.error("Could not load trainer assessments", loadError);
        setError("Could not load saved assessments. Try again.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [api, open, trainingId]);

  const selectedStudent = participants.find((p) => p.id === selectedStudentId);

  const handleOpenAssess = (student: Participant) => {
    setSelectedStudentId(student.id);
    // Initialize with existing scores or default 3
    const initialScores: Record<string, number> = {};
    for (const c of ASSESSMENT_CRITERIA) {
      initialScores[c.id] = student.scores[c.id] ?? 3;
    }
    setCurrentScores(initialScores);
    setCurrentNote(student.note);
    setView("assess");
  };

  const handleScoreChange = (criterionId: string, score: number) => {
    setCurrentScores((prev) => ({
      ...prev,
      [criterionId]: score,
    }));
  };

  const handleSaveAssessment = async () => {
    if (!selectedStudent || !trainingId) return;
    setSaving(true);
    setError("");
    try {
      await api(`/api/v1/internal/trainer-assessments/trainings/${trainingId}`, {
        method: "PUT",
        body: JSON.stringify({ assessments: [{ participantId: selectedStudent.id, scores: currentScores, note: currentNote }] }),
      });
      setParticipants(prev => prev.map(p => p.id === selectedStudent.id ? { ...p, isAssessed: true, scores: { ...currentScores }, note: currentNote } : p));
      showToast(`Assessment saved for ${selectedStudent.name}!`);
      setView("list");
    } catch (saveError) {
      console.error("Could not save trainer assessment", saveError);
      setError("Could not save this assessment. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveReportNote = async () => {
    if (!trainingId) return;
    setSaving(true);
    setError("");
    try {
      await api(`/api/v1/internal/trainer-assessments/trainings/${trainingId}`, {
        method: "PUT",
        body: JSON.stringify({ trainerReportNote, trainerReportSuggestions }),
      });
      showToast("Training comments & suggestions saved.");
      handleCloseAll();
    } catch (saveError) {
      console.error("Could not save trainer comments & suggestions", saveError);
      setError("Could not save the Training Comments & Suggestions. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleCloseAll = () => {
    setView("list");
    setSelectedStudentId(null);
    onClose();
  };

  return (
    <Modal open={open} onClose={handleCloseAll} className="max-h-[90vh] w-full max-w-[420px] overflow-y-auto p-5">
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

            {loading ? <div className="py-5 text-center text-sm text-zinc-500">Loading saved assessments...</div> : null}
            {!loading && participants.length === 0 ? <div className="py-5 text-center text-sm text-zinc-500">No participants are registered in this Training.</div> : null}

            <div className="flex max-h-[32vh] flex-col gap-3 overflow-y-auto pr-1 [scrollbar-width:thin] [scrollbar-color:#e5e7eb_transparent]">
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
                        disabled={loading || saving}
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

          <label className="flex flex-col gap-1.5 text-sm font-medium text-gray-600">
              Training Comments
              <textarea
                value={trainerReportNote}
                onChange={event => setTrainerReportNote(event.target.value)}
                maxLength={10000}
                rows={4}
                placeholder="Add training comments about this Training"
                className="w-full resize-y rounded-2xl border border-rose-100 bg-neutral-50 px-3 py-2 text-sm font-normal outline-none focus:border-rose-400"
              />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-gray-600">
              Training Suggestions
              <textarea
                value={trainerReportSuggestions}
                onChange={event => setTrainerReportSuggestions(event.target.value)}
                maxLength={10000}
                rows={4}
                placeholder="Add training suggestions for future trainings"
                className="w-full resize-y rounded-2xl border border-rose-100 bg-neutral-50 px-3 py-2 text-sm font-normal outline-none focus:border-rose-400"
              />
          </label>
          {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}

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
              disabled={saving}
            >
              Close
            </Button>
            <Button
              variant="primary"
              rightIcon="floppy-disk"
              onClick={() => void handleSaveReportNote()}
              disabled={saving || loading}
              className="font-sans"
            >
              {saving ? "Saving..." : "Save Training Comments & Suggestions"}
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

          <label className="flex flex-col gap-1.5 text-sm font-medium text-gray-600">
            Instructor&apos;s Notes &amp; Recommendations for Participant
            <textarea
              value={currentNote}
              onChange={event => setCurrentNote(event.target.value)}
              maxLength={5000}
              rows={3}
              placeholder="Add a note for this participant"
              className="w-full resize-y rounded-2xl border border-rose-100 bg-neutral-50 px-3 py-2 text-sm font-normal outline-none focus:border-rose-400"
            />
          </label>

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
              disabled={saving}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              rightIcon="floppy-disk"
              onClick={() => void handleSaveAssessment()}
              disabled={saving || loading}
              className="font-sans"
            >
              {saving ? "Saving..." : "Save Assessment"}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

