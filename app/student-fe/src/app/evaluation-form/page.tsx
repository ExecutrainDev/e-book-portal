"use client";

import { useState } from "react";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { Checkbox } from "@mis/ui/checkbox";
import { DescriptionBox } from "@mis/ui/description-box";
import { EmptyState } from "@mis/ui/empty-state";
import { IconButton } from "@mis/ui/icon-button";
import { LordIcon } from "@mis/ui/lord-icon";
import { Modal } from "@mis/ui/modal";
import { StudentPortalShell } from "@/components/student-portal-shell";

type RatingQuestion = {
  id: string;
  number: number;
  label: string;
  sublabel?: string;
  required?: boolean;
};

type HistoryCourse = {
  id: string;
  courseName: string;
  trainerName: string;
  gradient: string;
  classId?: string;
  ratings?: Record<string, number>;
  recommend?: "Yes" | "No";
  bestThing?: string;
  changeThing?: string;
  additionalCourses?: string;
  additionalComments?: string;
};

const RATING_QUESTIONS: RatingQuestion[] = [
  {
    id: "overall",
    number: 2,
    label: "Overall rating of this training",
    required: true,
  },
  {
    id: "instructor_understanding",
    number: 3,
    label: "Instructor’s understanding of subject",
    required: true,
  },
  {
    id: "instructor_presentation",
    number: 4,
    label: "Instructor’s presentation",
    required: true,
  },
  {
    id: "class_manual",
    number: 5,
    label: "Class Manual",
    required: true,
  },
  {
    id: "impression_company",
    number: 6,
    label: "Overall impression of ExecuTrain as a Company",
    required: true,
  },
  {
    id: "customer_services",
    number: 7,
    label: "Customer Services and Technical Support",
    required: true,
  },
  {
    id: "online_methodology",
    number: 8,
    label: "Comfortability using distance learning methodology",
    sublabel: "(For online class)",
    required: false,
  },
];

const MOCK_HISTORY_COURSES: HistoryCourse[] = [
  {
    id: "1",
    courseName: "Power BI Fundamental",
    trainerName: "Bagus Prasetyo",
    gradient: "from-red-400 to-orange-600",
    classId: "ET-2026-PBI-01",
    ratings: {
      overall: 5,
      instructor_understanding: 5,
      instructor_presentation: 4,
      class_manual: 4,
      impression_company: 5,
      customer_services: 5,
      online_methodology: 4,
    },
    recommend: "Yes",
    bestThing: "Hands-on labs and practical real-world exercises.",
    changeThing: "More advanced DAX formulas session.",
    additionalCourses: "Power Platform & Power Automate.",
    additionalComments: "Great trainer, very clear explanations!",
  },
  {
    id: "2",
    courseName: "Power BI Fundamental",
    trainerName: "Bagus Prasetyo",
    gradient: "from-cyan-300 to-sky-500",
    classId: "ET-2026-EXC-02",
    ratings: {
      overall: 5,
      instructor_understanding: 5,
      instructor_presentation: 5,
      class_manual: 5,
      impression_company: 4,
      customer_services: 4,
      online_methodology: 5,
    },
    recommend: "Yes",
    bestThing: "In-depth practice with pivot tables and complex formulas.",
    changeThing: "Add more case studies.",
    additionalCourses: "SQL for Data Analysts.",
    additionalComments: "Excellent material and pace.",
  },
  {
    id: "3",
    courseName: "Power BI Fundamental",
    trainerName: "Bagus Prasetyo",
    gradient: "from-indigo-400 to-indigo-700",
    classId: "ET-2026-PYT-03",
    ratings: {
      overall: 4,
      instructor_understanding: 5,
      instructor_presentation: 4,
      class_manual: 4,
      impression_company: 4,
      customer_services: 4,
      online_methodology: 4,
    },
    recommend: "Yes",
    bestThing: "Very comprehensive pandas and matplotlib modules.",
    changeThing: "Longer QA time at the end.",
    additionalCourses: "Machine Learning Foundations.",
    additionalComments: "Helpful assistant and clean slides.",
  },
  {
    id: "4",
    courseName: "Power BI Fundamental",
    trainerName: "Bagus Prasetyo",
    gradient: "from-green-400 to-green-600",
    classId: "ET-2026-PMP-04",
    ratings: {
      overall: 5,
      instructor_understanding: 5,
      instructor_presentation: 5,
      class_manual: 4,
      impression_company: 5,
      customer_services: 5,
      online_methodology: 5,
    },
    recommend: "Yes",
    bestThing: "Practical frameworks applicable to daily project work.",
    changeThing: "None, it was well balanced.",
    additionalCourses: "Agile Leadership.",
    additionalComments: "Highly recommended for corporate teams.",
  },
  {
    id: "5",
    courseName: "Power BI Fundamental",
    trainerName: "Bagus Prasetyo",
    gradient: "from-purple-400 to-fuchsia-600",
    classId: "ET-2026-AGL-05",
    ratings: {
      overall: 5,
      instructor_understanding: 5,
      instructor_presentation: 4,
      class_manual: 5,
      impression_company: 5,
      customer_services: 5,
      online_methodology: 4,
    },
    recommend: "Yes",
    bestThing: "Interactive sprint simulation and backlog grooming.",
    changeThing: "More time for sprint retrospective discussion.",
    additionalCourses: "Scrum Master Certification.",
    additionalComments: "Engaging and very practical session.",
  },
];

