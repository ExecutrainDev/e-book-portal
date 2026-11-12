"use client";

import { useState } from "react";
import Image from "next/image";
import { Navbar } from "@mis/ui/navbar";
import { LordIcon } from "@mis/ui/lord-icon";
import { StudentPortalShell } from "@/components/student-portal-shell";

type TestQuestion = {
  id: number;
  promptPrefix: string;
  highlightText: string;
  promptSuffix: string;
  hasImage?: boolean;
  options: {
    key: string;
    label: string;
    text: string;
  }[];
  correctAnswer: string;
};

const MOCK_QUESTIONS: TestQuestion[] = [
  {
    id: 1,
    promptPrefix: "Bagaimana cara ",
    highlightText: "apply Table Style",
    promptSuffix: " ke table yang telah dibuat sebelumnya?",
    options: [
      { key: "A", label: "Answer A", text: "Pilih Design tab > Table Styles gallery lalu pilih style yang diinginkan" },
      { key: "B", label: "Answer B", text: "Klik kanan cell > Format Cell > Font Style" },
      { key: "C", label: "Answer C", text: "Buka menu View > Data View > Apply Theme" },
      { key: "D", label: "Answer D", text: "Insert > Tables > Custom Style Layout" },
    ],
    correctAnswer: "A",
  },
  {
    id: 2,
    promptPrefix: "Fungsi DAX manakah yang digunakan untuk ",
    highlightText: "menghitung total baris",
    promptSuffix: " dalam suatu tabel yang difilter?",
    options: [
      { key: "A", label: "Answer A", text: "COUNTROWS(<table>)" },
      { key: "B", label: "Answer B", text: "COUNTA(<column>)" },
      { key: "C", label: "Answer C", text: "SUMX(<table>, <expression>)" },
      { key: "D", label: "Answer D", text: "CALCULATETABLE(<table>)" },
    ],
    correctAnswer: "A",
  },
  {
    id: 3,
    promptPrefix: "Di mana lokasi panel utama untuk mengatur ",
    highlightText: "Relationship",
    promptSuffix: " antar tabel data model di Power BI Desktop?",
    options: [
      { key: "A", label: "Answer A", text: "Model View di icon panel sebelah kiri" },
      { key: "B", label: "Answer B", text: "Report View > Visualizations pane" },
      { key: "C", label: "Answer C", text: "Data View > Modeling tab" },
      { key: "D", label: "Answer D", text: "Transform Data > Power Query Editor" },
    ],
    correctAnswer: "A",
  },
  {
    id: 4,
    promptPrefix: "Apa peran utama dari ",
    highlightText: "Power Query Editor",
    promptSuffix: " dalam workflow Power BI?",
    options: [
      { key: "A", label: "Answer A", text: "Ekstraksi, transformasi, dan pembersihan data sebelum dimuat ke model" },
      { key: "B", label: "Answer B", text: "Membuat visualisasi grafik dan dashboard interaktif untuk user" },
      { key: "C", label: "Answer C", text: "Mengatur akses role-level security (RLS) pengguna report" },
      { key: "D", label: "Answer D", text: "Mempublikasikan laporan ke Power BI Service Cloud" },
    ],
    correctAnswer: "A",
  },
  {
    id: 5,
    promptPrefix: "Kapan sebaiknya kita menggunakan ",
    highlightText: "Calculated Column",
    promptSuffix: " dibandingkan Measure?",
    options: [
      { key: "A", label: "Answer A", text: "Ketika hasil perhitungan ingin digunakan sebagai Slicer atau Grouping per baris" },
      { key: "B", label: "Answer B", text: "Ketika membutuhkan agregasi dinamis berdasarkan filter context laporan" },
      { key: "C", label: "Answer C", text: "Hanya saat menggunakan mode koneksi DirectQuery" },
      { key: "D", label: "Answer D", text: "Calculated Column selalu lebih hemat konsumsi RAM dibanding Measure" },
    ],
    correctAnswer: "A",
  },
  {
    id: 6,
    promptPrefix: "Fitur apa yang digunakan untuk membuat ",
    highlightText: "visualisasi",
    promptSuffix: " ini?",
    hasImage: true,
    options: [
      { key: "A", label: "Answer A", text: "Matrix Visual with Conditional Formatting Data Bars" },
      { key: "B", label: "Answer B", text: "Clustered Column Chart with Drilldown Hierarchy" },
      { key: "C", label: "Answer C", text: "Decomposition Tree with AI Split" },
      { key: "D", label: "Answer D", text: "Key Influencers Visual Analysis" },
    ],
    correctAnswer: "A",
  },
  {
    id: 7,
    promptPrefix: "Fitur manakah yang memungkinkan pengguna ",
    highlightText: "menyimpan state filter & visual",
    promptSuffix: " saat ini untuk presentasi interaktif?",
    options: [
      { key: "A", label: "Answer A", text: "Bookmarks & Selection Pane" },
      { key: "B", label: "Answer B", text: "Drillthrough Filter Actions" },
      { key: "C", label: "Answer C", text: "Sync Slicers Multi-page" },
      { key: "D", label: "Answer D", text: "Page Tooltips Hover Card" },
    ],
    correctAnswer: "A",
  },
  {
    id: 8,
    promptPrefix: "Apa perbedaan mendasar antara ",
    highlightText: "Star Schema",
    promptSuffix: " dan Snowflake Schema dalam permodelan data?",
    options: [
      { key: "A", label: "Answer A", text: "Star schema mendinormalisasi dimension tables, sedangkan Snowflake menormalisasinya" },
      { key: "B", label: "Answer B", text: "Star schema memiliki beberapa fact tables tanpa adanya dimension tables" },
      { key: "C", label: "Answer C", text: "Snowflake schema tidak mendukung relasi Many-to-One" },
      { key: "D", label: "Answer D", text: "Keduanya menghasilkan schema penyimpanan yang identik dalam Vertipaq engine" },
    ],
    correctAnswer: "A",
  },
  {
    id: 9,
    promptPrefix: "Untuk membatasi baris data yang dapat dilihat oleh akun peserta tertentu berdasarkan departemen, fitur ",
    highlightText: "Row-Level Security (RLS)",
    promptSuffix: " diatur melalui:",
    options: [
      { key: "A", label: "Answer A", text: "Manage Roles pada Modeling tab dengan ekspresi DAX filter" },
      { key: "B", label: "Answer B", text: "Page Level Filter dengan Password Lock" },
      { key: "C", label: "Answer C", text: "Workspace Permission Contributor" },
      { key: "D", label: "Answer D", text: "Data Source Privacy Levels Settings" },
    ],
    correctAnswer: "A",
  },
  {
    id: 10,
    promptPrefix: "File ekstensi default yang dihasilkan saat menyimpan project di ",
    highlightText: "Power BI Desktop",
    promptSuffix: " adalah:",
    options: [
      { key: "A", label: "Answer A", text: ".pbix" },
      { key: "B", label: "Answer B", text: ".pbit" },
      { key: "C", label: "Answer C", text: ".pbip" },
      { key: "D", label: "Answer D", text: ".powerbi" },
    ],
    correctAnswer: "A",
  },
];

