"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { Dropdown } from "@mis/ui/dropdown";
import { EmptyState } from "@mis/ui/empty-state";
import { LordIcon } from "@mis/ui/lord-icon";
import { useApi } from "@/hooks/use-api";

type MonitorStatus = "PRESENT" | "LATE" | "ABSENT" | "WAITING" | "SUBMITTED" | "NOT_SUBMITTED" | "NOT_CONFIGURED";

type SalesMonitoringParticipant = {
  id: string;
  name: string;
  attendance: Array<{ sessionId: string; status: MonitorStatus }>;
  evaluationStatus: "SUBMITTED" | "NOT_SUBMITTED";
  preTest: { status: "SUBMITTED" | "NOT_SUBMITTED" | "NOT_CONFIGURED"; score: number | null };
  postTest: { status: "SUBMITTED" | "NOT_SUBMITTED" | "NOT_CONFIGURED"; score: number | null };
};

type SalesMonitoringTraining = {
  id: string;
  name: string;
  courseName: string;
  classCode: string;
  status: string;
  trainingType: string;
  sessions: Array<{ id: string; number: number; startsAt: string }>;
  participants: SalesMonitoringParticipant[];
};

type SalesMonitoringResponse = {
  requestForm: { id: string; number: string };
  items: SalesMonitoringTraining[];
};

const attendanceLabel: Record<MonitorStatus, string> = {
  PRESENT: "Present",
  LATE: "Late",
  ABSENT: "Absent",
  WAITING: "Waiting",
  SUBMITTED: "Submitted",
  NOT_SUBMITTED: "Not submitted",
  NOT_CONFIGURED: "Not configured",
};

function attendanceVariant(status: MonitorStatus) {
  if (status === "PRESENT") return "success" as const;
  if (status === "LATE") return "warning" as const;
  if (status === "ABSENT") return "danger" as const;
  return "neutral" as const;
}

function formatSessionDate(value: string) {
  return new Date(value).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).toUpperCase();
}

function TestResult({ result }: { result: SalesMonitoringParticipant["preTest"] }) {
  const label = attendanceLabel[result.status];
  return (
    <div className="flex flex-col items-start gap-1">
      <Badge variant={result.status === "SUBMITTED" ? "info" : "neutral"} showDot>
        {label}
      </Badge>
      {result.status === "SUBMITTED" && (
        <span className="text-xs font-medium text-zinc-600">{result.score ?? "-"}/100</span>
      )}
    </div>
  );
}

