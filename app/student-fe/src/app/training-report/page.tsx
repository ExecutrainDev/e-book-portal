"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge } from "@mis/ui/badge";
import { EmptyState } from "@mis/ui/empty-state";
import { StudentPortalShell } from "@/components/student-portal-shell";
import { useStudentPortalAuth } from "@/providers/student-portal-auth-provider";
import { createApiClient } from "@mis/api-client";

const request = createApiClient(process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://api.localhost:4000");
type TrainingReport = { trainingId: string; classCode: string; year: number; courseName: string; requestFormNumber: string | null; trainerNote: string };

export default function TrainingReportPage() {
  const { keycloak, activeRole } = useStudentPortalAuth();
  const [items, setItems] = useState<TrainingReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!activeRole) return;
    setLoading(true);
    try {
      await keycloak.updateToken(30);
      const result = await request<{ items: TrainingReport[] }>("/api/v1/external/me/training-reports", keycloak.token!, activeRole);
      setItems(result.items ?? []);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load Training Reports");
    } finally {
      setLoading(false);
    }
  }, [activeRole, keycloak]);

  useEffect(() => { void load(); }, [load]);

  return (
    <StudentPortalShell title="Training Report">
      <section className="flex flex-col gap-5 rounded-3xl border border-rose-50 bg-white p-5 shadow-sm">
        <header className="flex flex-col gap-1">
          <h1 className="text-2xl font-medium text-gray-600">Training Report</h1>
          <p className="text-sm text-zinc-500">Reports for completed Private Training assigned to your Account.</p>
        </header>
        {error ? <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p> : null}
        {loading ? (
          <div className="py-12 text-center text-sm text-zinc-500">Loading Training Reports...</div>
        ) : items.length === 0 ? (
          <EmptyState description="No completed Private Training reports are available for your assigned Accounts." />
        ) : (
          <div className="flex flex-col gap-4">
            {items.map(item => (
              <article key={item.trainingId} className="flex flex-col gap-3 rounded-2xl border border-rose-100 bg-neutral-50 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-1">
                    <h2 className="text-lg font-medium text-gray-700">{item.courseName}</h2>
                    <p className="text-sm text-zinc-500">Class Code: {item.classCode} · {item.year}</p>
                  </div>
                  <Badge variant="success" showDot={false}>Completed</Badge>
                </div>
                {item.requestFormNumber ? <p className="text-xs font-medium text-zinc-500">Request Form: {item.requestFormNumber}</p> : null}
                <div className="rounded-xl border border-blue-200 bg-blue-50 p-3">
                  <h3 className="mb-1 text-sm font-medium text-blue-800">Trainer Note</h3>
                  <p className="whitespace-pre-wrap text-sm leading-6 text-gray-700">{item.trainerNote}</p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </StudentPortalShell>
  );
}
