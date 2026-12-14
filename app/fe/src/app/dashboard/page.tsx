"use client";

import { AppShell } from "@/components/layout/app-shell";
import { DashboardWelcomePanel } from "@mis/ui/dashboard-welcome-panel";
import { useAuth } from "@/providers/keycloak-provider";
import { ROLES, type BusinessRole } from "@mis/shared-types";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useApi } from "@/hooks/use-api";
import { LordIcon, type LordIconName } from "@mis/ui/lord-icon";

type SalesDashboardData = {
  year: number;
  metrics: {
    managedAccounts: number;
    assignedPics: number;
    unassignedPics: number;
    quotationMade: number;
    quotationChange: number;
  };
  monthlyQuotations: number[];
  needsAction: Array<{ id: string; name: string; email: string }>;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function jakartaYear() {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jakarta", year: "numeric" }).format(new Date()));
}

function SalesDashboard() {
  const api = useApi();
  const [year, setYear] = useState(jakartaYear);
  const [data, setData] = useState<SalesDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await api<SalesDashboardData>(`/api/v1/internal/sales-dashboard?year=${year}`));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal memuat Sales Dashboard");
    } finally {
      setLoading(false);
    }
  }, [api, year]);

  useEffect(() => { void load(); }, [load]);

  const chartScale = useMemo(() => {
    const maxValue = Math.max(0, ...(data?.monthlyQuotations ?? []));
    const step = maxValue <= 5 ? 1 : Math.ceil(maxValue / 4 / 5) * 5;
    return { max: Math.max(step * 4, 1), ticks: [4, 3, 2, 1, 0].map((index) => step * index) };
  }, [data?.monthlyQuotations]);

  const cards: Array<{ label: string; value: number | undefined; note: string; icon: LordIconName }> = [
    { label: "Managed Account", value: data?.metrics.managedAccounts, note: "Account aktif yang ditugaskan kepada Anda", icon: "building" },
    { label: "Assigned PIC", value: data?.metrics.assignedPics, note: "PIC dengan Account", icon: "avatar-circle" },
    { label: "Unassigned PIC", value: data?.metrics.unassignedPics, note: "PIC tanpa Account", icon: "avatar-circle" },
  ];

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-3xl border border-rose-50 bg-white px-5 py-4 sm:px-6">
        <h1 className="text-2xl font-medium text-[#45465F] sm:text-3xl">Sales Dashboard</h1>
        <p className="mt-1 text-sm text-zinc-600">Track key metrics and link quotes directly to commitments to simplify your sales process.</p>
      </section>

      {error && <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <article key={card.label} className="rounded-3xl border border-[#ff3157] bg-white px-4 py-3.5">
            <div className="flex items-center gap-2 text-xs text-[#62637d]">
              <LordIcon src={card.icon} size={16} trigger="hover" colors="primary:#73758c,secondary:#a0a1b0" />
              <span>{card.label}</span>
            </div>
            <div className="mt-1 text-2xl font-medium leading-7 text-[#ed1644]">{loading || !data ? "—" : card.value}</div>
            <p className="mt-1 text-[11px] leading-4 text-[#45465F]">{card.note}</p>
          </article>
        ))}
        <article className="rounded-3xl border border-[#ff3157] bg-white px-4 py-3.5">
          <div className="flex items-center gap-2 text-xs text-[#62637d]">
            <LordIcon src="pen-nib" size={16} trigger="hover" colors="primary:#73758c,secondary:#a0a1b0" />
            <span>Quotation Made</span>
          </div>
          <div className="mt-1 text-2xl font-medium leading-7 text-[#ed1644]">{loading || !data ? "—" : data.metrics.quotationMade}</div>
          <p className="mt-1 text-[11px] leading-4 text-[#45465F]">
            {loading ? "Memuat data…" : !data ? "Data belum tersedia" : <><span className={data.metrics.quotationChange > 0 ? "text-green-600" : "text-zinc-500"}>{data.metrics.quotationChange > 0 ? `+${data.metrics.quotationChange} More` : data.metrics.quotationChange < 0 ? `${data.metrics.quotationChange} Less` : "No Change"}</span> vs Last Month</>}
          </p>
        </article>
      </section>

      <section className="grid min-h-[360px] grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(290px,0.8fr)]">
        <article className="rounded-3xl border border-rose-50 bg-white p-5">
          <div className="mb-5 flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-sm font-medium text-[#272847]">
              <LordIcon src="pen-nib" size={17} trigger="hover" colors="primary:#45465f,secondary:#9b9cb0" />
              Monthly Quotation Made
            </h2>
            <select aria-label="Tahun grafik quotation" value={year} onChange={(event) => setYear(Number(event.target.value))} className="rounded-full bg-gradient-to-r from-[#f21a45] to-[#d9153f] px-3 py-1.5 text-xs font-medium text-white outline-none">
              {Array.from({ length: 6 }, (_, index) => jakartaYear() - index).map((optionYear) => <option key={optionYear} value={optionYear} className="bg-white text-zinc-800">{optionYear}</option>)}
            </select>
          </div>
          <div className="flex h-[255px] gap-3">
            <div className="flex w-8 flex-col justify-between pb-7 pt-1 text-right text-[10px] text-zinc-400">
              {chartScale.ticks.map((tick, index) => <span key={`${tick}-${index}`}>{tick}</span>)}
            </div>
            <div className="relative flex min-w-0 flex-1 flex-col">
              <div className="absolute inset-x-0 bottom-7 top-1 flex flex-col justify-between">
                {chartScale.ticks.map((tick, index) => <span key={`${tick}-${index}`} className="border-t border-zinc-100" />)}
              </div>
              <div className="relative flex min-h-0 flex-1 items-end justify-around gap-1 px-1">
                {MONTHS.map((month, index) => {
                  const value = data?.monthlyQuotations[index] ?? 0;
                  const height = value ? Math.max((value / chartScale.max) * 100, 3) : 0;
                  return <div key={month} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end">
                    <div title={`${value} quotation`} className={`w-full max-w-8 rounded-t-md ${index === new Date().getMonth() && year === jakartaYear() ? "bg-gradient-to-b from-[#ff6578] to-[#ed1644]" : "bg-[#ff9caf]"}`} style={{ height: `${height}%` }} />
                  </div>;
                })}
              </div>
              <div className="relative flex justify-around gap-1 pt-2 text-[10px] text-zinc-400">
                {MONTHS.map((month) => <span key={month} className="min-w-0 flex-1 text-center">{month}</span>)}
              </div>
            </div>
          </div>
          {loading && <p className="mt-1 text-center text-xs text-zinc-400">Memuat data quotation…</p>}
        </article>

        <article className="flex flex-col rounded-3xl border border-rose-50 bg-white p-5">
          <h2 className="flex items-center gap-2 border-b border-zinc-200 pb-3 text-sm font-medium text-[#272847]">
            <LordIcon src="warning-circle" size={17} trigger="hover" colors="primary:#45465f,secondary:#9b9cb0" />
            Needs Action
          </h2>
          <div className="mt-3 flex flex-col gap-2 overflow-auto">
            {!loading && data?.needsAction.length === 0 && <p className="py-4 text-center text-xs text-zinc-500">Tidak ada tindak lanjut saat ini.</p>}
            {data?.needsAction.map((pic) => (
              <Link key={pic.id} href="/sales/person-in-charge" className="group flex items-start gap-3 rounded-2xl border border-rose-100 bg-[#fffafb] p-3 transition-colors hover:bg-rose-50">
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-rose-500 text-[10px] leading-none text-rose-500">!</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-medium text-rose-600">PIC has not Login</span>
                  <span className="mt-0.5 block text-[10px] leading-4 text-zinc-500">{pic.name} ({pic.email}) belum pernah login sejak akun dibuat.</span>
                </span>
                <span aria-hidden className="mt-1 text-lg leading-4 text-zinc-400 transition-transform group-hover:translate-x-0.5">›</span>
              </Link>
            ))}
          </div>
        </article>
      </section>
    </div>
  );
}