export default function EvaluationFormPage() {
  // Recently finished course awaiting evaluation
  const [course] = useState({
    courseName: "Power BI Fundamental",
    trainerName: "Bagus Prasetyo",
    classType: "Public",
  });

  // Form State
  const [classId, setClassId] = useState("");
  const [ratings, setRatings] = useState<Record<string, number>>({
    overall: 1,
    instructor_understanding: 0,
    instructor_presentation: 0,
    class_manual: 0,
    impression_company: 0,
    customer_services: 0,
    online_methodology: 0,
  });
  const [recommend, setRecommend] = useState<"Yes" | "No">("Yes");
  const [bestThing, setBestThing] = useState("");
  const [changeThing, setChangeThing] = useState("");
  const [additionalCourses, setAdditionalCourses] = useState("");
  const [additionalComments, setAdditionalComments] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  // Modals State
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [selectedHistory, setSelectedHistory] = useState<HistoryCourse | null>(
    null,
  );

  // Evaluation history
  const [historyCourses, setHistoryCourses] =
    useState<HistoryCourse[]>(MOCK_HISTORY_COURSES);

  const handleRatingSelect = (questionId: string, value: number) => {
    setRatings((prev) => ({ ...prev, [questionId]: value }));
  };

  const handleOpenConfirmModal = (e: React.FormEvent) => {
    e.preventDefault();
    setConfirmModalOpen(true);
  };

  const handleConfirmSend = () => {
    setSubmitting(true);
    setTimeout(() => {
      setSubmitting(false);
      setSubmitted(true);
      setConfirmModalOpen(false);

      // Prepend to history courses
      if (course) {
        const newHistoryItem: HistoryCourse = {
          id: Date.now().toString(),
          courseName: course.courseName,
          trainerName: course.trainerName,
          gradient: "from-red-400 to-rose-600",
          classId: classId || "ET-2026-PBI-NEW",
          ratings: { ...ratings },
          recommend,
          bestThing,
          changeThing,
          additionalCourses,
          additionalComments,
        };
        setHistoryCourses((prev) => [newHistoryItem, ...prev]);
      }
    }, 500);
  };

  const handleViewEvaluation = (item: HistoryCourse) => {
    setSelectedHistory(item);
    setViewModalOpen(true);
  };

  return (
    <StudentPortalShell title="Evaluation Form">
      <div className="flex w-full flex-col items-start justify-start gap-6 font-sans">
        {/* 1. Header Card */}
        <div className="flex w-full items-center justify-between rounded-3xl border border-rose-50 bg-white p-5 shadow-xs">
          <div className="flex max-w-2xl flex-col gap-1.5">
            <h1 className="text-3xl font-medium text-gray-600">
              Evaluation Form
            </h1>
            <p className="text-sm font-normal text-zinc-950/60">
              Please provide a review or evaluation of your completed course on
              this page.
            </p>
          </div>
        </div>

        {/* 2. Main Dual-Card Row */}
        <div className="grid w-full grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Left Card: Recently Finished Course & Evaluation Form */}
          <div className="flex flex-col gap-6 rounded-3xl border border-rose-50 bg-white p-5 shadow-xs lg:col-span-7">
            {/* Header */}
            <div className="flex items-center gap-2">
              <LordIcon
                src="badge-check"
                size={20}
                trigger="hover"
                colors="primary:#4b5563,secondary:#9ca3af"
              />
              <h2 className="text-base font-medium text-gray-600">
                Recently Finished Course
              </h2>
            </div>

            <div className="h-px w-full bg-zinc-950/10" />

            {course ? (
              <form onSubmit={handleOpenConfirmModal} className="flex flex-col gap-6">
                {/* Course Banner */}
                <div className="flex items-center gap-3 rounded-xl border border-rose-50 bg-neutral-50 p-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-radial-[at_50%_0%] from-red-400 to-orange-600">
                    <LordIcon
                      src="book"
                      size={20}
                      colors="primary:#ffffff,secondary:#ffffff"
                    />
                  </div>
                  <div className="flex flex-1 min-w-0 flex-col gap-0.5">
                    <h3 className="truncate text-base font-medium text-gray-600">
                      {course.courseName}
                    </h3>
                    <span className="truncate text-sm font-normal text-rose-600">
                      {course.trainerName}
                    </span>
                  </div>
                  <Badge variant="warning" showDot>
                    {course.classType}
                  </Badge>
                </div>

                {/* Form Fields Section */}
                <div className="flex flex-col gap-6 border-b border-stone-300 pb-6">
                  {/* Question 1: Your ID class * */}
                  <div className="flex flex-col gap-1">
                    <label className="text-sm font-normal text-gray-600">
                      1. Your ID class <span className="text-rose-600">*</span>
                    </label>
                    <div className="group/input flex h-9 w-full items-center rounded-full border border-zinc-950/20 bg-neutral-50 px-4 transition-colors duration-150 hover:border-rose-600 focus-within:border-rose-600 focus-within:ring-2 focus-within:ring-rose-100 focus-within:bg-white">
                      <input
                        type="text"
                        value={classId}
                        onChange={(e) => setClassId(e.target.value)}
                        placeholder="You can ask the trainer for ID class"
                        className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-900/40"
                      />
                    </div>
                  </div>

                  {/* Rating Questions 2..8 (7 items) */}
                  {RATING_QUESTIONS.map((q) => {
                    const currentVal = ratings[q.id] || 0;
                    return (
                      <div key={q.id} className="flex flex-col gap-1.5">
                        <div className="text-sm font-normal text-gray-600">
                          <span>
                            {q.number}. {q.label}
                          </span>{" "}
                          {q.sublabel && (
                            <span className="text-slate-900/40">
                              {q.sublabel}
                            </span>
                          )}
                          {q.required && (
                            <span className="text-rose-600"> *</span>
                          )}
                        </div>

                        {/* 1 to 5 Pill Buttons */}
                        <div className="flex w-full items-center gap-1">
                          {[1, 2, 3, 4, 5].map((val) => {
                            const isSelected = currentVal === val;
                            return (
                              <button
                                key={val}
                                type="button"
                                onClick={() => handleRatingSelect(q.id, val)}
                                className={`flex h-8 flex-1 items-center justify-center rounded-full text-xs font-medium transition-all ${
                                  isSelected
                                    ? "bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-xs"
                                    : "bg-rose-600/10 text-rose-600 hover:bg-rose-600/20"
                                }`}
                              >
                                {val}
                              </button>
                            );
                          })}
                        </div>

                        {/* Scale Labels */}
                        <div className="flex w-full items-center justify-between text-sm font-normal text-slate-900/40">
                          <span>Dissappointed</span>
                          <span>Satisfied</span>
                        </div>
                      </div>
                    );
                  })}

                  {/* Question 9: Would you recommend this course? */}
                  <div className="flex flex-col gap-2">
                    <label className="text-sm font-normal text-gray-600">
                      9. Would you recommend this course to other people in your
                      company?
                    </label>
                    <div className="flex items-center gap-6">
                      <Checkbox
                        id="recommend-yes"
                        name="recommend"
                        value="Yes"
                        checked={recommend === "Yes"}
                        onChange={(checked) => {
                          if (checked) setRecommend("Yes");
                        }}
                        label="Yes"
                      />
                      <Checkbox
                        id="recommend-no"
                        name="recommend"
                        value="No"
                        checked={recommend === "No"}
                        onChange={(checked) => {
                          if (checked) setRecommend("No");
                        }}
                        label="No"
                      />
                    </div>
                  </div>

                  {/* Question 10: The best thing about this course was * */}
                  <DescriptionBox
                    label="10. The best thing about this course was *"
                    value={bestThing}
                    onChange={(e) => setBestThing(e.target.value)}
                    placeholder="Write your suggestion.."
                    rows={2}
                    minHeightClassName="min-h-[64px]"
                  />

                  {/* Question 11: If I could change one thing... * */}
                  <DescriptionBox
                    label="11. If I could change one thing about this course, I would... *"
                    value={changeThing}
                    onChange={(e) => setChangeThing(e.target.value)}
                    placeholder="Write your suggestion.."
                    rows={2}
                    minHeightClassName="min-h-[64px]"
                  />

                  {/* Question 12: What additional courses... */}
                  <DescriptionBox
                    label="12. What additional courses or what type of trainings would you like to have available in the future?"
                    value={additionalCourses}
                    onChange={(e) => setAdditionalCourses(e.target.value)}
                    placeholder="Write your suggestion.."
                    rows={2}
                    minHeightClassName="min-h-[64px]"
                  />

                  {/* Question 13: Please make any additional comments */}
                  <DescriptionBox
                    label="13. Please make any additional comments"
                    value={additionalComments}
                    onChange={(e) => setAdditionalComments(e.target.value)}
                    placeholder="Write your suggestion.."
                    rows={2}
                    minHeightClassName="min-h-[64px]"
                  />
                </div>

                {/* Download Certificate Notice */}
                <div className="flex flex-col gap-2 rounded-3xl border border-blue-500 bg-blue-500/10 p-3">
                  <div className="flex items-center gap-1.5">
                    <LordIcon
                      src="badge-check"
                      size={18}
                      colors="primary:#3b82f6"
                    />
                    <span className="text-sm font-medium text-blue-500">
                      Download Certificate
                    </span>
                  </div>
                  <p className="text-sm font-normal text-slate-900/60">
                    {submitted
                      ? "Your evaluation has been sent! You can now download the certificate for this completed course."
                      : "You can download the certificate after you have submitted the evaluation for the course."}
                  </p>
                </div>

                {/* Submit Action */}
                <div className="flex w-full items-center justify-end">
                  <Button
                    variant="primary"
                    type="submit"
                    disabled={submitting || submitted}
                    rightIcon="send-horizontal"
                    className="rounded-full px-6 py-2.5 text-base font-medium shadow-xs"
                  >
                    {submitted ? "Evaluation Sent!" : "Send Evaluation"}
                  </Button>
                </div>
              </form>
            ) : (
              <EmptyState
                icon="bookshelf"
                iconSize={64}
                description="There is no course awaiting evaluation"
                className="flex-1 min-h-[380px] rounded-xl border border-rose-50 bg-neutral-50"
              />
            )}
          </div>

          {/* Right Card: Review & Evaluation History (Sticky on screen, internal scroll only for items) */}
          <div className="sticky top-6 flex max-h-[calc(100vh-48px)] flex-col self-start rounded-3xl border border-rose-50 bg-white p-5 shadow-xs lg:col-span-5">
            {/* Header */}
            <div className="mb-4 flex shrink-0 items-center gap-2">
              <LordIcon
                src="history"
                size={20}
                trigger="hover"
                colors="primary:#4b5563,secondary:#9ca3af"
              />
              <h2 className="text-base font-medium text-gray-600">
                Review & Evaluation History
              </h2>
            </div>

            <div className="mb-4 h-px w-full shrink-0 bg-zinc-950/10" />

            {historyCourses.length > 0 ? (
              <div className="flex flex-1 min-h-0 flex-col overflow-hidden">
                {/* Scrollable History Items List */}
                <div className="flex flex-1 min-h-0 flex-col gap-4 overflow-y-auto pr-1">
                  {historyCourses.map((item) => (
                    <div
                      key={item.id}
                      className="flex shrink-0 items-center justify-between gap-3 rounded-xl border border-rose-50 bg-neutral-50 p-3 shadow-2xs"
                    >
                      {/* Gradient Course Icon */}
                      <div
                        className={`flex size-10 shrink-0 items-center justify-center rounded-full bg-radial-[at_50%_0%] ${item.gradient}`}
                      >
                        <LordIcon
                          src="book"
                          size={20}
                          colors="primary:#ffffff,secondary:#ffffff"
                        />
                      </div>

                      {/* Course Details */}
                      <div className="flex flex-1 min-w-0 flex-col gap-0.5">
                        <h4 className="truncate text-base font-medium text-gray-600">
                          {item.courseName}
                        </h4>
                        <span className="truncate text-sm font-normal text-rose-600">
                          {item.trainerName}
                        </span>
                      </div>

                      {/* Action Button: Eye Icon with same hover styling as button component */}
                      <button
                        type="button"
                        title="View Evaluation"
                        onClick={() => handleViewEvaluation(item)}
                        className="flex size-10 shrink-0 items-center justify-center rounded-full bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-xs transition-all duration-150 hover:opacity-90 hover:shadow-md active:scale-95"
                      >
                        <LordIcon
                          src="eye"
                          size={18}
                          trigger="hover"
                          colors="primary:#ffffff,secondary:#ffffff"
                        />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Fixed Footer Count */}
                <p className="mt-auto shrink-0 pt-4 text-center text-sm font-normal text-slate-900/40">
                  You have finished {historyCourses.length} courses
                </p>
              </div>
            ) : (
              <EmptyState
                icon="bookshelf"
                iconSize={64}
                description="No evaluation history found"
                className="flex-1 min-h-[380px] rounded-xl border border-rose-50 bg-neutral-50"
              />
            )}
          </div>
        </div>
      </div>

      {/* Modal 1: Your Evaluation Details Modal */}
      <Modal
        open={viewModalOpen}
        onClose={() => setViewModalOpen(false)}
        className="w-full max-w-[650px] p-6 rounded-3xl"
      >
        <div className="flex flex-col gap-6">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <LordIcon
                src="badge-check"
                size={22}
                colors="primary:#de1641,secondary:#de1641"
              />
              <h3 className="text-xl font-medium text-rose-600">
                Your Evaluation
              </h3>
            </div>
            <IconButton
              icon="cross"
              size="sm"
              label="Close"
              onClick={() => setViewModalOpen(false)}
            />
          </div>

          <div className="h-px w-full bg-zinc-950/10" />

          {selectedHistory && (
            <div className="flex flex-col gap-5">
              {/* Course Info Banner */}
              <div className="flex items-center gap-3 rounded-xl border border-rose-50 bg-neutral-50 p-3">
                <div
                  className={`flex size-10 shrink-0 items-center justify-center rounded-full bg-radial-[at_50%_0%] ${selectedHistory.gradient}`}
                >
                  <LordIcon
                    src="book"
                    size={20}
                    colors="primary:#ffffff,secondary:#ffffff"
                  />
                </div>
                <div className="flex flex-1 min-w-0 flex-col gap-0.5">
                  <h4 className="truncate text-base font-medium text-gray-600">
                    {selectedHistory.courseName}
                  </h4>
                  <span className="truncate text-sm font-normal text-rose-600">
                    {selectedHistory.trainerName}
                  </span>
                </div>
                <Badge variant="warning" showDot>
                  Public
                </Badge>
              </div>

              {/* Disabled / Filled Form View Container (max-h-72 / max-h-80 scrollable) */}
              <div className="flex max-h-80 flex-col gap-5 overflow-y-auto border-b border-stone-300 pb-4 pr-1">
                {/* Question 1: ID Class */}
                <div className="flex flex-col gap-1">
                  <label className="text-sm font-normal text-gray-600">
                    1. Your ID class <span className="text-rose-600">*</span>
                  </label>
                  <div className="flex h-9 w-full items-center rounded-full border border-zinc-950/20 bg-neutral-100 px-4 text-sm text-slate-700">
                    {selectedHistory.classId || "ET-2026-PBI-01"}
                  </div>
                </div>

                {/* Rating Questions 2..8 */}
                {RATING_QUESTIONS.map((q) => {
                  const val =
                    (selectedHistory.ratings &&
                      selectedHistory.ratings[q.id]) ||
                    5;
                  return (
                    <div key={q.id} className="flex flex-col gap-1.5 opacity-90">
                      <div className="text-sm font-normal text-gray-600">
                        <span>
                          {q.number}. {q.label}
                        </span>{" "}
                        {q.sublabel && (
                          <span className="text-slate-900/40">
                            {q.sublabel}
                          </span>
                        )}
                        {q.required && (
                          <span className="text-rose-600"> *</span>
                        )}
                      </div>

                      <div className="flex w-full items-center gap-1">
                        {[1, 2, 3, 4, 5].map((pillVal) => {
                          const isSelected = val === pillVal;
                          return (
                            <div
                              key={pillVal}
                              className={`flex h-8 flex-1 items-center justify-center rounded-full text-xs font-medium ${
                                isSelected
                                  ? "bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-xs"
                                  : "bg-rose-600/10 text-rose-600 opacity-40"
                              }`}
                            >
                              {pillVal}
                            </div>
                          );
                        })}
                      </div>

                      <div className="flex w-full items-center justify-between text-sm font-normal text-slate-900/40">
                        <span>Dissappointed</span>
                        <span>Satisfied</span>
                      </div>
                    </div>
                  );
                })}

                {/* Question 9: Recommend */}
                <div className="flex flex-col gap-2 opacity-90">
                  <label className="text-sm font-normal text-gray-600">
                    9. Would you recommend this course to other people in your
                    company?
                  </label>
                  <div className="flex items-center gap-6">
                    <Checkbox
                      id="modal-recommend-yes"
                      name="modal-recommend"
                      value="Yes"
                      checked={(selectedHistory.recommend || "Yes") === "Yes"}
                      disabled
                      label="Yes"
                    />
                    <Checkbox
                      id="modal-recommend-no"
                      name="modal-recommend"
                      value="No"
                      checked={selectedHistory.recommend === "No"}
                      disabled
                      label="No"
                    />
                  </div>
                </div>

                {/* Question 10 */}
                <DescriptionBox
                  label="10. The best thing about this course was *"
                  value={
                    selectedHistory.bestThing ||
                    "Hands-on labs and practical real-world exercises."
                  }
                  disabled
                  rows={2}
                  minHeightClassName="min-h-[56px]"
                />

                {/* Question 11 */}
                <DescriptionBox
                  label="11. If I could change one thing about this course, I would... *"
                  value={
                    selectedHistory.changeThing ||
                    "More advanced DAX formulas session."
                  }
                  disabled
                  rows={2}
                  minHeightClassName="min-h-[56px]"
                />

                {/* Question 12 */}
                <DescriptionBox
                  label="12. What additional courses or what type of trainings would you like to have available in the future?"
                  value={
                    selectedHistory.additionalCourses ||
                    "Power Platform & Power Automate."
                  }
                  disabled
                  rows={2}
                  minHeightClassName="min-h-[56px]"
                />

                {/* Question 13 */}
                <DescriptionBox
                  label="13. Please make any additional comments"
                  value={
                    selectedHistory.additionalComments ||
                    "Great trainer, very clear explanations!"
                  }
                  disabled
                  rows={2}
                  minHeightClassName="min-h-[56px]"
                />
              </div>

              {/* Close Action */}
              <div className="flex w-full items-center justify-end">
                <Button
                  variant="primary"
                  className="rounded-full px-6 py-2"
                  onClick={() => setViewModalOpen(false)}
                >
                  Close Modal
                </Button>
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* Modal 2: Send Evaluation Confirmation Modal */}
      <Modal
        open={confirmModalOpen}
        onClose={() => {
          if (!submitting) setConfirmModalOpen(false);
        }}
        className="w-full max-w-[480px] p-6 rounded-3xl"
      >
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-medium text-gray-600">
                Send Evaluation?
              </h2>
              <IconButton
                icon="cross"
                size="sm"
                label="Close"
                onClick={() => {
                  if (!submitting) setConfirmModalOpen(false);
                }}
              />
            </div>
            <div className="h-px w-full bg-zinc-950/10" />
            <p className="text-sm font-normal text-zinc-950/60 leading-relaxed">
              Are you sure you want to send the evaluation for the following
              course:{" "}
              <span className="font-medium text-gray-800">
                &ldquo;{course?.courseName} &amp; {course?.trainerName}&rdquo;
              </span>
              ? You will be able to download the certification afterward.
            </p>
          </div>

          <div className="flex w-full items-center gap-3">
            <Button
              variant="ghost"
              className="flex-1 rounded-full"
              disabled={submitting}
              onClick={() => setConfirmModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              className="flex-1 rounded-full"
              disabled={submitting}
              onClick={handleConfirmSend}
            >
              {submitting ? "Sending..." : "Yes"}
            </Button>
          </div>
        </div>
      </Modal>
    </StudentPortalShell>
  );
}
