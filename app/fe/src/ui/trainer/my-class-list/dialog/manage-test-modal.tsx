"use client";

import { useState } from "react";
import { Button } from "@mis/ui/button";
import { IconButton } from "@mis/ui/icon-button";
import { LordIcon } from "@mis/ui/lord-icon";
import { Modal } from "@mis/ui/modal";
import { useToast } from "@mis/ui/toast";

export type ManageTestModalProps = {
  open: boolean;
  onClose: () => void;
};

type QuestionItem = {
  id: string;
  question: string;
  pictureName?: string;
  answers: string[];
};

export function ManageTestModal({ open, onClose }: ManageTestModalProps) {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<"pre" | "post">("pre");

  // Pre-test questions
  const [preQuestions, setPreQuestions] = useState<QuestionItem[]>([
    {
      id: "pre-1",
      question: "What is the primary function of Power BI?",
      answers: [
        "Data visualization and business intelligence reporting",
        "Operating system administration and terminal commands",
        "Video editing and vector graphics animation",
      ],
    },
  ]);

  // Post-test questions
  const [postQuestions, setPostQuestions] = useState<QuestionItem[]>([
    {
      id: "post-1",
      question: "Which DAX function calculates total sales over a specified filter?",
      answers: [
        "CALCULATE(SUM(Sales[Amount]), ...)",
        "COUNTROWS(Table)",
        "LOOKUPVALUE(Column)",
      ],
    },
  ]);

  const currentQuestions = activeTab === "pre" ? preQuestions : postQuestions;
  const setCurrentQuestions = (updater: (prev: QuestionItem[]) => QuestionItem[]) => {
    if (activeTab === "pre") {
      setPreQuestions(updater);
    } else {
      setPostQuestions(updater);
    }
  };

  const handleQuestionTextChange = (questionId: string, text: string) => {
    setCurrentQuestions((prev) =>
      prev.map((q) => (q.id === questionId ? { ...q, question: text } : q))
    );
  };

  const handleAttachPicture = (questionId: string) => {
    setCurrentQuestions((prev) =>
      prev.map((q) => {
        if (q.id !== questionId) return q;
        const nextPic = q.pictureName ? undefined : "diagram_sample.png";
        return { ...q, pictureName: nextPic };
      })
    );
    showToast("Picture attachment updated.");
  };

  const handleDeleteQuestion = (questionId: string) => {
    if (currentQuestions.length <= 1) {
      showToast("Each test must have at least one question.");
      return;
    }
    setCurrentQuestions((prev) => prev.filter((q) => q.id !== questionId));
    showToast("Question deleted.");
  };

  const handleAnswerChange = (questionId: string, answerIndex: number, text: string) => {
    setCurrentQuestions((prev) =>
      prev.map((q) => {
        if (q.id !== questionId) return q;
        const updatedAnswers = [...q.answers];
        updatedAnswers[answerIndex] = text;
        return { ...q, answers: updatedAnswers };
      })
    );
  };

  const handleDeleteAnswer = (questionId: string, answerIndex: number) => {
    setCurrentQuestions((prev) =>
      prev.map((q) => {
        if (q.id !== questionId) return q;
        if (q.answers.length <= 1) {
          showToast("A question must have at least one answer option.");
          return q;
        }
        return {
          ...q,
          answers: q.answers.filter((_, idx) => idx !== answerIndex),
        };
      })
    );
  };

  const handleAddAnswer = (questionId: string) => {
    setCurrentQuestions((prev) =>
      prev.map((q) => (q.id === questionId ? { ...q, answers: [...q.answers, ""] } : q))
    );
  };

  const handleAddQuestion = () => {
    const newId = `${activeTab}-${Date.now()}`;
    setCurrentQuestions((prev) => [
      ...prev,
      {
        id: newId,
        question: "",
        answers: ["", "", ""],
      },
    ]);
    showToast("New question added.");
  };

  const handleSave = () => {
    showToast("Pre / Post Test questions saved successfully.");
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      className="max-h-[90vh] w-full max-w-[902px] flex flex-col gap-6 overflow-y-auto p-5"
    >
      {/* Header */}
      <div className="flex w-full items-start justify-between">
        <div className="flex max-w-[635px] flex-col gap-2">
          <h2 className="text-2xl font-medium text-gray-600 font-sans">
            Manage Pre / Post Test
          </h2>
          <p className="text-sm font-normal text-zinc-950/60 font-sans leading-relaxed">
            Manage pre- and post-tests for students to measure their understanding before and after class.
          </p>
        </div>
        <IconButton label="Close" icon="close" size="sm" onClick={onClose} />
      </div>

      {/* Test Type Tabs */}
      <div className="inline-flex self-start items-center gap-1.5 rounded-full border border-rose-600 bg-neutral-50 p-1">
        <button
          type="button"
          onClick={() => setActiveTab("pre")}
          className={[
            "w-28 h-8 rounded-full text-xs font-medium font-sans flex items-center justify-center transition-all",
            activeTab === "pre"
              ? "bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-sm"
              : "text-rose-600 hover:bg-rose-50",
          ].join(" ")}
        >
          Pre-Test
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("post")}
          className={[
            "w-28 h-8 rounded-full text-xs font-medium font-sans flex items-center justify-center transition-all",
            activeTab === "post"
              ? "bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-sm"
              : "text-rose-600 hover:bg-rose-50",
          ].join(" ")}
        >
          Post-Test
        </button>
      </div>

      {/* Questions List */}
      <div className="flex w-full flex-col gap-6">
        {currentQuestions.map((q, qIndex) => (
          <div
            key={q.id}
            className="relative flex w-full flex-col gap-4 border-b border-zinc-950/20 pb-6 pl-4 before:absolute before:left-0 before:top-0 before:h-72 before:w-[3px] before:rounded-full before:bg-rose-600"
          >
            {/* Question title & actions */}
            <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-end sm:gap-6">
              <div className="flex flex-1 flex-col gap-[3px]">
                <label className="text-sm font-normal text-gray-600 font-sans">
                  Question #{qIndex + 1}
                </label>
                <div className="h-9 px-3 py-2 bg-neutral-50 rounded-full border border-rose-600 flex items-center">
                  <input
                    type="text"
                    value={q.question}
                    onChange={(e) => handleQuestionTextChange(q.id, e.target.value)}
                    placeholder="Your question here"
                    className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-900/40 focus:outline-none font-sans"
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => handleAttachPicture(q.id)}
                  className={[
                    "h-8 px-3 py-2 rounded-full border border-rose-50 flex items-center gap-2 text-xs font-medium font-sans transition-colors",
                    q.pictureName
                      ? "bg-rose-50 text-rose-600"
                      : "bg-neutral-50 text-gray-600 hover:bg-neutral-100",
                  ].join(" ")}
                >
                  <LordIcon
                    src="image"
                    size={16}
                    colors={
                      q.pictureName
                        ? "primary:#de1641,secondary:#de1641"
                        : "primary:#4b5563,secondary:#4b5563"
                    }
                  />
                  <span>{q.pictureName ? "Picture Attached" : "Attach Picture"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDeleteQuestion(q.id)}
                  className="h-8 px-3 py-2 bg-red-500/10 rounded-full flex items-center gap-2 text-xs font-medium text-red-500 hover:bg-red-500/20 transition-colors font-sans"
                >
                  <LordIcon src="trash" size={16} colors="primary:#ef4444,secondary:#ef4444" />
                  <span>Delete Question</span>
                </button>
              </div>
            </div>

            {/* Attached Picture Indicator if any */}
            {q.pictureName && (
              <div className="flex items-center gap-2 text-xs text-rose-600 font-sans pl-1">
                <LordIcon src="image" size={14} colors="primary:#de1641,secondary:#de1641" />
                <span>Attached: {q.pictureName}</span>
              </div>
            )}

            {/* Answer Options */}
            <div className="flex flex-col gap-3">
              {q.answers.map((answer, aIndex) => (
                <div
                  key={`${q.id}-ans-${aIndex}`}
                  className="flex w-full max-w-[530px] items-center gap-3"
                >
                  {/* 6-dot grip handle */}
                  <div
                    className="grid grid-cols-2 gap-0.5 py-1 text-zinc-950/60 shrink-0 cursor-grab"
                    title="Drag handle"
                  >
                    <span className="size-0.5 rounded-full bg-zinc-950/60" />
                    <span className="size-0.5 rounded-full bg-zinc-950/60" />
                    <span className="size-0.5 rounded-full bg-zinc-950/60" />
                    <span className="size-0.5 rounded-full bg-zinc-950/60" />
                    <span className="size-0.5 rounded-full bg-zinc-950/60" />
                    <span className="size-0.5 rounded-full bg-zinc-950/60" />
                  </div>

                  {/* Answer Input */}
                  <div className="flex-1 h-9 px-3 py-2 bg-neutral-50 rounded-full border border-rose-600 flex items-center">
                    <input
                      type="text"
                      value={answer}
                      onChange={(e) => handleAnswerChange(q.id, aIndex, e.target.value)}
                      placeholder="Type answer here"
                      className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-900/40 focus:outline-none font-sans"
                    />
                  </div>

                  {/* Delete Answer Button */}
                  <button
                    type="button"
                    onClick={() => handleDeleteAnswer(q.id, aIndex)}
                    className="size-8 rounded-full bg-red-500/10 flex items-center justify-center text-red-500 hover:bg-red-500/20 transition-colors shrink-0"
                    title="Delete answer"
                  >
                    <LordIcon src="trash" size={14} colors="primary:#ef4444,secondary:#ef4444" />
                  </button>
                </div>
              ))}

              {/* Add Another Answer Button */}
              <div className="inline-flex items-center gap-3">
                <div className="grid grid-cols-2 gap-0.5 py-1 text-zinc-950/60 shrink-0 opacity-40">
                  <span className="size-0.5 rounded-full bg-zinc-950/60" />
                  <span className="size-0.5 rounded-full bg-zinc-950/60" />
                  <span className="size-0.5 rounded-full bg-zinc-950/60" />
                  <span className="size-0.5 rounded-full bg-zinc-950/60" />
                  <span className="size-0.5 rounded-full bg-zinc-950/60" />
                  <span className="size-0.5 rounded-full bg-zinc-950/60" />
                </div>
                <button
                  type="button"
                  onClick={() => handleAddAnswer(q.id)}
                  className="h-8 px-3 py-2 bg-neutral-50 rounded-full border border-rose-50 flex items-center gap-2 text-xs font-medium text-gray-600 hover:bg-neutral-100 transition-colors font-sans"
                >
                  <LordIcon src="plus" size={14} colors="primary:#4b5563,secondary:#4b5563" />
                  <span>Add Another Answer</span>
                </button>
              </div>
            </div>
          </div>
        ))}

        {/* Add Question Button */}
        <div>
          <button
            type="button"
            onClick={handleAddQuestion}
            className="h-9 px-4 py-2 bg-neutral-50 rounded-full border border-rose-100 flex items-center gap-2 text-xs font-medium text-gray-600 hover:bg-neutral-100 transition-colors font-sans"
          >
            <LordIcon src="plus" size={16} colors="primary:#de1641,secondary:#de1641" />
            <span>Add Question</span>
          </button>
        </div>
      </div>

      {/* Footer */}
      <div className="flex w-full items-center justify-end gap-3 pt-2">
        <Button
          variant="ghost"
          onClick={onClose}
          className="!text-rose-600 hover:!bg-rose-50 text-base font-medium rounded-full px-4 py-2.5 font-sans"
        >
          Cancel
        </Button>
        <Button
          variant="primary"
          leftIcon="save"
          onClick={handleSave}
          className="text-base font-medium rounded-full px-4 py-2.5 font-sans"
        >
          Save Question
        </Button>
      </div>
    </Modal>
  );
}

