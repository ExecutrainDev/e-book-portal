"use client";
import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { useApi } from "@/hooks/use-api";
import { Button, AddButton } from "@mis/ui/button";
import { Input } from "@mis/ui/input";
import { Dropdown } from "@mis/ui/dropdown";
import { DropBox } from "@mis/ui/drop-box";
import { DatePicker } from "@mis/ui/date-picker";
import { EmptyState } from "@mis/ui/empty-state";
import { IconButton } from "@mis/ui/icon-button";
import { InfoBox } from "@mis/ui/info-box";
import { Pagination } from "@mis/ui/pagination";
import { TabList, TabButton } from "@mis/ui/tabs";
import { DeleteConfirmationModal } from "@mis/ui/delete-confirmation-modal";
import { useToast } from "@mis/ui/toast";
import { AliasDialog } from "./dialog/alias-dialog";
import { BatchIssuanceDialog } from "./dialog/batch-issuance-dialog";
import { IssuanceDetailsDialog } from "./dialog/issuance-details-dialog";
import { buildPreviewVerificationPath, CertificatePreview } from "./certificate-preview";
import { CERTIFICATES_API, errorMessage, type CertificateData, type CertificateTemplate, type CourseAlias, type IssuedCertificateRecord } from "./types";

const PAGE_SIZE = 8;
const blankTemplate: CertificateTemplate = { id: "", name: "", serialFormat: "", signee: "", signeeRole: "", signatureImage: null };
const dateLabel = (date: string) => new Date(date).toLocaleDateString("en-GB", { timeZone: "Asia/Jakarta", day: "2-digit", month: "short", year: "numeric" });