function QuestionVisualPreview() {
  return (
    <div className="w-full md:w-96 h-64 rounded-2xl bg-white border border-rose-100 p-4 shadow-xs flex flex-col justify-between shrink-0 overflow-hidden">
      <div className="flex items-center justify-between border-b border-rose-50 pb-2">
        <div className="flex items-center gap-1.5">
          <div className="size-2 rounded-full bg-rose-500"></div>
          <span className="text-xs font-semibold text-gray-700 font-sans">Sales by Category & Region</span>
        </div>
        <span className="text-[10px] text-zinc-400 font-mono">Matrix Visual</span>
      </div>
      <div className="flex-1 flex flex-col justify-center gap-1.5 text-[11px] font-sans my-1">
        <div className="grid grid-cols-4 bg-neutral-100 p-1.5 rounded text-gray-600 font-semibold text-[10px]">
          <span>Category</span>
          <span className="text-right">Q1</span>
          <span className="text-right">Q2</span>
          <span className="text-right">Growth</span>
        </div>
        <div className="grid grid-cols-4 p-1 items-center border-b border-gray-100 text-zinc-700">
          <span className="font-medium">Technology</span>
          <span className="text-right">$48,250</span>
          <span className="text-right">$62,100</span>
          <div className="flex items-center justify-end gap-1">
            <div className="w-12 h-2 bg-rose-100 rounded-full overflow-hidden">
              <div className="w-3/4 h-full bg-rose-500 rounded-full"></div>
            </div>
            <span className="text-[10px] text-green-600 font-medium">+28%</span>
          </div>
        </div>
        <div className="grid grid-cols-4 p-1 items-center border-b border-gray-100 text-zinc-700">
          <span className="font-medium">Office Supplies</span>
          <span className="text-right">$31,400</span>
          <span className="text-right">$35,800</span>
          <div className="flex items-center justify-end gap-1">
            <div className="w-12 h-2 bg-rose-100 rounded-full overflow-hidden">
              <div className="w-1/2 h-full bg-rose-500 rounded-full"></div>
            </div>
            <span className="text-[10px] text-green-600 font-medium">+14%</span>
          </div>
        </div>
        <div className="grid grid-cols-4 p-1 items-center border-b border-gray-100 text-zinc-700">
          <span className="font-medium">Furniture</span>
          <span className="text-right">$24,900</span>
          <span className="text-right">$29,350</span>
          <div className="flex items-center justify-end gap-1">
            <div className="w-12 h-2 bg-rose-100 rounded-full overflow-hidden">
              <div className="w-2/3 h-full bg-rose-500 rounded-full"></div>
            </div>
            <span className="text-[10px] text-green-600 font-medium">+18%</span>
          </div>
        </div>
      </div>
      <div className="text-[10px] text-zinc-500 bg-neutral-50 px-2 py-1 rounded text-center">
        Data Bars conditional formatting applied to Growth Measure
      </div>
    </div>
  );
}

