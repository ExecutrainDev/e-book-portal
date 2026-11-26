"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Bookmark, BookOpen, ChevronLeft, ChevronRight, Clock3, PartyPopper } from "lucide-react";
import { createApiClient } from "@mis/api-client";
import { ROLES } from "@mis/shared-types";
import { StudentPortalShell } from "@/components/student-portal-shell";
import { useStudentPortalAuth } from "@/providers/student-portal-auth-provider";

type Question = { id: string; prompt: string; choices: string[]; imageUrl: string | null };
type Test = { id: string; published: boolean; trainingId: string; courseName: string; classType: "Public" | "Private"; status: "DRAFT" | "SCHEDULED" | "ONGOING" | "COMPLETED" | "CANCELLED"; firstSessionAt: string | null; lastSessionAt: string | null; kind: "PRE_TEST" | "POST_TEST"; title: string; opensAt: string; closesAt: string; available: boolean; blockedByPreTest: boolean; submitted: boolean; score: number | null; questions: Question[] };
type Phase = "intro" | "taking" | "review" | "result";

const apiRequest = createApiClient(process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://api.localhost:4000");
const displayTime = (value: string) => new Date(value).toLocaleString("en-GB", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZoneName: "short" });
const testLabel = (test: Test) => test.kind === "PRE_TEST" ? "Pre-Test" : "Post-Test";

function TrainingTestCard({ group, onOpen }: { group: Test[]; onOpen: (test: Test) => void }) {
  const training = group[0];
  const now = Date.now();
  const preTest = group.find(test => test.kind === "PRE_TEST" && test.published);
  const postTest = group.find(test => test.kind === "POST_TEST" && test.published);
  const preWasMissed = Boolean(preTest && !preTest.submitted && now >= new Date(preTest.closesAt).getTime());
  const nextTest = preTest && !preTest.submitted && !preWasMissed
    ? preTest
    : postTest && !postTest.submitted ? postTest : undefined;
  const hasPublishedTests = group.some(test => test.published);
  const trainingState = training.status === "ONGOING" ? "Running" : training.status === "SCHEDULED" ? "Oncoming" : "Finished";

  return <article className="rounded-2xl border border-rose-100 bg-[#fff9fa] p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-300 pb-4">
      <div className="flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-full bg-orange-500 text-white"><BookOpen size={20} /></span><div><h3 className="font-medium text-gray-700">{training.courseName}</h3><p className="text-sm text-rose-600">{training.classType} Class</p></div></div>
      <div className="flex flex-wrap gap-2"><span className="rounded-full border border-amber-400 bg-amber-50 px-3 py-1 text-xs text-amber-600">●　{training.classType} Class</span><span className={`rounded-full px-3 py-1 text-xs ${training.status === "ONGOING" ? "bg-green-100 text-green-700" : training.status === "SCHEDULED" ? "bg-blue-50 text-blue-700" : "bg-gray-100 text-gray-600"}`}>{trainingState}</span></div>
    </div>
    <div className="mt-4 rounded-2xl border border-blue-300 bg-blue-50 p-3 text-sm text-blue-600"><span className="inline-flex items-center gap-2"><Clock3 size={16} />Pre / Post Test</span><p className="mt-1 text-xs leading-relaxed text-slate-500">Complete your pre-test before class and post-test after training during the scheduled test hours.</p></div>
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      {(["PRE_TEST", "POST_TEST"] as const).map(kind => {
        const test = group.find(item => item.kind === kind);
        if (!test || !test.published) return <div key={kind} className="rounded-2xl border border-dashed border-rose-100 bg-white/70 p-4 text-sm text-gray-400">{kind === "PRE_TEST" ? "Pre-Test" : "Post-Test"} not available</div>;
        const timing = test.blockedByPreTest ? "Complete Pre-Test before the Post-Test" : now < new Date(test.opensAt).getTime() ? `Available ${displayTime(test.opensAt)}` : now >= new Date(test.closesAt).getTime() ? "Test period ended" : "Available now";
        return <div key={test.id} className="rounded-2xl border border-rose-100 bg-white p-4">
          <span className={`rounded-full border px-3 py-1 text-xs ${kind === "PRE_TEST" ? "border-orange-300 text-orange-600" : "border-blue-300 text-blue-600"}`}>{testLabel(test)} Score</span>
          <p className="mt-3 text-2xl font-semibold text-rose-600">{test.submitted ? test.score ?? "—" : "—"}</p>
          <p className="mt-1 text-xs text-gray-500">{test.submitted ? "Submitted" : timing}</p>
        </div>;
      })}
    </div>
    <div className="mt-4 flex flex-wrap items-center gap-3">
      {nextTest ? <><button type="button" disabled={!nextTest.available} onClick={() => onOpen(nextTest)} className="rounded-full bg-gradient-to-r from-rose-600 to-rose-500 px-5 py-2.5 text-sm font-medium text-white disabled:bg-none disabled:bg-gray-200 disabled:text-gray-500">{nextTest.available ? `Take ${testLabel(nextTest)}` : nextTest.blockedByPreTest ? "Complete Pre-Test first" : now < new Date(nextTest.opensAt).getTime() ? "Not Open Yet" : "Test Closed"}<ChevronRight className="ml-2 inline" size={18} /></button><span className="text-xs text-gray-500">{testLabel(nextTest)} closes {displayTime(nextTest.closesAt)}</span></> : <p className={`text-sm font-medium ${hasPublishedTests ? "text-green-700" : "text-gray-500"}`}>{hasPublishedTests ? "All tests have been submitted." : "No Pre / Post Test is configured for this training."}</p>}
    </div>
  </article>;
}

