"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@mis/ui/button";
import { AppShell } from "@/components/layout/app-shell";
import { useSystemMonitorApi } from "@/hooks/use-system-monitor-api";

type SystemAlert = {
  id: string;
  service: string;
  request_id: string;
  method: string;
  path: string;
  status_code: number;
  occurrences: number;
  window_minutes: number;
  summary: string | null;
  created_at: string;
};

type AlertResponse = { items: SystemAlert[]; page: number; total: number; totalPages: number };
const emptyResult: AlertResponse = { items: [], page: 1, total: 0, totalPages: 0 };

function displayDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export default function SystemMonitoringPage() {
  const systemMonitorRequest = useSystemMonitorApi();
  const [result, setResult] = useState<AlertResponse>(emptyResult);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await systemMonitorRequest("/api/v1/admin/system-monitoring/alerts?page=1&pageSize=50");
      if (!response.ok) {
        const body = await response.json().catch(() => ({})) as { error?: { message?: string; requestId?: string }; message?: string };
        throw new Error(body.error?.message ?? body.message ?? `Could not load monitoring data (${response.status})`);
      }
      setResult(await response.json() as AlertResponse);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load monitoring data.");
    } finally {
      setLoading(false);
    }
  }, [systemMonitorRequest]);

  useEffect(() => { void loadAlerts(); }, [loadAlerts]);
  useEffect(() => {
    const timer = window.setInterval(() => void loadAlerts(), 30_000);
    return () => window.clearInterval(timer);
  }, [loadAlerts]);

  return (
    <AppShell title="System Monitoring">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold text-zinc-950">System Monitoring</h1>
          <p className="mt-1 text-sm text-zinc-600">Critical error alerts and service health for technical teams.</p>
        </div>
        <Button onClick={() => void loadAlerts()} leftIcon={<RefreshCw size={16} />} disabled={loading}>Refresh</Button>
      </div>

      <section className="mt-6 rounded-3xl border border-rose-50 bg-white p-5">
        <p className="text-sm text-zinc-500">Recorded alerts</p>
        <p className="mt-1 text-3xl font-semibold text-zinc-950">{result.total}</p>
      </section>

      {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <section className="mt-5 overflow-x-auto rounded-3xl border border-rose-50 bg-white">
        <div className="flex items-center justify-between px-5 py-4 text-sm text-zinc-600">
          <span>{loading ? "Loading alerts..." : `${result.items.length} recent alerts`}</span>
          <span>Refreshes automatically every 30 seconds</span>
        </div>
        <table className="w-full min-w-[1000px] border-collapse text-left text-sm">
          <thead className="border-b border-[#E9E9E9] bg-neutral-100 text-zinc-600">
            <tr>{["Time", "Service", "Error", "Frequency", "Summary", "Request ID"].map((heading) => <th key={heading} className="px-4 py-3 font-medium">{heading}</th>)}</tr>
          </thead>
          <tbody>
            {!loading && result.items.length === 0 && <tr><td className="px-4 py-10 text-center text-zinc-500" colSpan={6}>No critical error alerts have been recorded.</td></tr>}
            {result.items.map((alert) => (
              <tr key={alert.id} className="border-t border-rose-50 align-top text-zinc-700">
                <td className="whitespace-nowrap px-4 py-3">{displayDate(alert.created_at)}</td>
                <td className="px-4 py-3 font-medium">{alert.service}</td>
                <td className="px-4 py-3"><span className="font-medium">HTTP {alert.status_code}</span><span className="block text-xs text-zinc-500">{alert.method} {alert.path}</span></td>
                <td className="whitespace-nowrap px-4 py-3">{alert.occurrences} times / {alert.window_minutes} minutes</td>
                <td className="max-w-sm whitespace-pre-wrap px-4 py-3">{alert.summary ?? "Repeated errors detected. Use the Request ID to find the service logs."}</td>
                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs">{alert.request_id}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </AppShell>
  );
}