export default function SalesMonitoringClassPage() {
  const searchParams = useSearchParams();
  const requestFormId = searchParams.get("requestFormId");
  const requestedTrainingId = searchParams.get("trainingId");
  const api = useApi();
  const [data, setData] = useState<SalesMonitoringResponse | null>(null);
  const [selectedTrainingId, setSelectedTrainingId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!requestFormId) {
      setError("Request Form reference is missing.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const response = await api<SalesMonitoringResponse>(`/api/v1/internal/request-forms/${requestFormId}/monitoring`);
      setData(response);
      const preferredTraining = response.items.some((item) => item.id === requestedTrainingId)
        ? requestedTrainingId!
        : "";
      setSelectedTrainingId(preferredTraining);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load class monitoring data.");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [api, requestFormId, requestedTrainingId]);

  useEffect(() => {
    void load();
  }, [load]);

  const trainingOptions = useMemo(() => [
    { label: "All Training", value: "" },
    ...(data?.items ?? []).map((item) => ({
      label: `${item.classCode} | ${item.courseName}`,
      value: item.id,
    })),
  ], [data]);
  const visibleTrainings = useMemo(
    () => (data?.items ?? []).filter((item) => !selectedTrainingId || item.id === selectedTrainingId),
    [data, selectedTrainingId],
  );

  return (
    <AppShell title="Sales | Monitoring Class">
      <div className="flex flex-col gap-6">
        <section className="flex flex-col justify-between gap-4 rounded-3xl border border-rose-50 bg-white p-5 shadow-sm lg:flex-row lg:items-center">
          <div className="flex flex-wrap items-center gap-4">
            <div>
              <h1 className="text-3xl font-medium text-gray-600 font-sans">Monitoring Class</h1>
              <p className="mt-1 text-sm text-zinc-600">Request Form {data?.requestForm.number ?? ""}</p>
            </div>
            {loading ? (
              <div className="h-10 w-80 animate-pulse rounded-full bg-neutral-100" />
            ) : data?.items.length ? (
              <Dropdown
                label="Training"
                value={selectedTrainingId}
                onChange={setSelectedTrainingId}
                options={trainingOptions}
                containerClassName="w-80 sm:w-96"
              />
            ) : null}
          </div>
          <Button variant="ghost" leftIcon="arrow-left" onClick={() => window.history.back()}>
            Back to Form
          </Button>
        </section>

        {error ? (
          <section role="alert" className="rounded-3xl border border-red-300 bg-red-50 p-5 text-sm text-red-700">{error}</section>
        ) : loading ? (
          <section className="h-64 animate-pulse rounded-3xl border border-rose-50 bg-white" />
        ) : !data?.items.length ? (
          <section className="rounded-3xl border border-rose-50 bg-white p-8">
            <EmptyState description="No Training is connected to this approved form yet." />
          </section>
        ) : (
          <div className="flex flex-col gap-6">
            {visibleTrainings.map((selectedTraining) => (
              <div key={selectedTraining.id} className="flex flex-col gap-6">
            <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-rose-50 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-full bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white">
                  <LordIcon src="book" size={20} colors="primary:#ffffff,secondary:#ffffff" />
                </span>
                <div>
                  <h2 className="text-xl font-medium text-gray-600">{selectedTraining.courseName}</h2>
                  <p className="text-sm text-zinc-500">{selectedTraining.classCode} · {selectedTraining.trainingType.replaceAll("_", " ")}</p>
                </div>
              </div>
              <Badge variant={selectedTraining.status === "COMPLETED" ? "success" : selectedTraining.status === "ONGOING" ? "info" : selectedTraining.status === "CANCELLED" ? "danger" : "warning"} showDot>
                {selectedTraining.status}
              </Badge>
            </section>

            <section className="flex flex-col gap-4 rounded-3xl border border-rose-50 bg-white p-5 shadow-sm">
              <div>
                <h3 className="text-lg font-medium text-gray-600">Student Progress</h3>
                <p className="text-sm text-zinc-500">Attendance, evaluation, and test progress for students on this form.</p>
              </div>
              <div className="overflow-x-auto rounded-xl border border-[#E9E9E9]">
                {selectedTraining.participants.length ? (
                  <table className="w-full min-w-[980px] text-left text-sm font-sans">
                    <thead className="border-b border-[#E9E9E9] bg-neutral-100 text-zinc-950/60">
                      <tr>
                        <th className="px-3.5 py-3 font-normal uppercase">Student</th>
                        {selectedTraining.sessions.map((session) => (
                          <th key={session.id} className="px-3.5 py-3 font-normal uppercase">
                            <span className="block text-[11px] text-zinc-950/40">Session {session.number}</span>
                            <span className="text-sm">{formatSessionDate(session.startsAt)}</span>
                          </th>
                        ))}
                        <th className="px-3.5 py-3 font-normal uppercase">Evaluation</th>
                        <th className="px-3.5 py-3 font-normal uppercase">Pre-test</th>
                        <th className="px-3.5 py-3 font-normal uppercase">Post-test</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E9E9E9]">
                      {selectedTraining.participants.map((participant) => (
                        <tr key={participant.id} className="transition-colors hover:bg-neutral-50/50">
                          <td className="px-3.5 py-3 font-medium text-zinc-950/70">{participant.name}</td>
                          {selectedTraining.sessions.map((session) => {
                            const attendance = participant.attendance.find((item) => item.sessionId === session.id);
                            const status = attendance?.status ?? "WAITING";
                            return <td key={session.id} className="px-3.5 py-3"><Badge variant={attendanceVariant(status)} showDot={false}>{attendanceLabel[status]}</Badge></td>;
                          })}
                          <td className="px-3.5 py-3"><Badge variant={participant.evaluationStatus === "SUBMITTED" ? "info" : "neutral"} showDot>{attendanceLabel[participant.evaluationStatus]}</Badge></td>
                          <td className="px-3.5 py-3"><TestResult result={participant.preTest} /></td>
                          <td className="px-3.5 py-3"><TestResult result={participant.postTest} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <EmptyState description="No students assigned to this Training." />
                )}
              </div>
            </section>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
