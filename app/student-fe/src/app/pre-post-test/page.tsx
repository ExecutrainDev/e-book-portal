"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@mis/ui/button";
import { Badge } from "@mis/ui/badge";
import { EmptyState } from "@mis/ui/empty-state";
import { RadioGroup } from "@mis/ui/radio-group";
import { StudentPortalShell } from "@/components/student-portal-shell";
import { useStudentPortalAuth } from "@/providers/student-portal-auth-provider";
import { createApiClient } from "@mis/api-client";

const request = createApiClient(process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://api.localhost:4000");
type Item = { id: string; trainingId: string; classCode: string; year: number; courseName: string; status: string; kind: "PRE_TEST" | "POST_TEST"; title: string; questions: { id: string; prompt: string; choices: string[] }[]; submitted: boolean };

export default function PrePostTestPage() {
  const { keycloak, activeRole } = useStudentPortalAuth();
  const [items, setItems] = useState<Item[]>([]); const [selectedId, setSelectedId] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({}); const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false); const [error, setError] = useState("");
  const load = useCallback(async () => {
    if (!activeRole) return;
    try { await keycloak.updateToken(30); const result = await request<{ items: Item[] }>("/api/v1/internal/assessments/me", keycloak.token!, activeRole); setItems(result.items); setError(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load tests"); }
    finally { setLoading(false); }
  }, [activeRole, keycloak]);
  useEffect(() => { void load(); }, [load]);
  const selected = useMemo(() => items.find(item => item.id === selectedId) ?? null, [items, selectedId]);
  const submit = async () => {
    if (!selected || !activeRole || submitting || selected.questions.some(q => !answers[q.id])) return;
    setSubmitting(true); setError("");
    try {
      await keycloak.updateToken(30);
      await request(`/api/v1/internal/assessments/me/${selected.id}/submission`, keycloak.token!, activeRole, { method: "POST", body: JSON.stringify({ answers }) });
      setAnswers({}); setSelectedId(""); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not submit the test"); }
    finally { setSubmitting(false); }
  };
  const pending = items.filter(item => !item.submitted);
  return <StudentPortalShell title="Pre / Post Test">
    <div className="flex flex-col gap-6">
      <header className="rounded-3xl border border-rose-50 bg-white p-5"><h1 className="text-3xl font-medium text-gray-600">Pre / Post Test</h1><p className="mt-2 text-sm text-zinc-500">Complete each test for your Training. Submissions are final.</p></header>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-600">{error}</p>}
      {loading ? <p role="status">Loading your tests...</p> : !items.length ? <EmptyState icon="clipboard-list" description="No tests are assigned to your Training yet." /> : <div className="grid gap-5 lg:grid-cols-[minmax(240px,1fr)_2fr]">
        <section className="rounded-3xl border border-rose-50 bg-white p-4"><h2 className="mb-3 font-medium text-gray-600">Your Tests</h2>{items.map(item => <button key={item.id} type="button" onClick={() => { setSelectedId(item.id); setAnswers({}); }} className={`mb-2 w-full rounded-xl border p-3 text-left ${item.id === selectedId ? "border-rose-600 bg-rose-50" : "border-gray-200"}`}>
          <span className="flex items-center justify-between gap-2"><span className="font-medium text-gray-700">{item.kind === "PRE_TEST" ? "Pre-Test" : "Post-Test"}</span><Badge variant={item.submitted ? "success" : "neutral"}>{item.submitted ? "Submitted" : "Pending"}</Badge></span><span className="mt-1 block text-xs text-zinc-500">{item.classCode} / {item.year} · {item.courseName}</span>
        </button>)}</section>
        <section className="rounded-3xl border border-rose-50 bg-white p-5">
          {selected ? <div className="flex flex-col gap-5"><div><Badge variant="neutral">{selected.kind === "PRE_TEST" ? "Pre-Test" : "Post-Test"}</Badge><h2 className="mt-2 text-2xl font-medium text-gray-600">{selected.title}</h2><p className="text-sm text-zinc-500">{selected.classCode} / {selected.year} · {selected.courseName}</p></div>
            {selected.submitted ? <p className="rounded-xl bg-green-50 p-4 text-sm text-green-700">This test has been submitted.</p> : <>
              {selected.questions.map((question, index) => <RadioGroup key={question.id} legend={`${index + 1}. ${question.prompt}`} value={answers[question.id] ?? ""} onValueChange={value => setAnswers(previous => ({ ...previous, [question.id]: value }))} options={question.choices.map((choice, choiceIndex) => ({ value: choice, label: choice }))} required />)}
              <Button onClick={() => void submit()} disabled={submitting || selected.questions.some(q => !answers[q.id])}>{submitting ? "Submitting..." : "Submit Test"}</Button>
            </>}
          </div> : <EmptyState size="sm" icon="clipboard-list" description={`${pending.length} test(s) need to be completed. Select a test to begin.`} />}
        </section>
      </div>}
    </div>
  </StudentPortalShell>;
}