export default function PrePostTestPage() {
  const router = useRouter();
  const { keycloak, activeRole } = useStudentPortalAuth();
  const [tests, setTests] = useState<Test[]>([]);
  const [activeTest, setActiveTest] = useState<Test | null>(null);
  const [phase, setPhase] = useState<Phase>("intro");
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [resultScore, setResultScore] = useState<number | null>(null);

  const load = useCallback(async () => {
    if (activeRole !== ROLES.STUDENT || !keycloak.token) return;
    setLoading(true); setError("");
    try {
      await keycloak.updateToken(30);
      const result = await apiRequest<{ items: Test[] }>("/api/v1/internal/assessments/me", keycloak.token!, ROLES.STUDENT);
      setTests(result.items);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load tests"); }
    finally { setLoading(false); }
  }, [activeRole, keycloak]);

  useEffect(() => {
    if (activeRole === ROLES.PIC) { router.replace("/dashboard"); return; }
    void load();
  }, [activeRole, load, router]);

  useEffect(() => {
    if (activeTest || !tests.length) return;
    const now = Date.now();
    const nextBoundary = tests.flatMap(test => [new Date(test.opensAt).getTime(), new Date(test.closesAt).getTime()])
      .filter(time => time > now)
      .sort((left, right) => left - right)[0];
    if (!nextBoundary) return;
    const timer = window.setTimeout(() => void load(), nextBoundary - now + 750);
    return () => window.clearTimeout(timer);
  }, [activeTest, load, tests]);

  const questions = activeTest?.questions ?? [];
  const currentQuestion = questions[questionIndex];
  const answeredCount = useMemo(() => questions.filter(question => Boolean(answers[question.id])).length, [answers, questions]);
  const testGroups = useMemo(() => {
    const groups = new Map<string, Test[]>();
    for (const test of tests) groups.set(test.trainingId, [...(groups.get(test.trainingId) ?? []), test]);
    return [...groups.values()].sort((left, right) => {
      const rank = (group: Test[]) => group[0].status === "ONGOING" ? 0 : group[0].status === "SCHEDULED" ? 1 : 2;
      const rankDifference = rank(left) - rank(right);
      if (rankDifference) return rankDifference;
      const leftStart = left[0].firstSessionAt ? new Date(left[0].firstSessionAt).getTime() : 0;
      const rightStart = right[0].firstSessionAt ? new Date(right[0].firstSessionAt).getTime() : 0;
      return rank(left) === 2 ? rightStart - leftStart : leftStart - rightStart;
    });
  }, [tests]);

  const openTest = (test: Test) => {
    setActiveTest(test);
    setAnswers({});
    setQuestionIndex(0);
    setResultScore(test.submitted ? test.score : null);
    setError("");
    setPhase(test.submitted ? "result" : "intro");
  };

  const backToList = () => {
    setActiveTest(null); setAnswers({}); setQuestionIndex(0); setResultScore(null); setError("");
    setPhase("intro");
    void load();
  };

  const submit = async () => {
    if (!activeTest || submitting || !keycloak.token) return;
    if (questions.some(question => !answers[question.id])) { setError("Answer every question before submitting."); setPhase("taking"); return; }
    setSubmitting(true); setError("");
    try {
      await keycloak.updateToken(30);
      const result = await apiRequest<{ submitted: boolean; score: number }>(`/api/v1/internal/assessments/me/${activeTest.id}/submission`, keycloak.token!, ROLES.STUDENT, { method: "POST", body: JSON.stringify({ answers }) });
      setResultScore(result.score);
      setPhase("result");
      void load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not submit test"); setPhase("review"); }
    finally { setSubmitting(false); }
  };

  if (activeTest && phase !== "intro") {
    const isResult = phase === "result";
    return <main className="min-h-screen bg-[#fff9fa] text-[#17143b]">
      <header className="relative flex h-[68px] items-center border border-rose-50 bg-white px-5 sm:px-12">
        <button type="button" onClick={backToList} className="inline-flex items-center gap-3 text-sm font-medium text-slate-700 hover:text-rose-600"><ChevronLeft aria-hidden="true" size={20} /><span>Back to Pre / Post Test Page</span></button>
        <Image src="/brand/ExecuTrain_logo.png" alt="ExecuTrain" width={165} height={52} priority className="absolute left-1/2 h-11 w-auto -translate-x-1/2 object-contain" />
      </header>
      <div className="mx-auto flex min-h-[calc(100vh-68px)] w-full max-w-[1040px] items-center justify-center px-4 py-8">
        {isResult ? <div className="grid w-full max-w-[760px] items-center gap-8 md:grid-cols-[1.6fr_0.8fr]">
          <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm sm:p-7">
            <h1 className="flex items-center gap-2 border-b border-gray-300 pb-4 text-xl font-semibold sm:text-2xl"><Bookmark aria-hidden="true" size={21} />You have finished your {testLabel(activeTest).toLowerCase()}!</h1>
            <div className="mt-4 rounded-2xl border border-rose-100 bg-[#fff9fa] p-4">
              <div className="flex items-center gap-3 border-b border-gray-300 pb-3"><span className="flex size-10 items-center justify-center rounded-full bg-orange-500 text-white"><BookOpen size={20} /></span><div><p className="font-medium text-slate-700">{activeTest.courseName}</p><p className="text-sm text-rose-600">{activeTest.title}</p></div></div>
              <div className="grid grid-cols-2 gap-y-3 py-4 text-sm"><span className="text-gray-500">Questions</span><span>{questions.length || "—"}</span><span className="text-gray-500">Type</span><span>Multiple Choice</span><span className="border-t border-gray-300 pt-3 text-gray-500">Your Score</span><span className="border-t border-gray-300 pt-3 font-semibold text-blue-500">{resultScore ?? activeTest.score ?? "—"} / 100</span></div>
              <button type="button" onClick={backToList} className="w-full rounded-full bg-gradient-to-r from-rose-600 to-rose-500 px-5 py-3 text-sm font-medium text-white">Close</button>
            </div>
          </section>
          <aside className="rounded-3xl bg-gradient-to-br from-rose-500 to-rose-700 p-7 text-white shadow-sm"><div className="mb-6 flex justify-center"><PartyPopper aria-hidden="true" size={88} strokeWidth={1.5} /></div><h2 className="text-2xl font-semibold">Test completed</h2><p className="mt-2 text-sm leading-relaxed">You completed the {testLabel(activeTest).toLowerCase()}.</p>{resultScore !== null && <p className="mt-3 text-sm">You scored <strong>{resultScore}</strong> out of 100 points.</p>}</aside>
        </div> : <section className="w-full rounded-3xl border border-gray-200 bg-white p-6 shadow-sm sm:p-7">
          <div className="flex items-center justify-between gap-4"><h1 className="text-xl font-semibold sm:text-2xl">Question {questionIndex + 1} / {questions.length}</h1><span className="text-sm text-gray-500">{answeredCount} answered</span></div>
          <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-gray-200"><div className="h-full rounded-full bg-rose-600 transition-all" style={{ width: `${questions.length ? ((questionIndex + 1) / questions.length) * 100 : 0}%` }} /></div>
          <div className="my-4 border-t border-gray-300" />
          {phase === "taking" && currentQuestion ? <div className="min-h-[320px]">
            <h2 className="text-lg font-medium leading-relaxed sm:text-2xl">{currentQuestion.prompt}</h2>
            <div className={`mt-6 grid gap-5 ${currentQuestion.imageUrl ? "md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]" : "grid-cols-1"}`}>
              {currentQuestion.imageUrl && <div className="flex min-h-48 items-center justify-center rounded-lg bg-white"><img src={currentQuestion.imageUrl} alt={`Illustration for question ${questionIndex + 1}`} className="max-h-64 max-w-full object-contain" /></div>}
              <div className="space-y-3">{currentQuestion.choices.map((choice, choiceIndex) => { const chosen = answers[currentQuestion.id] === choice; return <button key={`${currentQuestion.id}-${choiceIndex}`} type="button" aria-pressed={chosen} onClick={() => setAnswers(previous => ({ ...previous, [currentQuestion.id]: choice }))} className={`min-h-11 w-full rounded-full border px-5 py-3 text-left text-sm transition-colors ${chosen ? "border-rose-600 bg-rose-600 text-white" : "border-rose-100 bg-[#fff9fa] text-[#17143b] hover:border-rose-300"}`}>{choice}</button>; })}</div>
            </div>
          </div> : <div className="flex min-h-[320px] flex-col items-center justify-center text-center"><div className="text-7xl" aria-hidden="true">🏁</div><h2 className="mt-5 text-2xl font-semibold sm:text-3xl">You have answered all of the questions</h2><p className="mt-2 max-w-xl text-sm text-gray-500">You can go back to review your answers before submitting.</p><button type="button" disabled={submitting} onClick={() => void submit()} className="mt-7 rounded-full bg-gradient-to-r from-rose-600 to-rose-500 px-6 py-3 text-sm font-medium text-white disabled:opacity-60">{submitting ? "Submitting..." : "Submit my answer　→"}</button></div>}
          {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-600">{error}</p>}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-gray-300 pt-4">
            <button type="button" disabled={phase === "taking" && questionIndex === 0} onClick={() => { setPhase("taking"); setQuestionIndex(value => phase === "review" ? Math.max(0, questions.length - 1) : Math.max(0, value - 1)); }} className="inline-flex items-center gap-1 text-sm font-medium text-rose-600 disabled:opacity-40"><ChevronLeft size={18} />Previous</button>
            <nav aria-label="Question navigation" className="flex flex-wrap items-center justify-center gap-2">{questions.map((question, index) => { const current = index === questionIndex; const answered = Boolean(answers[question.id]); return <button key={question.id} type="button" aria-label={`Go to question ${index + 1}${answered ? ", answered" : ", unanswered"}`} aria-current={current ? "step" : undefined} onClick={() => { setQuestionIndex(index); setPhase("taking"); }} className={`flex size-8 items-center justify-center rounded-full text-sm ${current || answered ? "bg-rose-600 text-white" : "text-gray-400 hover:bg-rose-50"}`}>{index + 1}</button>; })}</nav>
            {phase === "taking" && questionIndex < questions.length - 1 ? <button type="button" onClick={() => setQuestionIndex(value => Math.min(questions.length - 1, value + 1))} className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-rose-600 to-rose-500 px-6 py-2.5 text-sm font-medium text-white">Next<ChevronRight size={18} /></button> : phase === "taking" ? <button type="button" onClick={() => setPhase("review")} className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-rose-600 to-rose-500 px-6 py-2.5 text-sm font-medium text-white">Review answers<ChevronRight size={18} /></button> : <span className="w-24" />}
          </div>
        </section>}
      </div>
    </main>;
  }

  return <StudentPortalShell title="Pre / Post Test">
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <div className="rounded-3xl border border-rose-50 bg-white p-6 shadow-sm"><h1 className="text-3xl font-medium text-gray-600">Pre / Post Test</h1><p className="mt-2 max-w-3xl text-sm text-zinc-600">This feature measures your understanding before and after class. Your answers and scores are recorded for your Trainer and PIC.</p></div>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-600">{error}</p>}
      <section className="rounded-3xl border border-rose-50 bg-white p-5 shadow-sm sm:p-6"><h2 className="mb-4 flex items-center gap-3 text-base font-medium text-gray-700"><Clock3 aria-hidden="true" size={19} /> Running Pre &amp; Post Test</h2>
        {loading ? <p role="status" className="text-sm text-zinc-500">Loading tests...</p> : testGroups.length ? <div className="grid gap-4">{testGroups.map(group => <TrainingTestCard key={group[0].trainingId} group={group} onOpen={openTest} />)}</div> : <p className="rounded-2xl bg-neutral-50 p-6 text-sm text-gray-600">No published pre-test or post-test is available for your Training.</p>}
      </section>
    </div>
    {activeTest && phase === "intro" && <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#fff9fa] px-4 py-8"><header className="absolute inset-x-0 top-0 flex h-[68px] items-center border border-rose-50 bg-white px-5 sm:px-12"><button type="button" onClick={backToList} className="inline-flex items-center gap-3 text-sm font-medium text-slate-700 hover:text-rose-600"><span aria-hidden="true" className="text-2xl leading-none">‹</span><span>Back to Pre / Post Test Page</span></button><Image src="/brand/ExecuTrain_logo.png" alt="ExecuTrain" width={165} height={52} priority className="absolute left-1/2 h-11 w-auto -translate-x-1/2 object-contain" /></header><div className="mt-12 grid w-full max-w-[760px] items-center gap-8 md:grid-cols-[1.6fr_0.8fr]"><section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm sm:p-7"><h1 className="border-b border-gray-300 pb-4 text-2xl font-semibold">♧ {testLabel(activeTest)}</h1><div className="mt-4 rounded-2xl border border-rose-100 bg-[#fff9fa] p-4"><div className="flex items-center gap-3 border-b border-gray-300 pb-3"><span className="flex size-10 items-center justify-center rounded-full bg-orange-500 text-xl text-white">▤</span><div><p className="font-medium text-slate-700">{activeTest.courseName}</p><p className="text-sm text-rose-600">{activeTest.title}</p></div></div><div className="grid grid-cols-2 gap-y-3 py-4 text-sm"><span className="text-gray-500">Questions</span><span>{activeTest.questions.length}</span><span className="text-gray-500">Type</span><span>Multiple Choice</span></div><button type="button" onClick={() => setPhase("taking")} className="w-full rounded-full bg-gradient-to-r from-rose-600 to-rose-500 px-5 py-3 text-sm font-medium text-white">Start My {testLabel(activeTest)}　→</button></div></section><aside className="rounded-3xl bg-gradient-to-br from-rose-500 to-rose-700 p-6 text-white shadow-sm"><div className="mb-5 text-center text-7xl" aria-hidden="true">📋</div><h2 className="text-2xl font-semibold">Course Test</h2><p className="mt-2 text-sm leading-relaxed">Assess your understanding by completing this test designed for your course.</p><p className="mt-4 border-t border-white/30 pt-4 text-xs">Available until {displayTime(activeTest.closesAt)}</p></aside></div></div>}
  </StudentPortalShell>;
}
