import { backgroundFailure } from "../monitoring/background-failure";
import { recordExpiredAttendance } from "./attendance.service";

const INTERVAL_MS = 15_000;

export function startAttendanceAbsentWorker() {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await recordExpiredAttendance();
      backgroundFailure.clear("attendance-absent");
    } catch (error) {
      backgroundFailure.record("attendance-absent", error);
    } finally {
      running = false;
    }
  };

  void run();
  const timer = setInterval(() => void run(), INTERVAL_MS);
  timer.unref();
  return () => clearInterval(timer);
}