export default function PrePostTestPage() {
  // Navigation / View modes:
  // "landing" -> regular portal view with shell
  // "preparation" -> test intro card
  // "question" -> quiz flow
  // "result" -> score summary
  const [view, setView] = useState<"landing" | "preparation" | "question" | "result">("landing");

  // Dynamic session stage:
  // "session-1" -> Pre-Test mode
  // "session-3" -> Post-Test mode (last session)
  const [sessionStage, setSessionStage] = useState<"session-1" | "session-3">("session-3");
  const [testType, setTestType] = useState<"PRE_TEST" | "POST_TEST">("POST_TEST");

  // Score states
  const [preTestScore, setPreTestScore] = useState<number | null>(42);
  const [postTestScore, setPostTestScore] = useState<number | null>(null);

  // Active quiz state
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState<number>(0);
  const [answers, setAnswers] = useState<Record<number, string>>({
    0: "A", // Pre-answered first question for illustration
  });

  const handleStartFlow = (type: "PRE_TEST" | "POST_TEST") => {
    setTestType(type);
    setCurrentQuestionIndex(0);
    setAnswers({});
    setView("preparation");
  };

  const handleSelectOption = (optionKey: string) => {
    setAnswers((prev) => ({
      ...prev,
      [currentQuestionIndex]: optionKey,
    }));
  };

  const handlePrev = () => {
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex((prev) => prev - 1);
    }
  };

  const handleNext = () => {
    if (currentQuestionIndex < MOCK_QUESTIONS.length - 1) {
      setCurrentQuestionIndex((prev) => prev + 1);
    }
  };

  const handleSubmitTest = () => {
    // Calculate score
    let correct = 0;
    MOCK_QUESTIONS.forEach((q, idx) => {
      if (answers[idx] === q.correctAnswer) {
        correct++;
      }
    });
    // Scale to 100
    const calculatedScore = Math.round((correct / MOCK_QUESTIONS.length) * 100);

    if (testType === "PRE_TEST") {
      setPreTestScore(calculatedScore || 70);
    } else {
      setPostTestScore(calculatedScore || 80);
    }
    setView("result");
  };

  const handleBackToLanding = () => {
    setView("landing");
  };

  // -------------------------------------------------------------
  // PREPARATION VIEW
  // -------------------------------------------------------------
  if (view === "preparation") {
    return (
      <div className="w-full min-h-screen bg-neutral-50 flex flex-col justify-start items-stretch font-sans">
        <Navbar
          variant="Form"
          backLabel="Back to Pre / Post Test Page"
          onBack={() => setView("landing")}
        />
        <div className="w-full flex-1 px-6 py-10 flex justify-center items-center gap-8 flex-wrap">
          {/* Left Card (w-[480px]) */}
          <div className="w-[480px] p-6 bg-white rounded-3xl outline outline-1 outline-offset-[-1px] outline-gray-200 inline-flex flex-col justify-start items-start gap-4 shadow-xs">
            <div className="self-stretch inline-flex justify-between items-center">
              <div className="flex-1 flex justify-start items-center gap-2">
                <LordIcon src="clipboard" size={24} colors="primary:#4b5563,secondary:#4b5563" />
                <div className="justify-start text-slate-900 text-2xl font-medium font-sans">
                  {testType === "PRE_TEST" ? "Pre-Test" : "Post-Test"}
                </div>
              </div>
            </div>
            <div className="self-stretch h-px bg-zinc-950/20"></div>
            <div className="self-stretch p-3 bg-neutral-50 rounded-xl outline outline-1 outline-offset-[-1px] outline-rose-50 flex flex-col justify-center items-center gap-4">
              <div className="self-stretch inline-flex justify-start items-center gap-3">
                <div className="size-10 px-3 py-2.5 bg-radial-[at_50%_0%] from-red-400 to-orange-600 rounded-[100px] flex justify-center items-center gap-3 shrink-0">
                  <LordIcon src="desktop-alt" size={20} colors="primary:#ffffff,secondary:#ffffff" />
                </div>
                <div className="flex-1 inline-flex flex-col justify-start items-start gap-0.5">
                  <div className="justify-start text-gray-600 text-base font-medium font-sans">Power BI Fundamental</div>
                  <div className="justify-start text-rose-600 text-sm font-normal font-sans">Data Analytics</div>
                </div>
              </div>
              <div className="self-stretch h-px bg-zinc-950/20"></div>
              <div className="self-stretch inline-flex justify-start items-start gap-6">
                <div className="w-48 flex justify-start items-start gap-2">
                  <LordIcon src="file-text" size={20} colors="primary:#52525b,secondary:#71717a" />
                  <div className="justify-start text-zinc-950/60 text-base font-normal font-sans">Questions</div>
                </div>
                <div className="flex-1 justify-start text-gray-600 text-base font-medium font-sans">10</div>
              </div>
              <div className="self-stretch inline-flex justify-start items-start gap-6">
                <div className="w-48 flex justify-start items-start gap-2">
                  <LordIcon src="checklist-circle" size={20} colors="primary:#52525b,secondary:#71717a" />
                  <div className="justify-start text-zinc-950/60 text-base font-normal font-sans">Type</div>
                </div>
                <div className="flex-1 justify-start text-gray-600 text-base font-medium font-sans">Multiple Choice</div>
              </div>
              <button
                type="button"
                onClick={() => setView("question")}
                className="self-stretch px-3 py-2.5 bg-radial-[at_50%_0%] from-red-400 to-rose-600 hover:opacity-95 rounded-[100px] inline-flex justify-center items-center gap-3 text-white text-base font-medium font-sans shadow-xs transition-opacity cursor-pointer"
              >
                <span>Start My {testType === "PRE_TEST" ? "Pre-Test" : "Post-Test"}</span>
                <LordIcon src="chevron-right" size={20} colors="primary:#ffffff,secondary:#ffffff" />
              </button>
            </div>
          </div>

          {/* Right Card (w-56 h-80) */}
          <div className="w-56 h-80 p-6 bg-radial-[at_50%_0%] from-red-400 to-rose-600 rounded-3xl inline-flex flex-col justify-center items-center gap-4 text-white shadow-md">
            <div className="size-36 flex items-center justify-center">
              <svg viewBox="0 0 120 120" className="w-28 h-28 text-white/90 drop-shadow-md" fill="none" stroke="currentColor">
                <rect x="20" y="15" width="80" height="90" rx="12" strokeWidth="5" stroke="white" fill="rgba(255,255,255,0.15)" />
                <line x1="36" y1="38" x2="84" y2="38" strokeWidth="5" strokeLinecap="round" stroke="white" />
                <line x1="36" y1="56" x2="72" y2="56" strokeWidth="5" strokeLinecap="round" stroke="white" />
                <line x1="36" y1="74" x2="60" y2="74" strokeWidth="5" strokeLinecap="round" stroke="white" />
                <circle cx="82" cy="74" r="10" fill="white" />
                <path d="M78 74 L81 77 L87 71" stroke="#e11d48" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div className="self-stretch flex flex-col justify-start items-start gap-2">
              <div className="justify-start text-white text-2xl font-medium font-sans">CourseTest</div>
              <div className="self-stretch justify-start text-white/90 text-sm font-normal font-sans">
                Assess your understanding by completing the pre- and post-tests designed for specific course.
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // QUESTION VIEW (NORMAL & WITH IMAGE)
  // -------------------------------------------------------------
  if (view === "question") {
    const currentQ = MOCK_QUESTIONS[currentQuestionIndex];
    const totalQuestions = MOCK_QUESTIONS.length;
    const progressPercent = Math.round(((currentQuestionIndex + 1) / totalQuestions) * 100);

    return (
      <div className="w-full min-h-screen bg-neutral-50 flex flex-col justify-start items-stretch font-sans">
        <Navbar
          variant="Form"
          backLabel="Back to Pre / Post Test Page"
          onBack={() => setView("landing")}
        />

        <div className="w-full flex-1 px-6 py-10 flex justify-center items-center">
          <div className="w-full max-w-[960px] p-6 bg-white rounded-3xl outline outline-1 outline-offset-[-1px] outline-gray-200 inline-flex flex-col justify-start items-start gap-8 shadow-xs">
            {/* Header with question counter and progress bar */}
            <div className="self-stretch flex flex-col justify-start items-start gap-4">
              <div className="self-stretch inline-flex justify-between items-center">
                <div className="flex-1 flex justify-start items-center gap-2">
                  <LordIcon src="clipboard" size={20} colors="primary:#4b5563,secondary:#4b5563" />
                  <div className="justify-start text-slate-900 text-2xl font-medium font-sans">
                    Question {currentQuestionIndex + 1} / {totalQuestions}
                  </div>
                </div>
              </div>

              {/* Progress bar */}
              <div className="w-full h-2 relative bg-gray-200 rounded-[100px] overflow-hidden">
                <div
                  className="h-2 bg-rose-600 rounded-[100px] transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                ></div>
              </div>

              <div className="self-stretch h-px bg-zinc-950/20"></div>
            </div>

            {/* Question Text */}
            <div className="justify-start">
              <span className="text-slate-900 text-2xl font-medium font-sans">{currentQ.promptPrefix}</span>
              <span className="text-slate-900 text-2xl font-bold font-sans">{currentQ.highlightText}</span>
              <span className="text-slate-900 text-2xl font-medium font-sans">{currentQ.promptSuffix}</span>
            </div>

            {/* Options Area: Support with image and normal A B C D */}
            {currentQ.hasImage ? (
              <div className="self-stretch flex flex-col md:flex-row justify-start items-center gap-6">
                <QuestionVisualPreview />
                <div className="flex-1 w-full inline-flex flex-col justify-start items-start gap-4">
                  {currentQ.options.map((opt) => {
                    const isSelected = answers[currentQuestionIndex] === opt.key;
                    return (
                      <div
                        key={opt.key}
                        onClick={() => handleSelectOption(opt.key)}
                        className={`self-stretch px-6 py-3 rounded-[100px] outline outline-1 outline-offset-[-1px] outline-rose-50 flex flex-col justify-center items-start gap-4 overflow-hidden cursor-pointer transition-all duration-150 ${
                          isSelected
                            ? "bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-xs"
                            : "bg-neutral-50 hover:bg-rose-50/50 text-slate-900"
                        }`}
                      >
                        <div
                          className={`justify-start text-base font-medium font-sans ${
                            isSelected ? "text-white" : "text-slate-900"
                          }`}
                        >
                          {opt.label}: {opt.text}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="self-stretch flex flex-col justify-start items-start gap-4">
                {currentQ.options.map((opt) => {
                  const isSelected = answers[currentQuestionIndex] === opt.key;
                  return (
                    <div
                      key={opt.key}
                      onClick={() => handleSelectOption(opt.key)}
                      className={`self-stretch px-6 py-3 rounded-[100px] outline outline-1 outline-offset-[-1px] outline-rose-50 flex flex-col justify-center items-start gap-4 overflow-hidden cursor-pointer transition-all duration-150 ${
                        isSelected
                          ? "bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-xs"
                          : "bg-neutral-50 hover:bg-rose-50/50 text-slate-900"
                      }`}
                    >
                      <div
                        className={`justify-start text-base font-medium font-sans ${
                          isSelected ? "text-white" : "text-slate-900"
                        }`}
                      >
                        {opt.label}: {opt.text}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Bottom divider & Navigation bar */}
            <div className="self-stretch flex flex-col justify-start items-start gap-4">
              <div className="self-stretch h-px bg-zinc-950/20"></div>
              <div className="self-stretch inline-flex justify-between items-center flex-wrap gap-4">
                {/* Previous Button */}
                <button
                  type="button"
                  disabled={currentQuestionIndex === 0}
                  onClick={handlePrev}
                  className={`w-28 px-3 py-2.5 rounded-[100px] flex justify-center items-center gap-3 font-sans text-base font-medium transition-colors ${
                    currentQuestionIndex === 0
                      ? "opacity-50 text-rose-600 pointer-events-none"
                      : "text-rose-600 hover:bg-rose-50 cursor-pointer"
                  }`}
                >
                  <LordIcon src="chevron-left" size={20} colors="primary:#e11d48,secondary:#e11d48" />
                  <span>Previous</span>
                </button>

                {/* Numbered Pills 1..10 */}
                <div className="flex justify-start items-start gap-3 flex-wrap">
                  {MOCK_QUESTIONS.map((q, idx) => {
                    const isCurrent = idx === currentQuestionIndex;
                    const isAnswered = answers[idx] !== undefined;

                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setCurrentQuestionIndex(idx)}
                        className={`size-8 rounded-[100px] flex justify-center items-center text-base font-medium font-sans transition-all cursor-pointer ${
                          isCurrent || isAnswered
                            ? "bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-xs"
                            : "opacity-50 text-gray-600 hover:opacity-100 hover:bg-neutral-100"
                        }`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>

                {/* Next / Submit Button */}
                {currentQuestionIndex < totalQuestions - 1 ? (
                  <button
                    type="button"
                    onClick={handleNext}
                    className="w-28 px-3 py-2.5 bg-radial-[at_50%_0%] from-red-400 to-rose-600 hover:opacity-95 rounded-[100px] flex justify-center items-center gap-3 text-white text-base font-medium font-sans cursor-pointer shadow-xs transition-opacity"
                  >
                    <span>Next</span>
                    <LordIcon src="chevron-right" size={20} colors="primary:#ffffff,secondary:#ffffff" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSubmitTest}
                    className="px-5 py-2.5 bg-radial-[at_50%_0%] from-red-400 to-rose-600 hover:opacity-95 rounded-[100px] flex justify-center items-center gap-2 text-white text-base font-medium font-sans cursor-pointer shadow-xs transition-opacity"
                  >
                    <span>Submit Test</span>
                    <LordIcon src="check-circle" size={20} colors="primary:#ffffff,secondary:#ffffff" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // RESULT VIEW
  // -------------------------------------------------------------
  if (view === "result") {
    const finalScore = testType === "PRE_TEST" ? (preTestScore ?? 70) : (postTestScore ?? 80);
    const correctCount = Math.round((finalScore / 100) * MOCK_QUESTIONS.length);

    return (
      <div className="w-full min-h-screen bg-neutral-50 flex flex-col justify-start items-stretch font-sans">
        <Navbar
          variant="Form"
          backLabel="Back to Pre / Post Test Page"
          onBack={handleBackToLanding}
        />
        <div className="w-full flex-1 px-6 py-12 flex justify-center items-center">
          <div className="w-full max-w-[600px] p-8 bg-white rounded-3xl outline outline-1 outline-offset-[-1px] outline-gray-200 flex flex-col justify-center items-center gap-6 shadow-sm">
            <div className="size-20 bg-green-50 rounded-full flex items-center justify-center">
              <LordIcon src="check-circle" size={48} colors="primary:#16a34a,secondary:#22c55e" />
            </div>

            <div className="text-center flex flex-col gap-1.5">
              <h2 className="text-3xl font-medium text-slate-900 font-sans">Test Completed!</h2>
              <p className="text-sm text-zinc-950/60 font-sans">
                You have successfully completed the {testType === "PRE_TEST" ? "Pre-Test" : "Post-Test"} for{" "}
                <span className="font-semibold text-rose-600">Power BI Fundamental</span>.
              </p>
            </div>

            {/* Score Box */}
            <div className="w-full p-6 bg-neutral-50 rounded-2xl outline outline-1 outline-offset-[-1px] outline-rose-50 flex flex-col items-center gap-3">
              <span className="text-xs font-semibold text-rose-600 tracking-wider uppercase font-sans">
                Your Assessment Score
              </span>
              <div className="text-6xl font-bold text-slate-900 font-sans">
                {finalScore} <span className="text-2xl font-medium text-zinc-400">/ 100</span>
              </div>
              <div className="flex items-center gap-6 pt-2 text-sm text-zinc-600 font-sans">
                <span className="flex items-center gap-1.5 font-medium">
                  <span className="size-2 rounded-full bg-green-500"></span>
                  {correctCount} Correct
                </span>
                <span className="flex items-center gap-1.5 font-medium">
                  <span className="size-2 rounded-full bg-rose-500"></span>
                  {MOCK_QUESTIONS.length - correctCount} Incorrect
                </span>
                <span className="flex items-center gap-1.5 font-medium text-zinc-500">
                  Time: 06m 42s
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleBackToLanding}
              className="w-full px-6 py-3 bg-radial-[at_50%_0%] from-red-400 to-rose-600 hover:opacity-95 rounded-[100px] flex justify-center items-center gap-3 text-white text-base font-medium font-sans cursor-pointer shadow-xs transition-opacity"
            >
              Back to Pre / Post Test Page
            </button>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // LANDING VIEW (DEFAULT STUDENT PORTAL PAGE)
  // -------------------------------------------------------------
  return (
    <StudentPortalShell title="Pre / Post Test">
      <div className="w-full pr-6 py-6 inline-flex flex-col justify-start items-start gap-6 font-sans">
        {/* Header Card */}
        <div className="self-stretch p-5 bg-white rounded-3xl outline outline-1 outline-offset-[-1px] outline-rose-50 inline-flex justify-between items-center shadow-xs flex-wrap gap-4">
          <div className="w-full md:w-[671px] inline-flex flex-col justify-start items-start gap-1.5">
            <h1 className="self-stretch justify-start text-gray-600 text-3xl font-medium font-sans">
              Pre / Post Test
            </h1>
            <p className="self-stretch justify-start text-zinc-950/60 text-sm font-normal font-sans">
              This feature is used to measure the increase in participants&apos; understanding before and after the class. It also serves as evidence for HR as proof of training effectiveness.
            </p>
          </div>

          {/* Dynamic Session Switcher Pill */}
          <div className="flex items-center gap-2 bg-neutral-100 p-1.5 rounded-full outline outline-1 outline-rose-50">
            <button
              type="button"
              onClick={() => setSessionStage("session-1")}
              className={`px-3 py-1.5 rounded-full text-xs font-medium font-sans transition-all cursor-pointer ${
                sessionStage === "session-1"
                  ? "bg-white text-rose-600 shadow-xs font-semibold"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              Session 1 (Pre-Test)
            </button>
            <button
              type="button"
              onClick={() => setSessionStage("session-3")}
              className={`px-3 py-1.5 rounded-full text-xs font-medium font-sans transition-all cursor-pointer ${
                sessionStage === "session-3"
                  ? "bg-white text-rose-600 shadow-xs font-semibold"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              Session 3 (Post-Test)
            </button>
          </div>
        </div>

        {/* Main Card: Running Pre & Post Test */}
        <div className="self-stretch p-5 bg-white rounded-3xl outline outline-1 outline-offset-[-1px] outline-rose-50 flex flex-col justify-start items-start gap-3 shadow-xs">
          <div className="self-stretch inline-flex justify-center items-center gap-3">
            <LordIcon src="clipboard" size={20} colors="primary:#4b5563,secondary:#4b5563" />
            <div className="flex-1 justify-start text-gray-600 text-base font-medium font-sans">
              Running Pre & Post Test
            </div>
          </div>

          <div className="self-stretch p-3 bg-neutral-50 rounded-xl outline outline-1 outline-offset-[-1px] outline-rose-50 flex flex-col justify-center items-start gap-4">
            {/* Course info row */}
            <div className="self-stretch inline-flex justify-start items-center gap-3 flex-wrap">
              <div className="size-10 px-3 py-2.5 bg-radial-[at_50%_0%] from-red-400 to-orange-600 rounded-[100px] flex justify-center items-center gap-3 shrink-0">
                <LordIcon src="desktop-alt" size={20} colors="primary:#ffffff,secondary:#ffffff" />
              </div>
              <div className="flex-1 min-w-[200px] inline-flex flex-col justify-start items-start gap-0.5">
                <div className="self-stretch justify-start text-gray-600 text-base font-medium font-sans">
                  Power BI Fundamental - Environment Lab
                </div>
                <div className="self-stretch justify-start text-rose-600 text-sm font-normal font-sans">
                  Data Analytics
                </div>
              </div>
              <div className="px-3 py-1 bg-amber-300/10 rounded-[100px] outline outline-1 outline-offset-[-1px] outline-amber-300 flex justify-center items-center gap-2">
                <div className="size-1.5 bg-amber-400 rounded-full"></div>
                <div className="justify-start text-amber-500 text-xs font-medium font-sans">
                  Public Class
                </div>
              </div>
            </div>

            {/* Divider */}
            <div className="self-stretch h-px bg-zinc-950/20"></div>

            {/* Blue Alert Notice */}
            <div className="self-stretch px-3 py-2.5 bg-blue-500/20 rounded-3xl outline outline-1 outline-offset-[-1px] outline-blue-500 flex flex-col justify-center items-start gap-2">
              <div className="inline-flex justify-start items-center gap-1.5">
                <LordIcon src="info" size={20} colors="primary:#3b82f6,secondary:#3b82f6" />
                <div className="justify-start text-blue-500 text-sm font-medium font-sans">
                  Pre - Post Test
                </div>
              </div>
              <div className="self-stretch justify-start text-slate-900/60 text-sm font-normal font-sans">
                You can take a pre-test at the beginning of the session and a post-test at the end of the course.
              </div>
            </div>

            {/* 2 Score Cards */}
            <div className="self-stretch flex flex-col sm:flex-row justify-start items-stretch gap-4">
              {/* Pre-Test Score Card */}
              <div className="flex-1 p-4 bg-white rounded-3xl outline outline-1 outline-offset-[-1px] outline-rose-50 inline-flex flex-col justify-start items-start gap-1 shadow-2xs">
                <div className="px-3 py-1 bg-orange-400/10 rounded-[100px] outline outline-1 outline-offset-[-1px] outline-orange-400 inline-flex justify-center items-center gap-2">
                  <div className="justify-start text-orange-400 text-xs font-medium font-sans">
                    Pre-Test Score
                  </div>
                </div>
                <div className="self-stretch justify-start text-slate-900 text-3xl font-medium font-sans">
                  {preTestScore !== null ? preTestScore : "-"}
                </div>
                <div className="self-stretch justify-start text-zinc-950/60 text-xs font-normal font-sans">
                  {preTestScore !== null ? "Taken, 18 Aug 2026 08:40" : "Available before session #1"}
                </div>
              </div>

              {/* Post-Test Score Card */}
              <div className="flex-1 p-4 bg-white rounded-3xl outline outline-1 outline-offset-[-1px] outline-rose-50 inline-flex flex-col justify-start items-start gap-1 shadow-2xs">
                <div className="px-3 py-1 bg-blue-500/20 rounded-[100px] outline outline-1 outline-offset-[-1px] outline-blue-500 inline-flex justify-center items-center gap-2">
                  <div className="justify-start text-blue-500 text-xs font-medium font-sans">
                    Post-Test Score
                  </div>
                </div>
                <div className="self-stretch justify-start text-slate-900 text-3xl font-medium font-sans">
                  {postTestScore !== null ? postTestScore : "-"}
                </div>
                <div className="self-stretch justify-start text-zinc-950/60 text-xs font-normal font-sans">
                  {postTestScore !== null ? "Taken, 20 Aug 2026 15:45" : "Available after session #3"}
                </div>
              </div>
            </div>

            {/* Dynamic Button & Subtitle notice */}
            <div className="self-stretch flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pt-1">
              {sessionStage === "session-1" ? (
                <button
                  type="button"
                  onClick={() => handleStartFlow("PRE_TEST")}
                  className="px-4 py-2.5 bg-radial-[at_50%_0%] from-red-400 to-rose-600 hover:opacity-95 rounded-[100px] flex justify-center items-center gap-3 text-white text-base font-medium font-sans cursor-pointer shadow-xs transition-opacity"
                >
                  <span>Take Pre-Test</span>
                  <LordIcon src="chevron-right" size={20} colors="primary:#ffffff,secondary:#ffffff" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleStartFlow("POST_TEST")}
                  className="px-4 py-2.5 bg-radial-[at_50%_0%] from-red-400 to-rose-600 hover:opacity-95 rounded-[100px] flex justify-center items-center gap-3 text-white text-base font-medium font-sans cursor-pointer shadow-xs transition-opacity"
                >
                  <span>Take Post-Test</span>
                  <LordIcon src="chevron-right" size={20} colors="primary:#ffffff,secondary:#ffffff" />
                </button>
              )}

              <div className="justify-start">
                {sessionStage === "session-1" ? (
                  <p className="text-sm font-sans">
                    <span className="text-rose-600 font-normal">Pre-Test</span>
                    <span className="text-zinc-950/60 font-normal"> will close at 18 Aug 2026, 09:30 WIB</span>
                  </p>
                ) : (
                  <p className="text-sm font-sans">
                    <span className="text-rose-600 font-normal">Post-Test</span>
                    <span className="text-zinc-950/60 font-normal"> will be open at 20 Aug 2026, 15:00 WIB</span>
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </StudentPortalShell>
  );
}
