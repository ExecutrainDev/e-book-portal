"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createApiClient } from "@mis/api-client";
import { ROLES } from "@mis/shared-types";
import { StudentPortalShell } from "@/components/student-portal-shell";
import { useStudentPortalAuth } from "@/providers/student-portal-auth-provider";

type Question = { id: string; prompt: string; choices: string[]; imageUrl: string | null };
type Test = { id: string; trainingId: string; courseName: string; kind: "PRE_TEST" | "POST_TEST"; title: string; opensAt: string; closesAt: string; available: boolean; submitted: boolean; score: number | null; questions: Question[] };
const apiRequest = createApiClient(process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://api.localhost:4000");
const displayTime = (value: string) => new Date(value).toLocaleString("en-GB", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZoneName: "short" });

export default function PrePostTestPage() {
  const router = useRouter();
  const { keycloak, activeRole } = useStudentPortalAuth();
  const [tests, setTests] = useState<Test[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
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

  const selected = tests.find(item => item.id === selectedId);
  const submit = async () => {
    if (!selected || submitting || !keycloak.token) return;
    if (selected.questions.some(question => !answers[question.id])) { setError("Answer every question before submitting."); return; }
    setSubmitting(true); setError("");
    try {
      await keycloak.updateToken(30);
      const result = await apiRequest<{ submitted: boolean; score: number }>(`/api/v1/internal/assessments/me/${selected.id}/submission`, keycloak.token!, ROLES.STUDENT, { method: "POST", body: JSON.stringify({ answers }) });
      setResultScore(result.score);
      setSelectedId(null); setAnswers({});
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not submit test"); }
    finally { setSubmitting(false); }
  };

  return <StudentPortalShell title="Pre / Post Test">
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 rounded-3xl bg-white p-6 shadow-sm">
      <div><h1 className="text-3xl font-medium text-gray-600">Pre / Post Test</h1><p className="mt-2 text-sm text-zinc-600">Tests appear here when your Trainer publishes them for a Training you attend.</p></div>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-600">{error}</p>}
      {resultScore !== null && <p role="status" className="rounded-xl bg-green-50 p-3 text-sm text-green-700">Test submitted. Your score: {resultScore}/100.</p>}
      {loading ? <p role="status" className="text-sm text-zinc-500">Loading tests...</p> : selected ? <>
        <div className="flex items-center justify-between"><div><h2 className="text-xl font-medium text-gray-700">{selected.title}</h2><p className="text-sm text-zinc-500">{selected.courseName} · Closes {displayTime(selected.closesAt)}</p></div><button type="button" className="text-sm text-rose-600" onClick={() => { setSelectedId(null); setAnswers({}); setError(""); }}>Back to tests</button></div>
        {selected.questions.map((question, index) => <fieldset key={question.id} className="space-y-3 border-t border-rose-50 py-5"><legend className="font-medium text-gray-700">{index + 1}. {question.prompt}</legend>{question.imageUrl && <img src={question.imageUrl} alt={`Image for question ${index + 1}`} className="max-h-72 max-w-full rounded-xl object-contain" />}{question.choices.map((choice, choiceIndex) => <label key={`${question.id}-${choiceIndex}`} className="flex cursor-pointer items-center gap-3 rounded-xl border border-rose-50 p-3 text-sm text-gray-700"><input type="radio" name={question.id} value={choice} checked={answers[question.id] === choice} onChange={() => setAnswers(previous => ({ ...previous, [question.id]: choice }))} />{choice}</label>)}</fieldset>)}
        <button type="button" disabled={submitting} onClick={() => void submit()} className="self-end rounded-full bg-rose-600 px-6 py-3 text-sm font-medium text-white disabled:opacity-50">{submitting ? "Submitting..." : "Submit Test"}</button>
      </> : tests.length ? <div className="grid gap-4">{tests.map(test => <section key={test.id} className="rounded-2xl border border-rose-50 p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-medium text-gray-700">{test.kind === "PRE_TEST" ? "Pre-Test" : "Post-Test"}: {test.title}</h2><p className="text-sm text-zinc-600">{test.courseName}</p><p className="mt-2 text-xs text-zinc-500">{displayTime(test.opensAt)} – {displayTime(test.closesAt)}</p></div><div className="text-right">{test.submitted ? <p className="text-sm font-medium text-green-700">Submitted · {test.score ?? "Pending"}/100</p> : <button type="button" disabled={!test.available} onClick={() => { setSelectedId(test.id); setAnswers({}); setResultScore(null); setError(""); }} className="rounded-full bg-rose-600 px-5 py-2 text-sm font-medium text-white disabled:bg-zinc-200 disabled:text-zinc-500">{test.available ? "Start Test" : Date.now() < new Date(test.opensAt).getTime() ? "Not Open Yet" : "Closed"}</button>}</div></div></section>)}</div> : <p className="rounded-2xl bg-neutral-50 p-6 text-sm text-gray-600">No published pre-test or post-test is available for your Training.</p>}
    </div>
  </StudentPortalShell>;

}
