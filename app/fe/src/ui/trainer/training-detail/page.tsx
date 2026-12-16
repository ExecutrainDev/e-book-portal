"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Building2, CalendarDays, Clock3, FileText, Users, Video } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useApi } from "@/hooks/use-api";
import { formatDate } from "@/lib/date-format";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";

type TrainingDetail = {
  training: { id: string; name: string; courseName: string; trainingType: string; status: string; expectedStudents: number | null; canEdit: boolean };
  sessions: Array<{ id: string; sessionNumber: number; startsAt: string; endsAt: string; agenda: string | null; classLocation: string | null; zoomUrl: string | null; roomBookings: Array<{ roomName: string | null; roomCapacity: number | null; startTime: string; endTime: string }> }>;
};
const typeLabel: Record<string, string> = { PUBLIC: "Public", PRIVATE: "Private", INHOUSE: "In-house", ONLINE_PUBLIC: "Online Public", ONLINE_PRIVATE: "Online Private" };
const dateInJakarta = (value: string) => {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(value));
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
};
const timeInJakarta = (value: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(value));

export default function TrainerTrainingDetailPage() {
  const api = useApi();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const [detail, setDetail] = useState<TrainingDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api<TrainingDetail>(`/api/v1/internal/trainers/me/trainings/${params.id}/detail`)
      .then((result) => {
        if (!active) return;
        if (!result.training.canEdit) {
          if (result.training.status === "ONGOING" || result.training.status === "COMPLETED") {
            router.replace(`/trainer/monitor-class?trainingId=${result.training.id}`);
          } else {
            router.replace("/trainer/my-class-list");
          }
          return;
        }
        setDetail(result);
      })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Could not load the assigned Training."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [api, params.id, router]);

  return <AppShell title="My Class | Session Plan">
    <div className="flex flex-col gap-6">
      <Button variant="ghost" leftIcon={<ArrowLeft size={18}/>} onClick={() => router.push("/trainer/calendar")} className="w-fit">Back to Trainer Calendar</Button>
      {loading && <p role="status" className="rounded-3xl border border-rose-50 bg-white p-8 text-center text-sm text-zinc-500">Loading Session Plan...</p>}
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {detail && <>
        <section className="rounded-3xl border border-rose-50 bg-white p-5">
          <p className="text-sm text-zinc-500">Assigned Training</p>
          <h1 className="mt-1 text-3xl font-medium text-gray-600">{detail.training.name}</h1>
          <p className="mt-1 text-base font-medium text-rose-600">{detail.training.courseName}</p>
          <div className="mt-4 flex flex-wrap items-center gap-2"><Badge variant="neutral">Type: {typeLabel[detail.training.trainingType] ?? detail.training.trainingType}</Badge><Badge variant={detail.training.status === "ONGOING" ? "warning" : "success"} showDot>{detail.training.status === "ONGOING" ? "Running" : detail.training.status}</Badge><span className="flex items-center gap-1 text-sm text-rose-600"><Users size={16}/>{detail.training.expectedStudents ?? "-"} Students</span></div>
        </section>
        <section className="rounded-3xl border border-rose-50 bg-white p-5"><h2 className="mb-4 text-xl font-medium text-rose-600">Session Plan</h2>
          <div className="space-y-3">{detail.sessions.map((session) => <article key={session.id} className="rounded-xl border border-rose-50 bg-neutral-50 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-medium text-gray-600">Session #{session.sessionNumber}</h3><p className="mt-1 flex items-center gap-2 text-sm text-zinc-600"><CalendarDays size={16} className="text-rose-600"/>{formatDate(dateInJakarta(session.startsAt))}</p></div><p className="flex items-center gap-2 text-sm text-zinc-600"><Clock3 size={16} className="text-rose-600"/>{timeInJakarta(session.startsAt)}–{timeInJakarta(session.endsAt)}</p></div>
            {session.agenda && <p className="mt-3 flex items-start gap-2 text-sm text-gray-600"><FileText size={16} className="mt-0.5 shrink-0 text-rose-600"/>{session.agenda}</p>}
            {session.roomBookings.map((booking, index) => <p key={index} className="mt-3 flex items-center gap-2 text-sm text-gray-600"><Building2 size={16} className="text-rose-600"/>{booking.roomName ?? "Training location"}{booking.roomCapacity ? ` · ${booking.roomCapacity} Capacity` : ""} · {booking.startTime.slice(0, 5)}–{booking.endTime.slice(0, 5)}</p>)}
            {session.classLocation === "ONLINE" && session.zoomUrl && <a href={session.zoomUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-rose-600"><Video size={16}/>Join session</a>}
            {session.classLocation && session.classLocation !== "ONLINE" && <p className="mt-3 flex items-center gap-2 text-sm text-gray-600"><Building2 size={16} className="text-rose-600"/>{session.classLocation === "HYBRID" ? "Hybrid" : "In person"}</p>}
          </article>)}{!detail.sessions.length && <p className="py-8 text-center text-sm text-zinc-500">No sessions are assigned to this Training.</p>}</div>
        </section>
      </>}
    </div>
  </AppShell>;
}