function getDashboardTitle(role: BusinessRole | null) {
  if (role === ROLES.ADMIN) {
    return "Admin Dashboard";
  }

  if (role === ROLES.MANAGEMENT) {
    return "Management Dashboard";
  }

  if (role === ROLES.FINANCE) {
    return "Finance Dashboard";
  }

  if (role === ROLES.SALES) {
    return "Sales Dashboard";
  }

  if (role === ROLES.TRAINER) {
    return "Trainer Dashboard";
  }

  return "No Business Role Assigned";
}

export default function DashboardPage() {
  const { keycloak, availableRoles, activeRole } = useAuth();

  const email = typeof keycloak.tokenParsed?.email === "string" ? keycloak.tokenParsed.email : "";

  const fullName = typeof keycloak.tokenParsed?.name === "string" ? keycloak.tokenParsed.name : "";

  const username =
    typeof keycloak.tokenParsed?.preferred_username === "string"
      ? keycloak.tokenParsed.preferred_username
      : "";

  const displayName = fullName || username || email || "Pengguna";

  const dashboardTitle = getDashboardTitle(activeRole);

  if (activeRole === ROLES.SALES) {
    return <AppShell title="PIC List"><SalesDashboard /></AppShell>;
  }

  return (
    <AppShell title="Dashboard">
      <h1 className="text-3xl font-semibold">{dashboardTitle}</h1>

      <DashboardWelcomePanel title={`Halo, selamat datang, ${displayName}!`}>
        <p className="mt-3 text-sm text-zinc-950/60">
          Role Anda: {availableRoles.length > 0 ? availableRoles.join(", ") : "-"}
        </p>
        <p className="mt-1 text-sm text-zinc-950/60">
          Anda sedang menggunakan role: <span className="font-medium text-rose-600">{activeRole ?? "-"}</span>
        </p>
      </DashboardWelcomePanel>
    </AppShell>
  );
}
