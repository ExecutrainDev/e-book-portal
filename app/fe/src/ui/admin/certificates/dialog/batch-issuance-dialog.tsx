"use client";
import { useEffect, useState } from "react";
import { Button } from "@mis/ui/button";
import { Dropdown } from "@mis/ui/dropdown";
import { IconButton } from "@mis/ui/icon-button";
import { Modal } from "@mis/ui/modal";
import { useApi } from "@/hooks/use-api";
import { CERTIFICATES_API, errorMessage, type TrainingOption, type CertificateTemplate, type TrainingEligibility } from "../types";

export function BatchIssuanceDialog({ trainings, templates, onClose, onGenerated }: {
  trainings: TrainingOption[]; templates: CertificateTemplate[]; onClose: () => void; onGenerated: (count: number) => void;
}) {
  const api = useApi();
  const [trainingId, setTrainingId] = useState("");
  const [templateId, setTemplateId] = useState(templates.length === 1 ? templates[0].id : "");
  const [detail, setDetail] = useState<TrainingEligibility | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true; setDetail(null); setError("");
    if (!trainingId) return;
    setLoading(true);
    api<TrainingEligibility>(`${CERTIFICATES_API}/trainings/${trainingId}`).then(value => { if (active) setDetail(value); }).catch(e => { if (active) setError(errorMessage(e)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [api, trainingId]);
  const eligible = detail?.participants.filter(p => p.eligible && !p.certificateId).length ?? 0;
  const submit = async () => {
    if (!detail?.ready || !eligible || !templateId || busy) return;
    setBusy(true); setError("");
    try { const result = await api<{ createdCount: number }>(`${CERTIFICATES_API}/generate`, { method: "POST", body: JSON.stringify({ trainingId, templateId }) }); onGenerated(result.createdCount); }
    catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  };
  return <Modal open onClose={() => { if (!busy) onClose(); }} className="w-full max-w-lg p-5">
    <div className="flex max-h-[85vh] flex-col gap-6 overflow-y-auto">
      <header className="flex items-start justify-between"><h2 className="text-2xl font-medium text-gray-600">Generate Certificate</h2><IconButton label="Close" icon="cross" onClick={onClose} disabled={busy} /></header>
      <Dropdown label="Pick a Finished Training" placeholder="Pick a Training" value={trainingId} onChange={setTrainingId} options={trainings.map(t => ({ value: t.id, label: `${t.classCode} / ${t.year} | ${t.courseName}` }))} searchable disabled={busy} />
      {!trainings.length && <p className="text-sm text-zinc-500">No completed Training is available.</p>}
      <Dropdown label="Certificate Template" placeholder="Pick a Template" value={templateId} onChange={setTemplateId} options={templates.map(t => ({ value: t.id, label: t.name }))} disabled={busy} />
      {!templates.length && <p className="text-sm text-zinc-500">Save a template in the Template tab first.</p>}
      {loading && <p role="status">Checking eligibility...</p>}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {detail && <>
        <div className="rounded-2xl border border-blue-500 bg-blue-50 p-3 text-sm text-slate-600">
          <p className="font-medium text-blue-600">Generate Batch Certificate</p>
          <p>{eligible} of {detail.participants.length} participants are eligible for a new certificate.</p>
          <p>Required: all RF batches completed, at least 50% session attendance, and every pre-test and post-test submitted.</p>
        </div>
        {!detail.ready && <div role="status" className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-800">
          <p>Wait until all batches of {detail.requestFormNumber} are fully allocated and completed.</p>
          {detail.batches.map(b => <p key={b.id}>{b.classCode} / {b.year}: {b.status}</p>)}
        </div>}
        <ul className="divide-y divide-rose-50 text-sm">{detail.participants.map(p => <li key={p.id} className="py-2">
          <p className="font-medium text-gray-600">{p.name}{p.certificateId ? " — Already issued" : p.eligible ? " — Eligible" : " — Not eligible"}</p>
          {!p.certificateId && <><p className="text-zinc-500">Attendance {p.attendanceCount}/{p.sessionCount}; tests {p.submittedCount}/{p.assessmentCount}</p>{p.reasons.map(reason => <p className="text-zinc-500" key={reason}>{reason}</p>)}</>}
        </li>)}</ul>
      </>}
      <footer className="flex justify-end gap-3"><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => void submit()} disabled={busy || loading || !detail?.ready || !eligible || !templateId}>{busy ? "Generating..." : "Generate Certificate"}</Button></footer>
    </div>
  </Modal>;
}
