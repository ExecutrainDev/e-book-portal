"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@mis/ui/button";
import { Checkbox } from "@mis/ui/checkbox";
import { DatePicker } from "@mis/ui/date-picker";
import { Dropdown } from "@mis/ui/dropdown";
import { IconButton } from "@mis/ui/icon-button";
import { Input } from "@mis/ui/input";
import { Modal } from "@mis/ui/modal";
import { useToast } from "@mis/ui/toast";
import { useApi } from "@/hooks/use-api";

type Kind = "PRE_TEST" | "POST_TEST";
type Question = {
  id: string;
  prompt: string;
  choices: string[];
  correctChoiceIndex: number | null;
  imagePublicId: string | null;
  imageFormat: string | null;
  imageUrl: string | null;
};
type Assessment = {
  id: string | null;
  kind: Kind;
  title: string;
  status: "DRAFT" | "PUBLISHED";
  opensAt: string | null;
  closesAt: string | null;
  questions: Question[];
};
type Hours = { start: string; end: string } | null;

const blankQuestion = (): Question => ({
  id: crypto.randomUUID(),
  prompt: "",
  choices: ["", ""],
  correctChoiceIndex: null,
  imagePublicId: null,
  imageFormat: null,
  imageUrl: null,
});

const jakartaParts = (value: string | null) => {
  if (!value) return { date: "", time: "" };
  if (!/[Z+-]\d{0,2}:?\d{0,2}$/.test(value)) return { date: value.slice(0, 10), time: value.slice(11, 16) };
  const shifted = new Date(new Date(value).getTime() + 7 * 60 * 60 * 1000).toISOString();
  return { date: shifted.slice(0, 10), time: shifted.slice(11, 16) };
};

const toIso = (value: string | null) => {
  const { date, time } = jakartaParts(value);
  return date && time ? new Date(`${date}T${time}:00+07:00`).toISOString() : null;
};

const timeOptions = (hours: Hours) => {
  const toMinutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
  const start = hours ? toMinutes(hours.start) : 0;
  const end = hours ? toMinutes(hours.end) : 23 * 60 + 59;
  const minutes = new Set([start, end]);
  for (let minute = Math.ceil(start / 30) * 30; minute <= end; minute += 30) minutes.add(minute);
  return [...minutes]
    .sort((a, b) => a - b)
    .map(minute => `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`);
};

const fileBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read the image"));
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.readAsDataURL(file);
  });

