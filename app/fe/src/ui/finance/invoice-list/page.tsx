"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { API_ENDPOINTS } from "@/lib/api/endpoints";
import { useApi } from "@/hooks/use-api";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { EmptyState } from "@mis/ui/empty-state";
import { Input } from "@mis/ui/input";
import { useToast } from "@mis/ui/toast";

type EligibleForm = { id: string; requestFormNumber: string; trainingTitle: string | null; accountId: string; accountName: string; courseName: string; pax: number; completedTrainings: number };
type InvoiceItem = { id: string; requestFormId: string | null; requestFormNumber: string | null; description: string | null; accountName: string; subtotal: string; grandTotal: string; status: string; createdAt: string; details: Array<{ id: string; description: string; quantity: number; unit_price: string; amount: string }> };
type InvoiceResponse = { items: InvoiceItem[]; eligibleRequestForms: EligibleForm[] };

const money = (value: string | number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value) || 0);

export default function FinanceInvoiceListPage() {
  const api = useApi();
  const { showToast } = useToast();
  const [data, setData] = useState<InvoiceResponse>({ items: [], eligibleRequestForms: [] });
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try { setData(await api<InvoiceResponse>(API_ENDPOINTS.internal.invoices)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Failed to load invoices"); }
    finally { setLoading(false); }
  }, [api]);

  useEffect(() => { void load(); }, [load]);

  const createDraft = async (form: EligibleForm) => {
    const unitPrice = prices[form.id]?.trim();
    if (!unitPrice || !Number.isFinite(Number(unitPrice)) || Number(unitPrice) <= 0) {
      setError(`Masukkan harga per peserta untuk ${form.requestFormNumber}.`);
      return;
    }
    setBusyId(form.id);
    setError(null);
    try {
      await api(`${API_ENDPOINTS.internal.invoices}/${form.id}/draft`, { method: "POST", body: JSON.stringify({ unitPrice }) });
      showToast(`Draft invoice ${form.requestFormNumber} berhasil dibuat.`);
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Gagal membuat draft invoice."); }
    finally { setBusyId(null); }
  };

  return <AppShell title="Invoice List">
    <div className="space-y-6 p-4 md:p-6">
      <section className="rounded-3xl border border-rose-50 bg-white p-5">
        <h1 className="text-2xl font-medium text-gray-700">Invoice List</h1>
        <p className="mt-1 text-sm text-gray-500">Draft invoice Request Form dibuat setelah semua Training batch selesai.</p>
      </section>
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <section className="rounded-3xl border border-rose-50 bg-white p-5">
        <h2 className="mb-4 text-lg font-medium text-gray-700">Request Form siap ditagihkan</h2>
        {!loading && data.eligibleRequestForms.length === 0 ? <EmptyState size="sm" description="Belum ada Request Form tanpa Quotation yang seluruh Training-nya selesai." /> :
          <div className="space-y-3">
            {data.eligibleRequestForms.map((form) => <article key={form.id} className="grid gap-4 rounded-2xl border border-gray-200 p-4 lg:grid-cols-[1fr_210px_auto] lg:items-end">
              <div>
                <div className="font-medium text-gray-700">{form.requestFormNumber} · {form.courseName}</div>
                <div className="mt-1 text-sm text-gray-500">{form.accountName} · {form.pax} peserta · {form.completedTrainings} Training selesai</div>
              </div>
              <Input label="Harga per peserta (IDR)" type="number" min="1" step="any" value={prices[form.id] ?? ""} onChange={(event) => setPrices((value) => ({ ...value, [form.id]: event.target.value }))} placeholder="Masukkan harga" />
              <p className="text-xs text-gray-500 lg:col-start-2">Total draft: {money((Number(prices[form.id]) || 0) * form.pax)} ({form.pax} peserta)</p>
              <Button disabled={busyId === form.id} onClick={() => void createDraft(form)}>{busyId === form.id ? "Membuat…" : "Buat Draft Invoice"}</Button>
            </article>)}
          </div>}
      </section>
      <section className="rounded-3xl border border-rose-50 bg-white p-5">
        <h2 className="mb-4 text-lg font-medium text-gray-700">Draft dan invoice</h2>
        {!loading && data.items.length === 0 ? <EmptyState size="sm" description="Belum ada invoice." /> : <div className="overflow-x-auto rounded-xl border border-gray-200">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-neutral-100 text-zinc-950/60"><tr><th className="px-3 py-3 font-normal">REQUEST FORM</th><th className="px-3 py-3 font-normal">ACCOUNT</th><th className="px-3 py-3 font-normal">DESCRIPTION</th><th className="px-3 py-3 font-normal">TOTAL</th><th className="px-3 py-3 font-normal">STATUS</th></tr></thead>
            <tbody>{data.items.map((invoice) => <tr key={invoice.id} className="border-t border-gray-200 text-gray-700"><td className="px-3 py-3">{invoice.requestFormNumber ?? "—"}</td><td className="px-3 py-3">{invoice.accountName}</td><td className="px-3 py-3">{invoice.details.map((detail) => `${detail.description} (${detail.quantity} pax)`).join(", ") || invoice.description || "—"}</td><td className="px-3 py-3">{money(invoice.grandTotal)}</td><td className="px-3 py-3"><Badge variant={invoice.status === "PAID" ? "success" : invoice.status === "CANCELLED" ? "danger" : "info"}>{invoice.status}</Badge></td></tr>)}</tbody>
          </table>
        </div>}
        {loading && <p className="mt-3 text-sm text-gray-500">Memuat invoice…</p>}
      </section>
    </div>
  </AppShell>;
}
