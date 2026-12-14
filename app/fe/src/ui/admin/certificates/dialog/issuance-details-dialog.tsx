"use client";
import { useEffect, useState } from "react";
import { Button } from "@mis/ui/button";
import { Dropdown } from "@mis/ui/dropdown";
import { IconButton } from "@mis/ui/icon-button";
import { LordIcon } from "@mis/ui/lord-icon";
import { Modal } from "@mis/ui/modal";
import { useApi } from "@/hooks/use-api";
import { CERTIFICATES_API, errorMessage, type IssuedCertificateRecord, type TrainingEligibility } from "../types";
import { buildPreviewVerificationPath } from "../certificate-preview";

export function IssuanceDetailsDialog({ issuance, onClose }: { issuance: IssuedCertificateRecord; onClose: () => void }) {
  const api = useApi();
  const [detail, setDetail] = useState<TrainingEligibility | null>(null);
  const [account, setAccount] = useState("ALL");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ url: string; fileName: string; name: string; certificateId: string; serialNumber?: string } | null>(null);
  useEffect(() => {
    let active = true;
    api<TrainingEligibility>(`${CERTIFICATES_API}/trainings/${issuance.id}`).then(value => { if (active) setDetail(value); }).catch(e => { if (active) setError(errorMessage(e)); });
    return () => { active = false; };
  }, [api, issuance.id]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);
  useEffect(() => { const escape = (event: KeyboardEvent) => { if (event.key === "Escape" && !preview) onClose(); }; window.addEventListener("keydown", escape); return () => window.removeEventListener("keydown", escape); }, [onClose, preview]);
  const view = async (certificateId: string, name: string, serialNumber?: string) => {
    setBusy(true); setError("");
    try {
      const doc = await api<{ contentBase64: string; fileName: string }>(`${CERTIFICATES_API}/${certificateId}/document`);
      const bytes = Uint8Array.from(atob(doc.contentBase64), c => c.charCodeAt(0));
      setPreview({ url: URL.createObjectURL(new Blob([bytes], { type: "application/pdf" })), fileName: doc.fileName, name, certificateId, serialNumber });
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  };
  const downloadHardcopy = async () => {
    if (!preview) return;
    setBusy(true); setError("");
    try {
      const doc = await api<{ contentBase64: string; fileName: string }>(`${CERTIFICATES_API}/${preview.certificateId}/hardcopy-document`);
      const bytes = Uint8Array.from(atob(doc.contentBase64), c => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = doc.fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  };
  const printHardcopy = async () => {
    if (!preview) return;
    const printWindow = window.open("about:blank", "_blank");
    if (!printWindow) {
      setError("Browser memblokir jendela cetak. Izinkan pop-up untuk aplikasi ini lalu coba lagi.");
      return;
    }
    setBusy(true); setError("");
    try {
      const result = await api<{ html: string }>(`${CERTIFICATES_API}/${preview.certificateId}/hardcopy-print`);
      printWindow.document.open();
      printWindow.document.write(result.html);
      printWindow.document.close();
    } catch (e) {
      printWindow.close();
      setError(errorMessage(e));
    } finally { setBusy(false); }
  };
  const participants = detail?.participants.filter(p => p.certificateId) ?? [];
  const accountOptions = [...new Map(participants.filter(p => p.accountId).map(p => [p.accountId!, { value: p.accountId!, label: p.accountName ?? "Account unavailable" }])).values()];
  return <>
    <div className="fixed inset-0 z-40 flex justify-end bg-zinc-950/30 backdrop-blur-[1px]" onMouseDown={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <aside role="dialog" aria-modal="true" aria-label="View Certificate" className="flex h-full w-full max-w-md flex-col gap-6 border-l border-gray-200 bg-white p-6 shadow-xl">
        <header className="flex items-start gap-3"><IconButton label="Close" icon="cross" onClick={onClose} disabled={busy} /><div><h2 className="text-2xl font-medium text-gray-600">View Certificate</h2><p className="text-sm text-rose-600">{issuance.classCode} / {issuance.year} | {issuance.courseName}</p></div></header>
        <Dropdown label="Accounts" value={account} onChange={setAccount} options={[{ value: "ALL", label: "All Accounts" }, ...accountOptions]} />
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {!detail && !error && <p role="status">Loading certificates...</p>}
        <div className="flex-1 overflow-y-auto"><h3 className="mb-3 font-medium text-rose-600">All Participants</h3>
          {participants.filter(p => account === "ALL" || p.accountId === account).map(p => <div key={p.id} className="flex items-center gap-3 border-b border-rose-50 py-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600">
              <LordIcon src="avatar" size={18} colors="primary:#de1641,secondary:#de1641" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-gray-600 truncate">{p.name}</p>
              <p className="text-xs text-zinc-500 truncate">{p.accountName || "Public Participant"}</p>
              <p className="text-xs text-zinc-400">{p.serialNumber}</p>
            </div>
            <IconButton label={`Preview ${p.name}'s certificate`} icon="eye" disabled={busy} onClick={() => void view(p.certificateId!, p.name, p.serialNumber ?? undefined)} />
          </div>)}
          {detail && !participants.length && <p className="text-sm text-zinc-500">No certificates have been issued for this Training.</p>}
        </div>
        <Button fullWidth onClick={onClose} disabled={busy}>Close</Button>
      </aside>
    </div>
    {preview && <Modal open onClose={() => setPreview(null)} className="w-full max-w-3xl p-5">
      <div className="flex flex-col gap-5"><header className="flex justify-between"><h2 className="text-2xl font-medium text-gray-600">Preview Certificate</h2><IconButton label="Close Preview" icon="cross" onClick={() => setPreview(null)} /></header>
        <div className="rounded-xl bg-neutral-50 p-3"><p>{preview.name}</p><p className="text-sm text-rose-600">{issuance.classCode} / {issuance.year} | {issuance.courseName}</p></div>
        <iframe title={`Certificate for ${preview.name}`} src={preview.url} className="h-[55vh] w-full rounded-xl border border-rose-50" />
        <footer className="flex justify-end gap-3">
          <Button
            variant="ghost"
            onClick={() => window.open(buildPreviewVerificationPath(preview.serialNumber), "_blank", "noopener,noreferrer")}
          >
            Preview Portal
          </Button>
          <Button onClick={() => void printHardcopy()} disabled={busy}>Print Hardcopy</Button>
          <Button onClick={() => void downloadHardcopy()} disabled={busy}>Download Hardcopy PPTX</Button>
          <Button onClick={() => { const anchor = document.createElement("a"); anchor.href = preview.url; anchor.download = preview.fileName; anchor.click(); }}>Download Certificate</Button>
        </footer>
      </div>
    </Modal>}
  </>;
}
