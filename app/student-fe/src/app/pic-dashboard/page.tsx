"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ROLES } from "@mis/shared-types";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { DataTable, type DataTableColumn } from "@mis/ui/data-table";
import { IconButton } from "@mis/ui/icon-button";
import { LordIcon, type LordIconName } from "@mis/ui/lord-icon";
import { createApiClient } from "@mis/api-client";
import { StudentPortalShell } from "@/components/student-portal-shell";
import { useStudentPortalAuth } from "@/providers/student-portal-auth-provider";

const api = createApiClient(process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://api.localhost:4000");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
type Row = { id: string; participantName: string; courseName: string; classType: string; dateSession: string; attendance: string; evaluation: string; certificate: string };

export default function PicDashboardPage() {
  const router = useRouter();
  const { keycloak, activeRole } = useStudentPortalAuth();
  const [account, setAccount] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (activeRole !== ROLES.PIC || !keycloak.token) return;
    let cancelled = false;
    void (async () => {
      try {
        await keycloak.updateToken(30);
        const result = await api<{ accountName: string | null; items: Array<{ id: string; participantName: string; courseName: string; classType: string; sessions: Array<{ startsAt: string }>; attendancePresent: number; attendanceTotal: number; evaluation: string; certificate: string }> }>("/api/v1/external/me/training-account", keycloak.token!, ROLES.PIC);
        if (cancelled) return;
        setAccount(result.accountName);
        setRows(result.items.map(row => ({ id: row.id, participantName: row.participantName, courseName: row.courseName, classType: row.classType, dateSession: row.sessions.map(s => new Date(s.startsAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" })).join(", "), attendance: `${row.attendancePresent}/${row.attendanceTotal}`, evaluation: row.evaluation, certificate: row.certificate })));
      } catch (error) { console.error("Could not load PIC dashboard", error); }
      finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [activeRole, keycloak]);

  const running = rows.filter(row => row.certificate !== "Issued").length;
  const finished = rows.filter(row => row.certificate === "Issued").length;
  const needsAction = rows.filter(row => row.evaluation === "Not Filled");
  const monthly = MONTHS.map((_, month) => rows.filter(row => row.dateSession && new Date(row.dateSession.split(",")[0]).getMonth() === month).length);
  const columns: DataTableColumn<Row>[] = [
    { key: "participant", header: "PARTICIPANT", render: row => row.participantName },
    { key: "course", header: "COURSE", render: row => row.courseName },
    { key: "type", header: "CLASS TYPE", render: row => <Badge variant={row.classType === "Public" ? "warning" : "info"} showDot>{row.classType}</Badge> },
    { key: "date", header: "DATE SESSION", render: row => row.dateSession || "-" },
    { key: "attendance", header: "ATTENDANCE", render: row => row.attendance },
    { key: "evaluation", header: "EVALUATION", render: row => <Badge variant={row.evaluation === "Filled" ? "success" : "neutral"} showDot>{row.evaluation}</Badge> },
    { key: "certificate", header: "CERTIFICATE", render: row => row.certificate },
    { key: "action", header: "ACTION", render: () => <IconButton icon="eye" label="View Training Account" onClick={() => router.push("/training-account")} /> },
  ];

  return <StudentPortalShell title="PIC Dashboard"><div className="flex flex-col gap-6 font-sans">
    <section className="rounded-3xl border border-rose-50 bg-white p-5"><div className="flex items-center gap-3"><h1 className="text-3xl font-medium text-gray-600">PIC Dashboard</h1><Badge variant="info">{account ?? "My Account"}</Badge></div><p className="mt-1 text-sm text-zinc-600">Monitor trainings and track participant progress effortlessly in one place.</p></section>
    <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">{[["Signed Participant",rows.length,"Under My Account","people"],["Running Class",running,"Under My Account","bookmark"],["Finished Class",finished,`On ${new Date().getFullYear()}`,"badge-check"],["Average Satisfaction","-","From evaluations","star"]].map(([label,value,note,icon])=><article key={String(label)} className="rounded-3xl border border-rose-500 bg-white p-4"><div className="flex items-center gap-2 text-sm text-slate-600"><LordIcon src={icon as LordIconName} size={18}/>{label}</div><div className="mt-1 text-3xl text-rose-600">{loading?"—":value}</div><p className="text-sm">{note}</p></article>)}</section>
    <section className="grid gap-4 xl:grid-cols-[1.65fr_.8fr]"><article className="rounded-3xl border border-rose-50 bg-white p-5"><h2 className="mb-4 font-medium">Monthly Training Participant</h2><div className="flex h-64 items-end justify-around border-b border-zinc-100">{monthly.map((value,index)=><div key={index} className="flex h-full flex-1 flex-col items-center justify-end gap-2"><div className="w-7 rounded-t-md bg-rose-300" style={{height:`${Math.max(value*12,3)}%`}}/><span className="text-xs text-zinc-400">{MONTHS[index]}</span></div>)}</div></article><article className="rounded-3xl border border-rose-50 bg-white p-5"><h2 className="mb-3 border-b pb-3 font-medium">Needs Action</h2>{needsAction.length?needsAction.slice(0,4).map(row=><div key={row.id} className="mb-2 rounded-2xl border border-rose-100 bg-rose-50/30 p-3"><p className="text-sm text-rose-600">Has not Taken Evaluation</p><p className="text-xs text-zinc-500">{row.participantName} · {row.courseName}</p><Button size="sm" className="mt-2 w-full" onClick={()=>router.push("/training-account")}>View Training Account</Button></div>):<p className="text-sm text-zinc-500">No action needed.</p>}</article></section>
    <section className="rounded-3xl border border-rose-50 bg-white p-5"><div className="mb-4 flex items-center justify-between"><h2 className="font-medium">Training Under My Account</h2><Button size="sm" onClick={()=>router.push("/training-account")}>View Training Account</Button></div><DataTable columns={columns} rows={rows.slice(0,8)} getRowKey={row=>row.id} caption="Training under my account" emptyMessage={loading?"Loading training…":"No training found."}/></section>
  </div></StudentPortalShell>;
}
