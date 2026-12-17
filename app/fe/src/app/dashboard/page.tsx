"use client";

import { AppShell } from "@/components/layout/app-shell";
import { DashboardWelcomePanel } from "@mis/ui/dashboard-welcome-panel";
import { useAuth } from "@/providers/keycloak-provider";
import { ROLES, type BusinessRole } from "@mis/shared-types";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import Link from "next/link";
import { useApi } from "@/hooks/use-api";
import { LordIcon, type LordIconName } from "@mis/ui/lord-icon";
import { Badge } from "@mis/ui/badge";

type SalesDashboardData = {
  year: number;
  metrics: {
    activeAccounts: number;
    assignedPics: number;
    unassignedPics: number;
    formMade: number;
    formChange: number;
  };
  monthlyForms: number[];
  needsAction: Array<{ id: string; name: string; email: string; accountName: string }>;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

type AdminDashboardData = {
  year: number;
  metrics: {
    managedStudents: number;
    newStudentsInYear: number;
    roomBooked: number;
    finishedTraining: number;
    finishedTrainingChange: number;
    certificatesGenerated: number;
    certificatesGeneratedChange: number;
  };
  monthlyActiveStudents: number[];
  needsAction: {
    trainingRequests: Array<{ id: string; requestFormNumber: string; title: string; accountName: string }>;
  };
  runningTrainings: Array<{
    id: string;
    code: string;
    courseName: string;
    trainerName: string;
    type: string;
    sessionDates: string[];
    sessionCount: number;
    roomName: string;
    participantCount: number;
    status: string;
  }>;
};

function jakartaYear() {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jakarta", year: "numeric" }).format(new Date()));
}

function SalesDashboard() {
  const api = useApi();
  const [year, setYear] = useState(jakartaYear);
  const [data, setData] = useState<SalesDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestSequence = useRef(0);
  const hasLoadedData = useRef(false);

  const load = useCallback(async () => {
    const requestId = ++requestSequence.current;
    const isInitialLoad = !hasLoadedData.current;
    setLoading(isInitialLoad);
    setRefreshing(!isInitialLoad);
    setError(null);
    try {
      const nextData = await api<SalesDashboardData>(`/api/v1/internal/sales-dashboard?year=${year}`);
      if (requestId !== requestSequence.current) return;
      setData((current) => current ? {
        ...nextData,
        metrics: {
          ...nextData.metrics,
          activeAccounts: current.metrics.activeAccounts,
          assignedPics: current.metrics.assignedPics,
          unassignedPics: current.metrics.unassignedPics,
        },
        needsAction: current.needsAction,
      } : nextData);
      hasLoadedData.current = true;
    } catch (cause) {
      if (requestId === requestSequence.current) {
        setError(cause instanceof Error ? cause.message : "Gagal memuat Sales Dashboard");
      }
    } finally {
      if (requestId === requestSequence.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [api, year]);

  useEffect(() => { void load(); }, [load]);

  const chartScale = useMemo(() => {
    const maxValue = Math.max(0, ...(data?.monthlyForms ?? []));
    const step = maxValue <= 5 ? 1 : Math.ceil(maxValue / 4 / 5) * 5;
    return { max: Math.max(step * 4, 1), ticks: [4, 3, 2, 1, 0].map((index) => step * index) };
  }, [data?.monthlyForms]);

  const cards: Array<{ label: string; value: number | undefined; note: string; icon: LordIconName }> = [
    { label: "Active Account", value: data?.metrics.activeAccounts, note: "Total active accounts", icon: "building" },
    { label: "Assigned PIC", value: data?.metrics.assignedPics, note: "PICs with an account", icon: "avatar-circle" },
    { label: "Unassigned PIC", value: data?.metrics.unassignedPics, note: "PICs without an account", icon: "avatar-circle" },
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
            <div className="mt-1 text-2xl font-medium leading-7 text-[#ed1644]">{!data ? "—" : card.value}</div>
            <p className="mt-1 text-[11px] leading-4 text-[#45465F]">{card.note}</p>
          </article>
        ))}
        <article className="rounded-3xl border border-[#ff3157] bg-white px-4 py-3.5">
          <div className="flex items-center gap-2 text-xs text-[#62637d]">
            <LordIcon src="pen-nib" size={16} trigger="hover" colors="primary:#73758c,secondary:#a0a1b0" />
            <span>Form Made</span>
          </div>
          <div className="mt-1 text-2xl font-medium leading-7 text-[#ed1644]">{!data ? "—" : data.metrics.formMade}</div>
          <p className="mt-1 text-[11px] leading-4 text-[#45465F]">
            {!data ? "Data belum tersedia" : <><span className={data.metrics.formChange > 0 ? "text-green-600" : "text-zinc-500"}>{data.metrics.formChange > 0 ? `+${data.metrics.formChange} More` : data.metrics.formChange < 0 ? `${data.metrics.formChange} Less` : "No Change"}</span> vs Last Year</>}
          </p>
        </article>
      </section>

      <section className="grid min-h-[360px] grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(290px,0.8fr)]">
        <article aria-busy={refreshing} className={`rounded-3xl border border-rose-50 bg-white p-5 transition-opacity duration-300 ${refreshing ? "opacity-70" : "opacity-100"}`}>
          <div className="mb-5 flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-sm font-medium text-[#272847]">
              <LordIcon src="pen-nib" size={17} trigger="hover" colors="primary:#45465f,secondary:#9b9cb0" />
              Monthly Form Made
            </h2>
            <div className="flex items-center gap-2">
              {refreshing && <span role="status" className="inline-flex items-center gap-1.5 text-xs text-zinc-500"><span aria-hidden className="h-3 w-3 animate-spin rounded-full border-2 border-rose-200 border-t-rose-600" />Loading {year}…</span>}
              <select aria-label="Tahun grafik form" value={year} onChange={(event) => setYear(Number(event.target.value))} className="rounded-full bg-gradient-to-r from-[#f21a45] to-[#d9153f] px-3 py-1.5 text-xs font-medium text-white outline-none">
                {Array.from({ length: 6 }, (_, index) => jakartaYear() - index).map((optionYear) => <option key={optionYear} value={optionYear} className="bg-white text-zinc-800">{optionYear}</option>)}
              </select>
            </div>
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
                  const value = data?.monthlyForms[index] ?? 0;
                  const height = value ? Math.max((value / chartScale.max) * 100, 3) : 0;
                  return <div key={month} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end">
                    <div title={`${value} form`} className={`w-full max-w-8 rounded-t-md transition-[height] duration-500 ease-out ${index === new Date().getMonth() && year === jakartaYear() ? "bg-gradient-to-b from-[#ff6578] to-[#ed1644]" : "bg-[#ff9caf]"}`} style={{ height: `${height}%` }} />
                  </div>;
                })}
              </div>
              <div className="relative flex justify-around gap-1 pt-2 text-[10px] text-zinc-400">
                {MONTHS.map((month) => <span key={month} className="min-w-0 flex-1 text-center">{month}</span>)}
              </div>
            </div>
          </div>
          {loading && <p className="mt-1 text-center text-xs text-zinc-400">Memuat data form…</p>}
        </article>

        <article className="flex flex-col rounded-3xl border border-rose-50 bg-white p-5">
          <h2 className="flex items-center gap-2 border-b border-zinc-200 pb-3 text-sm font-medium text-[#272847]">
            <LordIcon src="warning-circle" size={17} trigger="hover" colors="primary:#45465f,secondary:#9b9cb0" />
            Needs Action
          </h2>
          <div className="mt-3 flex flex-col gap-2 overflow-auto">
            {!loading && data?.needsAction.length === 0 && <p className="py-4 text-center text-xs text-zinc-500">There are no follow-up actions at this time.</p>}
            {data?.needsAction.map((pic) => (
              <Link key={pic.id} href="/sales/person-in-charge" className="group flex items-start gap-3 rounded-2xl border border-rose-100 bg-[#fffafb] p-3 transition-colors hover:bg-rose-50">
                <LordIcon src="warning-circle" size={20} trigger="hover" colors="primary:#ff3157,secondary:#ff3157" className="mt-0.5 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-rose-600">PIC has not Login</span>
                  <span className="mt-0.5 block text-xs leading-5 text-zinc-500">PIC with an account of {pic.accountName || "-"} has never logged in since the account was created.</span>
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

function AdminDashboard() {
  const api = useApi();
  const [year, setYear] = useState(jakartaYear);
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestSequence = useRef(0);
  const hasLoadedData = useRef(false);

  const load = useCallback(async () => {
    const requestId = ++requestSequence.current;
    const isInitialLoad = !hasLoadedData.current;
    setLoading(isInitialLoad);
    setRefreshing(!isInitialLoad);
    setError(null);
    try {
      const nextData = await api<AdminDashboardData>(`/api/v1/internal/admin-dashboard?year=${year}`);
      if (requestId !== requestSequence.current) return;
      setData((current) => current ? {
        ...nextData,
        needsAction: current.needsAction,
        runningTrainings: current.runningTrainings,
      } : nextData);
      hasLoadedData.current = true;
    } catch (cause) {
      if (requestId === requestSequence.current) {
        setError(cause instanceof Error ? cause.message : "Gagal memuat Admin Dashboard");
      }
    } finally {
      if (requestId === requestSequence.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [api, year]);

  useEffect(() => { void load(); }, [load]);

  const chartScale = useMemo(() => {
    const maxValue = Math.max(0, ...(data?.monthlyActiveStudents ?? []));
    const step = Math.max(1, Math.ceil(maxValue / 4));
    return { max: Math.max(step * 4, 1), ticks: [4, 3, 2, 1, 0].map((index) => step * index) };
  }, [data?.monthlyActiveStudents]);

  const comparison = (value: number | undefined) => {
    if (!data || value === undefined) return "Memuat data…";
    const label = value > 0 ? `+${value} More` : value < 0 ? `${value} Less` : "No Change";
    return <><span className={value > 0 ? "text-green-600" : "text-zinc-500"}>{label}</span> vs Last Year</>;
  };

  const displayedYear = data?.year ?? year;
  const cards: Array<{ label: string; value: number | undefined; note: ReactNode; icon: LordIconName }> = [
    { label: "Managed Student", value: data?.metrics.managedStudents, note: <><span className="text-green-600">+ {data?.metrics.newStudentsInYear ?? 0}</span> New in {displayedYear}</>, icon: "student-cap" },
    { label: "Room Booked", value: data?.metrics.roomBooked, note: `Bookings in ${displayedYear}`, icon: "calendar-circle" },
    { label: "Finished Training", value: data?.metrics.finishedTraining, note: comparison(data?.metrics.finishedTrainingChange), icon: "bookmark" },
    { label: "Certificate Generated", value: data?.metrics.certificatesGenerated, note: comparison(data?.metrics.certificatesGeneratedChange), icon: "badge-check" },
  ];

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-3xl border border-rose-50 bg-white px-5 py-4 sm:px-6">
        <h1 className="text-2xl font-medium text-[#45465F] sm:text-3xl">Admin Dashboard</h1>
        <p className="mt-1 max-w-3xl text-sm text-zinc-600">Get a clear snapshot of key metrics and seamlessly link admin needs with training details for effortless management.</p>
      </section>

      {error && <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}

      <section aria-busy={refreshing} className={`grid grid-cols-1 gap-3 transition-opacity duration-300 sm:grid-cols-2 xl:grid-cols-4 ${refreshing ? "opacity-70" : "opacity-100"}`}>
        {cards.map((card) => (
          <article key={card.label} className="rounded-3xl border border-[#ff3157] bg-white px-4 py-3">
            <div className="flex items-center gap-2 text-xs text-[#62637d]">
              <LordIcon src={card.icon} size={16} trigger="hover" colors="primary:#73758c,secondary:#a0a1b0" />
              <span>{card.label}</span>
            </div>
            <div className="mt-1 text-2xl font-medium leading-7 text-[#ed1644]">{!data ? "—" : card.value}</div>
            <p className="mt-1 text-[11px] leading-4 text-[#272847]">{card.note}</p>
          </article>
        ))}
      </section>

      <section className="grid min-h-[265px] grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(290px,0.8fr)]">
        <article aria-busy={refreshing} className={`rounded-3xl border border-rose-50 bg-white p-4 transition-opacity duration-300 sm:p-5 ${refreshing ? "opacity-70" : "opacity-100"}`}>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-sm font-medium text-[#272847]">
              <LordIcon src="student-cap" size={17} trigger="hover" colors="primary:#45465f,secondary:#9b9cb0" />
              Monthly Active Student
            </h2>
            <div className="flex items-center gap-2">
              {refreshing && <span role="status" className="inline-flex items-center gap-1.5 text-xs text-zinc-500"><span aria-hidden className="h-3 w-3 animate-spin rounded-full border-2 border-rose-200 border-t-rose-600" />Memuat {year}…</span>}
              <select aria-label="Tahun grafik student aktif" value={year} onChange={(event) => setYear(Number(event.target.value))} className="rounded-full bg-gradient-to-r from-[#f21a45] to-[#d9153f] px-3 py-1.5 text-xs font-medium text-white outline-none">
                {Array.from({ length: 6 }, (_, index) => jakartaYear() - index).map((optionYear) => <option key={optionYear} value={optionYear} className="bg-white text-zinc-800">{optionYear}</option>)}
              </select>
            </div>
          </div>
          <div className="flex h-[205px] gap-3">
            <div className="flex w-8 flex-col justify-between pb-7 pt-1 text-right text-[10px] text-zinc-400">
              {chartScale.ticks.map((tick, index) => <span key={`${tick}-${index}`}>{tick}</span>)}
            </div>
            <div className="relative flex min-w-0 flex-1 flex-col">
              <div className="absolute inset-x-0 bottom-7 top-1 flex flex-col justify-between">
                {chartScale.ticks.map((tick, index) => <span key={`${tick}-${index}`} className="border-t border-zinc-100" />)}
              </div>
              <div className="relative flex min-h-0 flex-1 items-end justify-around gap-1 px-1">
                {MONTHS.map((month, index) => {
                  const value = data?.monthlyActiveStudents[index] ?? 0;
                  const height = value ? Math.min(Math.max((value / chartScale.max) * 100, 3), 100) : 0;
                  return <div key={month} className="flex h-full min-w-0 flex-1 items-end justify-center">
                    <div title={`${value} student aktif`} className={`w-full max-w-6 rounded-t-md transition-[height] duration-500 ease-out ${index === new Date().getMonth() && year === jakartaYear() ? "bg-gradient-to-b from-[#ff6578] to-[#ed1644]" : "bg-[#ff9caf]"}`} style={{ height: `${height}%` }} />
                  </div>;
                })}
              </div>
              <div className="relative flex justify-around gap-1 pt-2 text-[9px] text-zinc-400 sm:text-[10px]">
                {MONTHS.map((month) => <span key={month} className="min-w-0 flex-1 text-center">{month}</span>)}
              </div>
            </div>
          </div>
        </article>

        <article className="flex flex-col rounded-3xl border border-rose-50 bg-white p-4 sm:p-5">
          <h2 className="flex items-center gap-2 border-b border-zinc-200 pb-3 text-sm font-medium text-[#272847]">
            <LordIcon src="info-circle" size={17} trigger="hover" colors="primary:#45465f,secondary:#9b9cb0" />
            Needs Action
          </h2>
          <div className="mt-2 flex flex-col gap-2 overflow-auto">
            {loading && <p className="py-4 text-center text-xs text-zinc-400">Memuat tindak lanjut…</p>}
            {!loading && data?.needsAction.trainingRequests.length === 0 && <p className="py-4 text-center text-xs text-zinc-500">There are no follow-up actions at this time.</p>}
            {data?.needsAction.trainingRequests.map((item) => (
              <Link key={item.id} href={`/admin/trainings?tab=requested&requestFormId=${encodeURIComponent(item.id)}`} className="group flex items-start gap-2 rounded-2xl border border-rose-100 bg-[#fffafb] p-2.5 transition-colors hover:bg-rose-50">
                <LordIcon src="bookmark" size={15} trigger="hover" colors="primary:#ff3157,secondary:#ff3157" className="mt-0.5 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[11px] font-medium text-rose-600">Training request not viewed</span>
                  <span className="mt-0.5 block text-[9px] leading-3 text-zinc-500">{item.requestFormNumber} · {item.title} · {item.accountName} needs approval.</span>
                </span>
                <span aria-hidden className="mt-0.5 text-lg leading-4 text-zinc-400 group-hover:translate-x-0.5">›</span>
              </Link>
            ))}
          </div>
        </article>
      </section>

      <section className="rounded-3xl border border-rose-50 bg-white p-4 sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-sm font-medium text-[#272847]">
            <LordIcon src="bookmark" size={17} trigger="hover" colors="primary:#45465f,secondary:#9b9cb0" />
            Running Training
          </h2>
          <Link href="/admin/trainings" className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#f21a45] to-[#d9153f] px-3 py-1.5 text-[10px] font-medium text-white hover:brightness-105">View All Training <span aria-hidden>→</span></Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-separate border-spacing-0 text-left text-sm text-zinc-600">
            <thead><tr className="bg-[#f7f6f6] text-xs uppercase text-[#45465F]">{["Code", "Course & Trainer", "Type", "Date Session", "Room", "Status", "Action"].map((label, index) => <th key={label} className={`px-3 py-3 font-medium ${index === 0 ? "rounded-l-xl" : ""} ${index === 6 ? "rounded-r-xl" : ""}`}>{label}</th>)}</tr></thead>
            <tbody>
              {loading && <tr><td colSpan={7} className="px-2 py-8 text-center text-zinc-400">Memuat training…</td></tr>}
              {!loading && data?.runningTrainings.length === 0 && <tr><td colSpan={7} className="px-2 py-8 text-center text-zinc-400">There are currently no training sessions taking place.</td></tr>}
              {data?.runningTrainings.map((training) => (
                <tr key={training.id} className="border-b border-rose-50 [&>td]:border-b [&>td]:border-rose-50">
                  <td className="whitespace-nowrap px-3 py-3">{training.code}</td>
                  <td className="px-3 py-3"><span className="block font-medium text-rose-600">{training.trainerName}</span><span className="mt-0.5 block">{training.courseName}</span><span className="mt-1 flex items-center gap-1 text-xs text-rose-600"><LordIcon src="people" size={14} />{training.participantCount} Participant</span></td>
                  <td className="px-3 py-3"><Badge variant={training.type.includes("PUBLIC") ? "warning" : "neutral"}>{training.type.replaceAll("_", " ")}</Badge></td>
                  <td className="px-3 py-3"><span className="block font-medium text-rose-600">{training.sessionCount} Sessions</span><span className="mt-1 block max-w-36 leading-5">{training.sessionDates.join(", ") || "-"}</span></td>
                  <td className="px-3 py-3">{training.roomName}</td>
                  <td className="px-3 py-3"><Badge variant="success" showDot>Running</Badge></td>
                  <td className="px-3 py-3"><Link href={`/admin/trainings?trainingId=${encodeURIComponent(training.id)}`} className="inline-flex items-center gap-1 rounded-full border border-rose-100 px-3 py-2 text-xs text-[#45465F] hover:bg-rose-50"><LordIcon src="eye" size={14} />Training Detail</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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

  return "No Business Role Assigned";
}

export default function DashboardPage() {
  const { keycloak, availableRoles, activeRole } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (activeRole === ROLES.TRAINER) router.replace("/trainer/my-class-list");
  }, [activeRole, router]);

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

  if (activeRole === ROLES.ADMIN) {
    return <AppShell title="Dashboard"><AdminDashboard /></AppShell>;
  }

  if (activeRole === ROLES.TRAINER) return null;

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
