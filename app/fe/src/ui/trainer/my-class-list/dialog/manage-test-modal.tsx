"use client";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@mis/ui/button";
import { IconButton } from "@mis/ui/icon-button";
import { Input } from "@mis/ui/input";
import { Modal } from "@mis/ui/modal";
import { Textarea } from "@mis/ui/textarea";
import { useApi } from "@/hooks/use-api";

type QuestionItem = { id: string; prompt: string; choices: string[] };
type Assessment = { id: string | null; kind: "PRE_TEST" | "POST_TEST"; title: string; questions: QuestionItem[] };
const newQuestion = (): QuestionItem => ({ id: crypto.randomUUID(), prompt: "", choices: ["", ""] });
const emptyAssessments = (): Assessment[] => [
  { id: null, kind: "PRE_TEST", title: "Pre-Test", questions: [newQuestion()] },
  { id: null, kind: "POST_TEST", title: "Post-Test", questions: [newQuestion()] },
];

export function ManageTestModal({ open, trainingId, onClose }: { open: boolean; trainingId: string | undefined; onClose: () => void }) {
  const api = useApi();
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [active, setActive] = useState<"PRE_TEST" | "POST_TEST">("PRE_TEST");
  const [loading, setLoading] = useState(false); const [saving, setSaving] = useState(false); const [error, setError] = useState("");
  const load = useCallback(async () => {
    if (!trainingId) return;
    setLoading(true); setError("");
    try {
      const result = await api<{ assessments: Assessment[] }>(`/api/v1/internal/assessments/trainings/${trainingId}`);
      const normalized = (result.assessments || []).map(a => ({
        ...a,
        questions: a.questions && a.questions.length > 0 ? a.questions : [newQuestion()],
      }));
      setAssessments(normalized.length ? normalized : emptyAssessments());
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load test questions"); }
    finally { setLoading(false); }
  }, [api, trainingId]);
  useEffect(() => { if (open) void load(); }, [open, load]);
  if (!open) return null;
  const current = assessments.find(a => a.kind === active) ?? emptyAssessments()[active === "PRE_TEST" ? 0 : 1];
  const update = (kind: Assessment["kind"], fn: (value: Assessment) => Assessment) => setAssessments(previous => previous.map(item => item.kind === kind ? fn(item) : item));
  const save = async () => {
    if (!trainingId || saving) return;
    if (assessments.some(a => !a.title.trim() || !a.questions.length || a.questions.some(q => !q.prompt.trim() || q.choices.length < 2 || q.choices.some(c => !c.trim())))) {
      setError("Each test needs a title, at least one question and two complete answer choices per question."); return;
    }
    setSaving(true); setError("");
    try {
      const result = await api<{ assessments: Assessment[] }>(`/api/v1/internal/assessments/trainings/${trainingId}`, { method: "PUT", body: JSON.stringify({ assessments }) });
      setAssessments(result.assessments); onClose();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save tests"); }
    finally { setSaving(false); }
  };
  return <Modal open onClose={() => { if (!saving) onClose(); }} className="max-h-[90vh] w-full max-w-[902px] overflow-y-auto p-5">
    <div className="flex flex-col gap-5">
      <header className="flex items-start justify-between"><div><h2 className="text-2xl font-medium text-gray-600">Manage Pre / Post Test</h2><p className="text-sm text-zinc-500">Students submit each test from their Student Portal. Submitted tests cannot be edited.</p></div><IconButton label="Close" icon="cross" onClick={onClose} disabled={saving} /></header>
      <div className="flex gap-2">{(["PRE_TEST", "POST_TEST"] as const).map(kind => <Button key={kind} variant={active === kind ? "primary" : "ghost"} onClick={() => setActive(kind)}>{kind === "PRE_TEST" ? "Pre-Test" : "Post-Test"}</Button>)}</div>
      {loading ? <p role="status">Loading tests...</p> : <>
        {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-600">{error}</p>}
        <Input label="Test Title" value={current.title} onChange={e => update(active, a => ({ ...a, title: e.target.value }))} maxLength={255} disabled={saving} />
        {current.questions.map((question, qIndex) => <section key={question.id} className="flex flex-col gap-3 border-b border-rose-50 pb-5">
          <div className="flex items-start justify-between gap-3"><h3 className="font-medium text-gray-600">Question {qIndex + 1}</h3>{current.questions.length > 1 && <IconButton label="Delete Question" icon="trash" size="sm" onClick={() => update(active, a => ({ ...a, questions: a.questions.filter(q => q.id !== question.id) }))} disabled={saving} />}</div>
          <Textarea label="Question" value={question.prompt} onChange={e => update(active, a => ({ ...a, questions: a.questions.map(q => q.id === question.id ? { ...q, prompt: e.target.value } : q) }))} maxLength={1000} disabled={saving} />
          {question.choices.map((choice, index) => <div className="flex items-center gap-2" key={`${question.id}-${index}`}><Input label={`Answer choice ${index + 1}`} value={choice} onChange={e => update(active, a => ({ ...a, questions: a.questions.map(q => q.id === question.id ? { ...q, choices: q.choices.map((item, i) => i === index ? e.target.value : item) } : q) }))} maxLength={500} disabled={saving} />{question.choices.length > 2 && <IconButton label="Remove answer choice" icon="trash" size="sm" onClick={() => update(active, a => ({ ...a, questions: a.questions.map(q => q.id === question.id ? { ...q, choices: q.choices.filter((_, i) => i !== index) } : q) }))} disabled={saving} />}</div>)}
          {question.choices.length < 8 && <Button variant="ghost" onClick={() => update(active, a => ({ ...a, questions: a.questions.map(q => q.id === question.id ? { ...q, choices: [...q.choices, ""] } : q) }))} disabled={saving}>Add Answer Choice</Button>}
        </section>)}
        {current.questions.length < 50 && <Button variant="ghost" onClick={() => update(active, a => ({ ...a, questions: [...a.questions, newQuestion()] }))} disabled={saving}>Add Question</Button>}
        <footer className="flex justify-end gap-3"><Button variant="ghost" onClick={onClose} disabled={saving}>Cancel</Button><Button onClick={() => void save()} disabled={saving || loading || Boolean(error && !assessments.length)}>{saving ? "Saving..." : "Save Tests"}</Button></footer>
      </>}
    </div>
  </Modal>;
}
