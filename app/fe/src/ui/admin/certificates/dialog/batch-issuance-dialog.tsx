"use client";
import { useEffect, useState } from "react";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { Dropdown } from "@mis/ui/dropdown";
import { IconButton } from "@mis/ui/icon-button";
import { InfoBox } from "@mis/ui/info-box";
import { Input } from "@mis/ui/input";
import { LordIcon } from "@mis/ui/lord-icon";
import { Modal } from "@mis/ui/modal";
import { useApi } from "@/hooks/use-api";
import { buildPreviewVerificationPath, CertificatePreview, formatPreviewSerial } from "../certificate-preview";
import { CERTIFICATES_API, errorMessage, type TrainingOption, type CertificateTemplate, type CourseAlias, type TrainingEligibility } from "../types";

export function BatchIssuanceDialog({ trainings, templates, aliases = [], onClose, onGenerated }: {
  trainings: TrainingOption[]; templates: CertificateTemplate[]; aliases?: CourseAlias[]; onClose: () => void; onGenerated: (count: number) => void;
}) {
  const api = useApi();
  const [trainingId, setTrainingId] = useState("");
  const [trainingLocation, setTrainingLocation] = useState("");
  const [detail, setDetail] = useState<TrainingEligibility | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true; setDetail(null); setError(""); setPreviewing(false);
    if (!trainingId) return;
    setLoading(true);
    api<TrainingEligibility>(`${CERTIFICATES_API}/trainings/${trainingId}`).then(value => {
      if (!active) return;
      setDetail(value);
      setTrainingLocation(value.training.trainingType === "INHOUSE" ? "" : "Jakarta");
    }).catch(e => { if (active) setError(errorMessage(e)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [api, trainingId]);
  const eligibleParticipants = detail?.participants.filter(p => p.eligible && !p.certificateId) ?? [];
  const eligible = eligibleParticipants.length;
  const selectedDesign = detail?.training.productType === "C" ? "MICROSOFT" : "EXECUTRAIN";
  const isInHouse = detail?.training.trainingType === "INHOUSE";
  const locationMissing = Boolean(isInHouse && !trainingLocation.trim());
  const selectedTemplate = templates.find(t => t.designKey === selectedDesign);
  const selectedTemplateName = selectedDesign === "MICROSOFT" ? "Microsoft Certificate of Achievement" : "ExecuTrain";
  const selectedTraining = trainings.find(t => t.id === trainingId);
  const sampleParticipant = eligibleParticipants[0] ?? detail?.participants[0];
  const hybridModesMissing = detail?.training.classFormat === "HYBRID" && detail.participants.some(p => !p.deliveryMode);
  const sampleClassPrefix = detail?.training.classFormat === "HYBRID" ? (sampleParticipant?.deliveryMode === "ONLINE" ? "30" : "50") : detail?.training.classPrefix;
  const printedCourseName = aliases.find(a => a.trainingId === trainingId)?.aliasName ?? detail?.training.courseName ?? selectedTraining?.courseName ?? "";
  const trainingDateLabel = detail?.trainingDateLabel ?? "Training dates unavailable";
  const hasAvailableTraining = trainings.some(t => (!t.status || t.status === "COMPLETED") && !t.allCertificatesIssued);

  const submit = async () => {
    if (!detail?.ready || !eligible || !selectedTemplate?.signee || locationMissing || busy || hybridModesMissing) return;
    setBusy(true); setError("");
    try { const result = await api<{ createdCount: number }>(`${CERTIFICATES_API}/generate`, { method: "POST", body: JSON.stringify({ trainingId, trainingLocation: trainingLocation.trim() }) }); onGenerated(result.createdCount); }
    catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  };

  if (previewing && detail && selectedTemplate) {
    return <Modal open onClose={() => { if (!busy) onClose(); }} className="!w-fit max-w-[calc(100vw-2rem)] p-5">
      <div className="flex max-h-[88vh] w-full flex-col gap-5 overflow-y-auto sm:w-[600px]">
        <header className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-2xl font-medium text-gray-600">Preview Certificate</h2>
            <p className="text-xs text-zinc-500">
              Sample preview for <span className="font-medium text-gray-700">{sampleParticipant?.name ?? "Participant"}</span>.
            </p>
            {hybridModesMissing && <p className="text-xs text-amber-700">Set Online/Offline for every Hybrid participant in Manage Participant before preview or issuance.</p>}
          </div>
          <IconButton label="Close" icon="cross" onClick={onClose} disabled={busy} />
        </header>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <CertificatePreview
          designKey={selectedTemplate.designKey}
          serialFormat={selectedTemplate.serialFormat}
          classPrefix={sampleClassPrefix}
          productType={detail.training.productType}
          signee={selectedTemplate.signee}
          signeeRole={selectedTemplate.signeeRole}
          signatureImage={selectedTemplate.signatureImage}
          participantName={sampleParticipant?.name}
          companyName={sampleParticipant?.accountName || "Public Participant"}
          courseName={printedCourseName}
          issuedDateLabel={trainingDateLabel}
          trainingLocation={trainingLocation}
        />
        <footer className="flex justify-end gap-3">
          <Button variant="ghost" onClick={() => setPreviewing(false)} disabled={busy}>Back</Button>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() =>
              window.open(
                buildPreviewVerificationPath({
                  serial: formatPreviewSerial(selectedTemplate.serialFormat, sampleClassPrefix, detail.training.productType),
                  name: sampleParticipant?.name,
                  company: sampleParticipant?.accountName || "Public Participant",
                  course: printedCourseName,
                  date: trainingDateLabel,
                  location: trainingLocation,
                }),
                "_blank",
                "noopener,noreferrer",
              )
            }
          >
            Preview Portal
          </Button>
          <Button onClick={() => void submit()} disabled={busy}>{busy ? "Generating..." : "Confirm Generate"}</Button>
        </footer>
      </div>
    </Modal>;
  }

  const showSideModal = Boolean(trainingId && (loading || detail));

  return <Modal
    open
    onClose={() => { if (!busy) onClose(); }}
    className={showSideModal ? "max-w-5xl !border-0 !bg-transparent !p-0 shadow-none" : "w-full max-w-lg p-5"}
  >
    <div className={showSideModal ? "flex flex-col items-start justify-center gap-4 lg:flex-row" : "w-full"}>
      {/* Main Modal */}
      <div className={showSideModal ? "flex max-h-[85vh] w-full flex-col gap-5 overflow-y-auto rounded-3xl border border-rose-50 bg-white p-5 shadow-xl lg:w-[480px] shrink-0" : "flex max-h-[85vh] flex-col gap-5 overflow-y-auto"}>
        <header className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-medium text-gray-600">Generate Certificate</h2>
            {detail && (
              <Badge variant={detail.training.status === "COMPLETED" ? "success" : "warning"} showDot>
                {detail.training.status === "COMPLETED" ? "Finished" : detail.training.status}
              </Badge>
            )}
          </div>
          <IconButton label="Close" icon="cross" onClick={onClose} disabled={busy} />
        </header>
        <Dropdown
          label="Pick a Finished Training"
          placeholder="Pick a Training"
          value={trainingId}
          onChange={setTrainingId}
          options={trainings.filter(t => !t.allCertificatesIssued).map(t => {
            const isFinished = !t.status || t.status === "COMPLETED";
            return {
              value: t.id,
              label: `${t.classCode} / ${t.year} | ${t.courseName}`,
              disabled: !isFinished,
              description: isFinished ? "Finished — Ready for certificate issuance" : `${t.status} — Not finished yet`,
            };
          })}
          searchable
          disabled={busy}
        />
        {!hasAvailableTraining && <p className="text-sm text-zinc-500">No Training is available for certificate issuance. Certificates may already be issued for all participants.</p>}
        {detail && <Input
          label="Training Location"
          placeholder={isInHouse ? "Enter training location" : "Jakarta"}
          value={trainingLocation}
          onChange={event => setTrainingLocation(event.target.value)}
          maxLength={150}
          required={Boolean(isInHouse)}
          disabled={busy}
        />}
        {locationMissing && <p role="alert" className="-mt-3 text-xs text-red-600">Training location is required for In-House training.</p>}
        {detail && <InfoBox title="Certificate Template">
          <p>Product type {detail.training.productType ?? "A"} uses <strong>{selectedTemplateName}</strong> automatically.</p>
        </InfoBox>}
        {detail && !selectedTemplate?.signee && <p role="status" className="text-sm text-amber-700">Configure the signee and signature for {selectedTemplateName} in the Template tab first.</p>}
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {detail && <>
          <InfoBox title="Generate Batch Certificate">
            <p>{eligible} of {detail.participants.length} participants are eligible for a new certificate.</p>
            <p>Required: all RF batches completed, at least 75% session attendance, and student evaluation submitted.</p>
          </InfoBox>
          {hybridModesMissing && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Set Online/Offline for every Hybrid participant in Manage Participant before generating certificates.</p>}
          {!detail.ready && <div role="status" className="flex flex-col gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            <p className="font-medium">Wait until all batches of {detail.requestFormNumber} are fully allocated and completed.</p>
            <ul className="flex flex-col gap-1.5">
              {detail.batches.map(b => (
                <li key={b.id} className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-white/90 px-3 py-2 text-xs text-gray-700 outline outline-1 outline-offset-[-1px] outline-amber-200/80">
                  <div className="flex items-center gap-2 min-w-0">
                    <LordIcon src="bookmark" size={16} colors="primary:#de1641,secondary:#de1641" />
                    <span className="font-medium truncate">{b.classCode} / {b.year}</span>
                  </div>
                  <Badge variant={b.status === "COMPLETED" ? "success" : b.status === "ONGOING" ? "warning" : "neutral"} showDot>
                    {b.status === "COMPLETED" ? "Finished" : b.status}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>}
        </>}
        <footer className="flex justify-end gap-3"><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={() => setPreviewing(true)} disabled={busy || loading || !detail?.ready || !eligible || !selectedTemplate?.signee || locationMissing || Boolean(hybridModesMissing)}>Generate Certificate</Button></footer>
      </div>

      {/* Floating Right Side Modal for Participant Eligibility Details */}
      {showSideModal && (
        <aside className="flex max-h-[85vh] w-full flex-col gap-4 rounded-3xl border border-rose-50 bg-white p-5 shadow-xl lg:w-[440px] shrink-0">
          <header className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-medium text-gray-600">Participant Eligibility</h3>
            {detail && (
              <Badge variant={eligible > 0 ? "success" : "danger"} showDot>
                {eligible} / {detail.participants.length} Eligible
              </Badge>
            )}
          </header>
          {loading ? (
            <p role="status" className="py-8 text-center text-sm text-zinc-500">Checking participant eligibility…</p>
          ) : detail ? (
            <ul className="max-h-[62vh] divide-y divide-rose-50 overflow-y-auto pr-1 text-sm">
              {detail.participants.map(p => (
                <li key={p.id} className="flex flex-col gap-1.5 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-gray-700 truncate">{p.name}</span>
                    <Badge
                      variant={p.certificateId ? "info" : p.eligible ? "success" : "danger"}
                      showDot
                    >
                      {p.certificateId ? "Already Issued" : p.eligible ? "Eligible" : "Not Eligible"}
                    </Badge>
                  </div>
                  {!p.certificateId && (
                    <div className="flex flex-col gap-0.5 text-xs text-zinc-500">
                      <span>Attendance {p.attendanceCount}/{p.sessionCount} · Tests {p.submittedCount}/{p.assessmentCount}</span>
                      <span>Student evaluation {p.evaluationSubmitted ? "submitted" : "not submitted"}</span>
                      {p.reasons.map(reason => (
                        <span key={reason} className="text-rose-600/80">{reason}</span>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ) : null}
        </aside>
      )}
    </div>
  </Modal>;
}