export default function CertificationPage() {
  const api = useApi(); const { showToast } = useToast();
  const [data, setData] = useState<CertificateData | null>(null);
  const [error, setError] = useState(""); const [dialogError, setDialogError] = useState(""); const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState("template"); const [template, setTemplate] = useState<CertificateTemplate>(blankTemplate);
  const [signatureFile, setSignatureFile] = useState<File | null>(null);
  const handleSignatureChange = (file: File | null) => {
    setSignatureFile(file);
    if (!file) {
      setTemplate(current => ({ ...current, signatureImage: null }));
      return;
    }
    if (file.type !== "image/png" && !file.name.toLowerCase().endsWith(".png")) {
      setError("Signature image must be a PNG file.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setTemplate(current => ({ ...current, signatureImage: String(reader.result ?? "") }));
    };
    reader.readAsDataURL(file);
  };
  const [aliasEditor, setAliasEditor] = useState<CourseAlias | null | undefined>(undefined);
  const [deletingAlias, setDeletingAlias] = useState<CourseAlias | null>(null);
  const [aliasPage, setAliasPage] = useState(1); const [issuancePage, setIssuancePage] = useState(1);
  const [course, setCourse] = useState("ALL"); const [account, setAccount] = useState("ALL"); const [date, setDate] = useState("");
  const [generating, setGenerating] = useState(false); const [viewing, setViewing] = useState<IssuedCertificateRecord | null>(null);
  const load = useCallback(async () => {
    try {
      const next = await api<CertificateData>(CERTIFICATES_API);
      setData(next);
      setTemplate(current => {
        if (current.id || current.name || current.serialFormat || current.signee) return current;
        const base = next.templates.find(t => t.name.toLowerCase() === "base") ?? next.templates[0];
        return base ?? current;
      });
      setError("");
    }
    catch (e) { setError(errorMessage(e)); }
  }, [api]);
  useEffect(() => { void load(); const timer = setInterval(() => void load(), 30_000); return () => clearInterval(timer); }, [load]);
  const saveTemplate = async () => {
    setBusy(true); setError("");
    try { const result = await api<{ id: string }>(`${CERTIFICATES_API}/templates`, { method: "POST", body: JSON.stringify({ ...template, id: template.id || undefined }) }); setTemplate({ ...template, id: result.id }); await load(); showToast("Certificate template saved."); }
    catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  };
  const saveAlias = async (body: { id?: string; courseId: string; aliasName: string }) => {
    setBusy(true); setDialogError("");
    try { await api(`${CERTIFICATES_API}/aliases`, { method: "POST", body: JSON.stringify(body) }); setAliasEditor(undefined); await load(); showToast("Certificate alias saved."); }
    catch (e) { setDialogError(errorMessage(e)); } finally { setBusy(false); }
  };
  const deleteAlias = async () => {
    if (!deletingAlias || busy) return;
    setBusy(true); setError("");
    try { await api(`${CERTIFICATES_API}/aliases/${deletingAlias.id}`, { method: "DELETE" }); setDeletingAlias(null); await load(); showToast("Certificate alias deleted."); }
    catch (e) { setError(errorMessage(e)); setDeletingAlias(null); } finally { setBusy(false); }
  };
  const aliases = data?.aliases ?? [];
  const issued = (data?.issued ?? []).filter(r => (course === "ALL" || r.courseId === course) && (account === "ALL" || r.accountIds.includes(account)) && (!date || r.generatedDate?.slice(0, 10) === date));
  const currentAliasPage = Math.min(aliasPage, Math.max(1, Math.ceil(aliases.length / PAGE_SIZE)));
  const currentIssuancePage = Math.min(issuancePage, Math.max(1, Math.ceil(issued.length / PAGE_SIZE)));
  const card = "flex flex-col gap-6 rounded-3xl border border-rose-50 bg-white p-5";
  return <AppShell title="Document & System | Certification">
    <div className="flex flex-col gap-6">
      <section className={card}><h1 className="text-3xl font-medium text-gray-600">Certification</h1><p className="text-sm text-zinc-500">Manage certificate templates, course aliases, and issued certificates.</p>
        <TabList><TabButton active={tab === "template"} icon="puzzle" onClick={() => setTab("template")}>Template</TabButton><TabButton active={tab === "aliases"} icon="pen-nib" onClick={() => setTab("aliases")}>Aliases</TabButton><TabButton active={tab === "issuance"} icon="download" onClick={() => setTab("issuance")}>Certificate Issuance</TabButton></TabList>
      </section>
      {error && <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-600">{error}<Button variant="ghost" onClick={() => void load()}>Retry</Button></div>}
      {!data && !error && <p role="status">Loading certificates...</p>}
      {data && tab === "template" && <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <section className={`${card} w-full min-w-0 flex-1`}>
          <h2 className="text-2xl font-medium text-rose-600">Template Settings</h2>
          <Dropdown label="Template" placeholder="Select or create a template" value={template.id} onChange={id => { setSignatureFile(null); setTemplate(data.templates.find(t => t.id === id) ?? blankTemplate); }} options={[{ value: "", label: "New Template" }, ...data.templates.map(t => ({ value: t.id, label: t.name }))]} disabled={busy} />
          <Input label="Template Name *" placeholder="Example: Base" value={template.name} onChange={e => setTemplate({ ...template, name: e.target.value })} maxLength={150} required disabled={busy} />
          <Input label="Serial Number Format *" placeholder="Example: 30-{MM}-{YYYY}-A-{seq6}" value={template.serialFormat} onChange={e => setTemplate({ ...template, serialFormat: e.target.value })} maxLength={100} required disabled={busy} />
          <p className="text-xs text-zinc-500">Use {"{YYYY}"} for the year, {"{MM}"} for the month, and {"{seq4}"} for a unique running number.</p>
          <Input label="Certificate Signee *" placeholder="Example: Maja Dewijani" value={template.signee} onChange={e => setTemplate({ ...template, signee: e.target.value })} maxLength={200} required disabled={busy} />
          <Input label="Signee Role *" placeholder="Example: Director" value={template.signeeRole} onChange={e => setTemplate({ ...template, signeeRole: e.target.value })} maxLength={100} required disabled={busy} />
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-gray-600">
              Signature of {template.signee.trim() || "Certificate Signee"}
            </span>
            <div className={!template.signee.trim() || busy ? "pointer-events-none opacity-50" : ""}>
              <DropBox
                label={null}
                description={template.signee.trim() ? "PNG format, transparent background recommended" : "Enter Certificate Signee name first to upload signature"}
                file={signatureFile}
                onFileChange={handleSignatureChange}
                accept="image/png,.png"
                showFilePreview={true}
                dropMessage={
                  <span className="text-sm text-gray-600 font-sans">
                    Drag / Drop signature PNG here or <span className="text-rose-600 font-medium">Choose from Computer</span>
                  </span>
                }
              />
            </div>
            {template.signatureImage && !signatureFile && (
              <div className="flex items-center justify-between rounded-xl border border-rose-100 bg-neutral-50 px-3 py-2">
                <div className="flex items-center gap-3 min-w-0">
                  <img src={template.signatureImage} alt="Saved signature" className="h-8 w-auto object-contain" />
                  <span className="text-xs text-zinc-600 truncate">Saved signature for {template.signee.trim() || "Signee"}</span>
                </div>
                <IconButton
                  label="Remove signature"
                  icon="trash"
                  variant="destructive"
                  size="sm"
                  onClick={() => setTemplate(current => ({ ...current, signatureImage: null }))}
                  disabled={busy}
                />
              </div>
            )}
          </div>
          <InfoBox title="Issuance Requirements">
            <p>{data.criteria}</p>
            <p>Admin generates certificates after these requirements are met.</p>
          </InfoBox>
          <Button onClick={() => void saveTemplate()} disabled={busy || !template.name.trim() || !template.serialFormat.trim() || !template.signee.trim() || !template.signeeRole.trim()}>{busy ? "Saving..." : "Save Template"}</Button>
        </section>
        <section className={`${card} w-full max-w-[600px] shrink-0`}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-2xl font-medium text-rose-600">Template Preview</h2>
              <p className="text-xs text-zinc-500">Live preview of the certificate layout with your selected template settings.</p>
            </div>
            <Button
              size="sm"
              rightIcon="arrow-right"
              className="shrink-0"
              onClick={() =>
                window.open(
                  buildPreviewVerificationPath(),
                  "_blank",
                  "noopener,noreferrer",
                )
              }
            >
              Portal Preview
            </Button>
          </div>
          <CertificatePreview
            templateName={template.name}
            serialFormat={template.serialFormat}
            signee={template.signee}
            signeeRole={template.signeeRole}
            signatureImage={template.signatureImage}
          />
        </section>
      </div>}
      {data && tab === "aliases" && <section className={card}>
        <div className="flex items-center justify-between gap-3"><h2 className="text-2xl font-medium text-rose-600">Aliases</h2><AddButton onClick={() => { setDialogError(""); setAliasEditor(null); }}>Add Alias</AddButton></div>
        {!aliases.length ? <EmptyState description="No Certificate Aliases Found" onAdd={() => { setDialogError(""); setAliasEditor(null); }} addLabel="Add Alias" /> : <>
          <div className="overflow-x-auto rounded-xl border border-gray-200"><table className="w-full text-left text-sm"><thead className="bg-neutral-100 text-sm font-normal text-zinc-950/60 border-b border-[#E9E9E9]"><tr><th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Course</th><th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Certificate Alias</th><th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Used Since</th><th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Action</th></tr></thead><tbody>
            {aliases.slice((currentAliasPage - 1) * PAGE_SIZE, currentAliasPage * PAGE_SIZE).map(a => <tr key={a.id} className="border-t border-gray-200"><td className="p-3">{a.courseName}</td><td className="p-3">{a.aliasName}</td><td className="p-3">{dateLabel(a.usedSince)}</td><td className="p-3"><div className="flex gap-1"><IconButton icon="pen-nib" label={`Edit ${a.aliasName}`} onClick={() => { setDialogError(""); setAliasEditor(a); }} /><IconButton icon="trash" label={`Delete ${a.aliasName}`} onClick={() => setDeletingAlias(a)} /></div></td></tr>)}
          </tbody></table></div><Pagination page={currentAliasPage} totalPages={Math.max(1, Math.ceil(aliases.length / PAGE_SIZE))} pageSize={PAGE_SIZE} totalItems={aliases.length} onPageChange={setAliasPage} />
        </>}
      </section>}
      {data && tab === "issuance" && <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl font-medium text-rose-600">Certificate Issuance</h2><Button onClick={() => setGenerating(true)}>Generate Batch Per Training</Button></div>
        <div className="grid gap-3 md:grid-cols-3"><Dropdown label="Course" value={course} onChange={v => { setCourse(v); setIssuancePage(1); }} options={[{ value: "ALL", label: "All Courses" }, ...data.courses.map(c => ({ value: c.id, label: c.name }))]} searchable />
          <Dropdown label="Account" value={account} onChange={v => { setAccount(v); setIssuancePage(1); }} options={[{ value: "ALL", label: "All Accounts" }, ...data.accounts.map(a => ({ value: a.id, label: a.name }))]} searchable />
          <DatePicker label="Generated Date" value={date} onChange={v => { if (typeof v === "string") { setDate(v); setIssuancePage(1); } }} clearable />
        </div>
        {!issued.length ? <EmptyState description="No Issued Certificates Found" /> : <>
          <div className="overflow-x-auto rounded-xl border border-gray-200"><table className="w-full text-left text-sm"><thead className="bg-neutral-100 text-sm font-normal text-zinc-950/60 border-b border-[#E9E9E9]"><tr><th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Training</th><th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Course</th><th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Generated Date</th><th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Accounts</th><th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Certificates</th><th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Action</th></tr></thead><tbody>
            {issued.slice((currentIssuancePage - 1) * PAGE_SIZE, currentIssuancePage * PAGE_SIZE).map(r => <tr key={r.id} className="border-t border-gray-200"><td className="p-3 text-rose-600">{r.classCode} / {r.year}</td><td className="p-3">{r.courseName}</td><td className="p-3">{r.generatedDate ? dateLabel(r.generatedDate) : "—"}</td><td className="p-3">{r.accounts || "—"}</td><td className="p-3">{r.count}</td><td className="p-3"><IconButton label={`View ${r.classCode}`} icon="eye" onClick={() => setViewing(r)} /></td></tr>)}
          </tbody></table></div><Pagination page={currentIssuancePage} totalPages={Math.max(1, Math.ceil(issued.length / PAGE_SIZE))} pageSize={PAGE_SIZE} totalItems={issued.length} onPageChange={setIssuancePage} />
        </>}
      </section>}
    </div>
    {aliasEditor !== undefined && data && <AliasDialog value={aliasEditor} courses={data.courses} busy={busy} error={dialogError} onClose={() => { if (!busy) setAliasEditor(undefined); }} onSubmit={body => void saveAlias(body)} />}
    <DeleteConfirmationModal open={Boolean(deletingAlias)} itemName={deletingAlias?.aliasName ?? ""} description="Delete this course alias? Already issued certificates keep their original course name." onClose={() => { if (!busy) setDeletingAlias(null); }} onConfirm={() => void deleteAlias()} />
    {generating && data && <BatchIssuanceDialog trainings={data.trainings} templates={data.templates} aliases={data.aliases} onClose={() => setGenerating(false)} onGenerated={count => { setGenerating(false); void load(); showToast(`${count} certificate(s) generated.`); }} />}
    {viewing && <IssuanceDetailsDialog issuance={viewing} onClose={() => setViewing(null)} />}
  </AppShell>;
}
