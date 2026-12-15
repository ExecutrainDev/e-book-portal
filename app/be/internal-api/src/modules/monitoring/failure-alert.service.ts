import { SystemMonitorAlert } from "../../database/models/system-monitor-alert.model";

export type FailureAlert = {
  service: string;
  requestId: string;
  method: string;
  path: string;
  statusCode: number;
  occurrences: number;
  windowMinutes: number;
  summary?: string;
};

/** Store only the alert summary; full error context stays in structured service logs. */
export async function recordCriticalAlert(alert: FailureAlert): Promise<void> {
  await SystemMonitorAlert.create({
    service: alert.service.slice(0, 80),
    request_id: alert.requestId.slice(0, 100),
    method: alert.method.slice(0, 12),
    path: alert.path.split("?")[0].slice(0, 300),
    status_code: alert.statusCode,
    occurrences: alert.occurrences,
    window_minutes: alert.windowMinutes,
    summary: alert.summary?.slice(0, 400) ?? null,
    created_at: new Date(),
  });
}
