import { createHash } from "node:crypto";

type Question = { id: string; prompt: string; choices: string[]; correctChoiceIndex?: number; imagePublicId?: string | null; imageFormat?: string | null };

export function trainingHours(instructions: string | null | undefined): { start: string; end: string } | null {
  const match = (instructions ?? "").match(/(?:^|\n)\s*Training Hours:\s*(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})/i);
  if (!match) return null;
  const startHour = Number(match[1]), startMinute = Number(match[2]), endHour = Number(match[3]), endMinute = Number(match[4]);
  if (startHour > 23 || endHour > 23 || startMinute > 59 || endMinute > 59 || startHour * 60 + startMinute >= endHour * 60 + endMinute) return null;
  return { start: `${String(startHour).padStart(2, "0")}:${String(startMinute).padStart(2, "0")}`, end: `${String(endHour).padStart(2, "0")}:${String(endMinute).padStart(2, "0")}` };
}

export function withinTrainingHours(date: Date, hours: { start: string; end: string }): boolean {
  const minutes = ((date.getUTCHours() + 7) % 24) * 60 + date.getUTCMinutes();
  const [startHour, startMinute] = hours.start.split(":").map(Number);
  const [endHour, endMinute] = hours.end.split(":").map(Number);
  return minutes >= startHour * 60 + startMinute && minutes <= endHour * 60 + endMinute;
}

/** Stable per participant and test, while keeping the answer key on the server. */
export function shuffledQuestions(questions: Question[], assessmentId: string, participantId: string) {
  const rank = (value: string) => createHash("sha256").update(`${assessmentId}:${participantId}:${value}`).digest("hex");
  return [...questions].sort((a, b) => rank(`question:${a.id}`).localeCompare(rank(`question:${b.id}`))).map(question => {
    const choices = [...question.choices].sort((a, b) => rank(`choice:${question.id}:${a}`).localeCompare(rank(`choice:${question.id}:${b}`)));
    return { ...question, choices, correctChoiceIndex: question.correctChoiceIndex === undefined ? undefined : choices.indexOf(question.choices[question.correctChoiceIndex]) };
  });
}

export function rfRequestsPrePostTest(instructions: string | null | undefined): boolean {
  return /^(?:Pre & Post Test(?: \(Level 2 Evaluation\))?|Ada Pre dan Post Test \(Evaluasi Level 2\)):\s*Yes$/im.test(instructions ?? "");
}

export function isTestOpen(status: string, opensAt: Date | null, closesAt: Date | null, now: Date): boolean {
  return status === "PUBLISHED" && Boolean(opensAt && closesAt && now >= opensAt && now < closesAt);
}

export function publicQuestion(question: Question, imageUrl: string | null) {
  return { id: question.id, prompt: question.prompt, choices: question.choices, imageUrl };
}

export function scoreAnswers(questions: Question[], answers: Record<string, string>): number {
  if (!questions.length || questions.some(question => question.correctChoiceIndex === undefined)) throw new Error("Test answer key is incomplete");
  const correct = questions.filter(question => question.choices[question.correctChoiceIndex!] === answers[question.id]).length;
  return Math.round(correct / questions.length * 100);
}