export function ManageTestModal({
  open,
  trainingId,
  onClose,
}: {
  open: boolean;
  trainingId: string | undefined;
  onClose: () => void;
}) {
  const api = useApi();
  const { showToast } = useToast();
  const [required, setRequired] = useState(false);
  const [hours, setHours] = useState<Hours>(null);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [lockedAt, setLockedAt] = useState<string | null>(null);
  const [active, setActive] = useState<Kind>("PRE_TEST");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!trainingId) return;
    setLoading(true);
    setError("");
    try {
      const result = await api<{ required: boolean; trainingHours: Hours; assessments: Assessment[] }>(
        `/api/v1/internal/assessments/trainings/${trainingId}`
      );
      setRequired(result.required);
      setHours(result.trainingHours);
      setAssessments(result.assessments);
      const source = result.assessments.find(item => item.kind === "PRE_TEST")?.questions ?? [];
      const publishedPre = result.assessments.find(item => item.kind === "PRE_TEST");
      setLockedAt(publishedPre?.status === "PUBLISHED" ? publishedPre.opensAt : null);
      setQuestions(source.length ? source : [blankQuestion()]);
      setActive("PRE_TEST");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load tests");
    } finally {
      setLoading(false);
    }
  }, [api, trainingId]);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  const pre = assessments.find(item => item.kind === "PRE_TEST");
  const post = assessments.find(item => item.kind === "POST_TEST");
  const current = active === "PRE_TEST" ? pre : post;
  const locked = Boolean(lockedAt && new Date(lockedAt) <= new Date());
  const editable = !locked && !busy;
  const options = useMemo(() => timeOptions(hours), [hours]);

  const timeDropdownOptions = useMemo(() => {
    const list = [...options];
    const opensTime = jakartaParts(current?.opensAt ?? null).time;
    const closesTime = jakartaParts(current?.closesAt ?? null).time;
    if (opensTime && !list.includes(opensTime)) list.push(opensTime);
    if (closesTime && !list.includes(closesTime)) list.push(closesTime);
    list.sort();
    return list.map(time => ({
      label: `${time} WIB`,
      value: time,
    }));
  }, [options, current?.opensAt, current?.closesAt]);

  if (!open) return null;

  const updateSchedule = (kind: Kind, field: "title" | "opensAt" | "closesAt", value: string) =>
    setAssessments(previous =>
      previous.map(item => (item.kind === kind ? { ...item, [field]: value } : item))
    );

  const updateDateTime = (field: "opensAt" | "closesAt", part: "date" | "time", value: string) => {
    if (!current) return;
    const prior = jakartaParts(current[field]);
    const date = part === "date" ? value : prior.date;
    const time =
      part === "time" ? value : prior.time || (field === "opensAt" ? hours?.start ?? "00:00" : hours?.end ?? "23:59");
    updateSchedule(active, field, date && time ? `${date}T${time}` : "");
  };

  const updateQuestion = (id: string, fn: (question: Question) => Question) =>
    setQuestions(previous => previous.map(question => (question.id === id ? fn(question) : question)));

  const uploadImage = async (questionId: string, file: File | undefined) => {
    if (!file || !trainingId) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 3 * 1024 * 1024) {
      setError("Choose a PNG, JPG, or WebP image up to 3 MB.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const uploaded = await api<{ imagePublicId: string; imageFormat: string; imageUrl: string }>(
        `/api/v1/internal/assessments/trainings/${trainingId}/question-image`,
        {
          method: "POST",
          body: JSON.stringify({ mimeType: file.type, contentBase64: await fileBase64(file) }),
        }
      );
      updateQuestion(questionId, question => ({ ...question, ...uploaded }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not upload image");
    } finally {
      setBusy(false);
    }
  };

  const publish = async () => {
    if (!pre || !post || !trainingId || busy) return;
    const schedules = [pre, post].map(item => ({
      title: item.title.trim(),
      opensAt: toIso(item.opensAt),
      closesAt: toIso(item.closesAt),
    }));
    const dates = schedules.flatMap(item => [item.opensAt, item.closesAt]).map(value => (value ? new Date(value) : null));
    if (
      schedules.some(item => !item.title || !item.opensAt || !item.closesAt) ||
      dates.some(value => !value || !Number.isFinite(value.getTime())) ||
      dates[0]! >= dates[1]! ||
      dates[2]! >= dates[3]! ||
      dates[2]! < dates[0]!
    ) {
      setError("Set complete schedules, with the post-test opening at or after the pre-test opens.");
      return;
    }
    if (
      !questions.length ||
      questions.some(
        q =>
          !q.prompt.trim() ||
          q.choices.length < 2 ||
          q.choices.some(choice => !choice.trim()) ||
          q.correctChoiceIndex === null ||
          q.correctChoiceIndex >= q.choices.length ||
          new Set(q.choices.map(choice => choice.trim().toLowerCase())).size !== q.choices.length
      )
    ) {
      setError("Every question needs distinct answers and one correct answer.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await api<{ assessments: Assessment[] }>(
        `/api/v1/internal/assessments/trainings/${trainingId}/publish`,
        {
          method: "PUT",
          body: JSON.stringify({
            questions: questions.map(question => ({
              id: question.id,
              prompt: question.prompt,
              choices: question.choices,
              correctChoiceIndex: question.correctChoiceIndex,
              imagePublicId: question.imagePublicId,
              imageFormat: question.imageFormat,
            })),
            pre: schedules[0],
            post: schedules[1],
          }),
        }
      );
      setAssessments(result.assessments);
      setLockedAt(result.assessments.find(item => item.kind === "PRE_TEST")?.opensAt ?? null);
      setQuestions(result.assessments.find(item => item.kind === "PRE_TEST")?.questions ?? questions);
      showToast("Both tests are published. Students can start each test when its schedule opens.");
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not publish tests");
    } finally {
      setBusy(false);
    }
  };

  const scheduleField = (field: "opensAt" | "closesAt", label: string) => {
    const parts = jakartaParts(current?.[field] ?? null);
    return (
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-gray-600">{label}</span>
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <DatePicker
              mode="single"
              value={parts.date}
              onChange={val => {
                const dateStr = Array.isArray(val) ? val[0] ?? "" : val ?? "";
                updateDateTime(field, "date", dateStr);
              }}
              placeholder="Pick date"
              disabled={!editable}
            />
          </div>
          <div className="w-36 shrink-0">
            <Dropdown
              ariaLabel={`${label} time WIB`}
              options={timeDropdownOptions}
              value={parts.time || undefined}
              onChange={val => updateDateTime(field, "time", String(val))}
              placeholder="Jam"
              disabled={!editable}
            />
          </div>
        </div>
      </div>
    );
  };

  return (
    <Modal
      open
      onClose={() => {
        if (!busy) onClose();
      }}
      className="max-h-[90vh] w-full max-w-[902px] overflow-y-auto p-5"
    >
      <div className="flex flex-col gap-6">
        <header className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-medium text-gray-600">Manage Pre / Post Test</h2>
            <p className="mt-2 text-sm text-zinc-950/60">
              One question set is used for both tests. Question and answer order varies for each student.
            </p>
          </div>
          <IconButton label="Close" icon="cross" onClick={onClose} disabled={busy} />
        </header>

        {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-600">{error}</p>}

        {loading ? (
          <p role="status">Loading tests...</p>
        ) : !required ? (
          !error && (
            <p className="rounded-xl bg-neutral-50 p-4 text-sm text-gray-600">
              This Request Form does not require a pre-test or post-test.
            </p>
          )
        ) : current ? (
          <>
            <div className="flex w-fit gap-2 rounded-full border border-rose-600 bg-neutral-50 p-1">
              {(["PRE_TEST", "POST_TEST"] as const).map(kind => (
                <Button
                  key={kind}
                  size="sm"
                  variant={active === kind ? "primary" : "ghost"}
                  onClick={() => {
                    setActive(kind);
                    setError("");
                  }}
                >
                  {kind === "PRE_TEST" ? "Pre-Test" : "Post-Test"}
                </Button>
              ))}
            </div>

            <p className="text-sm text-gray-600">
              {locked
                ? "Questions are locked because the pre-test has opened."
                : "Questions can be changed until the pre-test opens."}{" "}
              {hours ? `RF Training Hours: ${hours.start} - ${hours.end} WIB.` : "Times are shown in WIB (24-hour format)."}
            </p>

            <Input
              label="Test Title"
              value={current.title}
              onChange={event => updateSchedule(active, "title", event.target.value)}
              disabled={!editable}
              maxLength={255}
            />

            <div className="grid gap-3 sm:grid-cols-2">
              {scheduleField("opensAt", "Opens at")}
              {scheduleField("closesAt", "Closes at")}
            </div>

            {active === "PRE_TEST" ? (
              <div className="flex flex-col gap-4">
                <p className="text-sm text-zinc-600">
                  Questions and answer keys below also apply to the post-test.
                </p>

                {questions.map((question, index) => (
                  <section key={question.id} className="flex flex-col gap-3 border-b border-rose-50 pb-5">
                    <div className="flex items-end gap-3">
                      <div className="min-w-0 flex-1">
                        <Input
                          label={`Question #${index + 1}`}
                          value={question.prompt}
                          onChange={event =>
                            updateQuestion(question.id, value => ({ ...value, prompt: event.target.value }))
                          }
                          placeholder="Your question here"
                          disabled={!editable}
                          maxLength={1000}
                        />
                      </div>
                      <input
                        id={`image-upload-${question.id}`}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        disabled={!editable}
                        onChange={event => {
                          void uploadImage(question.id, event.target.files?.[0]);
                          event.target.value = "";
                        }}
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="soft"
                        leftIcon="image"
                        disabled={!editable}
                        onClick={() => document.getElementById(`image-upload-${question.id}`)?.click()}
                        className="shrink-0"
                      >
                        Attach Picture
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        leftIcon="trash"
                        onClick={() =>
                          setQuestions(previous => previous.filter(value => value.id !== question.id))
                        }
                        disabled={!editable || questions.length === 1}
                        className="shrink-0 text-red-500 hover:bg-red-50 hover:text-red-600"
                      >
                        Delete Question
                      </Button>
                    </div>

                    {question.imageUrl && (
                      <div className="flex items-start gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={question.imageUrl}
                          alt={`Question ${index + 1} attachment`}
                          className="max-h-44 max-w-xs rounded-lg object-contain"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          leftIcon="trash"
                          disabled={!editable}
                          onClick={() =>
                            updateQuestion(question.id, value => ({
                              ...value,
                              imagePublicId: null,
                              imageFormat: null,
                              imageUrl: null,
                            }))
                          }
                          className="text-red-500 hover:bg-red-50 hover:text-red-600"
                        >
                          Remove Picture
                        </Button>
                      </div>
                    )}

                    {question.choices.map((choice, choiceIndex) => (
                      <div key={`${question.id}-${choiceIndex}`} className="flex items-end gap-3">
                        <div className="shrink-0 pb-2">
                          <Checkbox
                            id={`choice-${question.id}-${choiceIndex}`}
                            name={`answer-${question.id}`}
                            checked={question.correctChoiceIndex === choiceIndex}
                            onChange={checked =>
                              updateQuestion(question.id, value => ({
                                ...value,
                                correctChoiceIndex: checked ? choiceIndex : null,
                              }))
                            }
                            disabled={!editable}
                            label="Correct"
                            labelClassName={`text-[14px] leading-5 font-medium ${
                              question.correctChoiceIndex === choiceIndex
                                ? "!text-rose-600 font-semibold"
                                : "text-gray-600"
                            }`}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <Input
                            label={`Answer ${choiceIndex + 1}`}
                            value={choice}
                            onChange={event =>
                              updateQuestion(question.id, value => ({
                                ...value,
                                choices: value.choices.map((old, i) => (i === choiceIndex ? event.target.value : old)),
                              }))
                            }
                            placeholder="Type answer here"
                            disabled={!editable}
                            maxLength={500}
                          />
                        </div>
                        <div className="shrink-0">
                          <IconButton
                            label="Remove answer"
                            icon="trash"
                            size="sm"
                            disabled={!editable || question.choices.length <= 2}
                            onClick={() =>
                              updateQuestion(question.id, value => ({
                                ...value,
                                choices: value.choices.filter((_, i) => i !== choiceIndex),
                                correctChoiceIndex:
                                  value.correctChoiceIndex === choiceIndex
                                    ? null
                                    : value.correctChoiceIndex !== null && value.correctChoiceIndex > choiceIndex
                                      ? value.correctChoiceIndex - 1
                                      : value.correctChoiceIndex,
                              }))
                            }
                          />
                        </div>
                      </div>
                    ))}

                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      leftIcon="plus"
                      disabled={!editable || question.choices.length >= 8}
                      onClick={() =>
                        updateQuestion(question.id, value => ({
                          ...value,
                          choices: [...value.choices, ""],
                        }))
                      }
                      className="w-fit text-rose-600 hover:bg-rose-50"
                    >
                      Add Another Answer
                    </Button>
                  </section>
                ))}

                <Button
                  type="button"
                  variant="soft"
                  leftIcon="plus"
                  disabled={!editable || questions.length >= 50}
                  onClick={() => setQuestions(previous => [...previous, blankQuestion()])}
                  className="w-fit"
                >
                  Add Question
                </Button>
              </div>
            ) : (
              <p className="rounded-xl bg-neutral-50 p-4 text-sm text-gray-600">
                The post-test uses the same questions and answer keys as the pre-test. Set its schedule here.
              </p>
            )}

            <footer className="flex justify-end gap-3">
              <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
                Cancel
              </Button>
              <Button type="button" onClick={() => void publish()} disabled={!editable}>
                {busy ? "Saving..." : pre?.status === "PUBLISHED" ? "Update Both Tests" : "Save & Publish Both Tests"}
              </Button>
            </footer>
          </>
        ) : (
          <p className="text-sm text-gray-600">No tests available.</p>
        )}
      </div>
    </Modal>
  );
}
