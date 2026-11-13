export type ScheduledSession = { id: string; starts_at: Date | string; ends_at: Date | string };

export function scheduledStatus(current: string, sessions: ScheduledSession[], now: Date): string {
  if (!["SCHEDULED", "ONGOING"].includes(current) || !sessions.length) return current;
  const starts = sessions.map((s) => new Date(s.starts_at).getTime());
  const ends = sessions.map((s) => new Date(s.ends_at).getTime());
  if (sessions.some((_, i) => !Number.isFinite(starts[i]) || !Number.isFinite(ends[i]) || ends[i] <= starts[i])) return current;
  if (now.getTime() >= Math.max(...ends)) return "COMPLETED";
  if (now.getTime() >= Math.min(...starts)) return "ONGOING";
  return current; // Never regress a terminal or already running class.
}

export function rfCompletionReady(
  status: string,
  courses: Array<{ course_id: string | null; amount_student: number; allocated_student: number }>,
  trainings: Array<{ course_id: string; expected_students: number | null; status: string; sessions: ScheduledSession[] }>,
  now: Date,
) {
  return status === "APPROVED" && courses.length > 0 && trainings.length > 0 &&
    courses.every((course) => course.amount_student > 0 && course.allocated_student === course.amount_student &&
      trainings.filter((t) => t.course_id === course.course_id).reduce((sum, t) => sum + Number(t.expected_students ?? 0), 0) === course.amount_student) &&
    trainings.every((t) => t.status === "COMPLETED" && t.sessions.length > 0 && t.sessions.every((s) =>
      new Date(s.ends_at).getTime() <= now.getTime() && new Date(s.starts_at).getTime() < new Date(s.ends_at).getTime()));
}

export function participantEligibility(
  rfReady: boolean, sessionIds: string[],
  attendance: Array<{ session_id: string; status: string }>,
  assessments: Array<{ id: string; kind: string; questions?: unknown[] }>,
  submittedAssessmentIds: string[],
  testsRequired = true,
) {
  const present = new Set(attendance.filter((a) => a.status === "PRESENT" || a.status === "LATE").map((a) => a.session_id));
  const submitted = new Set(submittedAssessmentIds);
  const attendanceCount = sessionIds.filter((id) => present.has(id)).length;
  const submittedCount = assessments.filter((a) => submitted.has(a.id)).length;
  const testsConfigured = !testsRequired || (assessments.some((a) => a.kind === "PRE_TEST" && (a.questions?.length ?? 0) > 0) && assessments.some((a) => a.kind === "POST_TEST" && (a.questions?.length ?? 0) > 0));
  const reasons: string[] = [];
  if (!rfReady) reasons.push("All Training batches in this Request Form must be fully allocated and completed.");
  if (!sessionIds.length || attendanceCount * 2 < sessionIds.length) reasons.push("At least 50% session attendance is required.");
  if (!testsConfigured) reasons.push("Pre-test and post-test records are not available for this Training.");
  else if (testsRequired && submittedCount !== assessments.length) reasons.push("Complete every pre-test and post-test.");
  return { eligible: reasons.length === 0, reasons, attendanceCount, sessionCount: sessionIds.length, submittedCount, assessmentCount: assessments.length, testsConfigured };
}

// DECIMAL(19,4) arithmetic: preserve rupiah precision without floating-point multiplication.
export function multiplyPrice(unitPrice: string, quantity: number): string {
  if (!/^\d{1,15}(?:\.\d{1,4})?$/.test(unitPrice) || !Number.isSafeInteger(quantity) || quantity < 1) throw new Error("Invalid invoice price or quantity");
  const [whole, fraction = ""] = unitPrice.split(".");
  const value = (BigInt(whole) * 10000n + BigInt(fraction.padEnd(4, "0"))) * BigInt(quantity);
  if (value > 9999999999999999999n) throw new Error("Invoice total exceeds supported precision");
  return `${value / 10000n}.${String(value % 10000n).padStart(4, "0")}`;
}
