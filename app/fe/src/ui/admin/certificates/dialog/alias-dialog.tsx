"use client";
import { useState } from "react";
import { Button } from "@mis/ui/button";
import { IconButton } from "@mis/ui/icon-button";
import { Input } from "@mis/ui/input";
import { Dropdown } from "@mis/ui/dropdown";
import { Modal } from "@mis/ui/modal";
import type { CourseAlias, TrainingOption } from "../types";

export function AliasDialog({ value, trainings, busy, error, onClose, onSubmit }: {
  value?: CourseAlias | null; trainings: TrainingOption[]; busy: boolean; error: string;
  onClose: () => void; onSubmit: (data: { id?: string; trainingId: string; aliasName: string }) => void;
}) {
  const [trainingId, setTrainingId] = useState(value?.trainingId ?? "");
  const [aliasName, setAliasName] = useState(value?.aliasName ?? "");
  return <Modal open onClose={() => { if (!busy) onClose(); }} className="w-full max-w-md p-5">
    <form className="flex flex-col gap-6" onSubmit={e => { e.preventDefault(); if (trainingId && aliasName.trim()) onSubmit({ id: value?.id, trainingId, aliasName: aliasName.trim() }); }}>
      <header className="flex items-start justify-between"><h2 className="text-2xl font-medium text-gray-600">{value ? "Edit Alias" : "Add Alias"}</h2><IconButton label="Close" icon="cross" onClick={onClose} disabled={busy} /></header>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <Dropdown label="Finished Training *" placeholder="Pick a Training" value={trainingId} onChange={setTrainingId} options={trainings.filter(t => !t.status || t.status === "COMPLETED").map(t => ({ value: t.id, label: `${t.classCode} / ${t.year} | ${t.courseName}` }))} searchable disabled={busy || Boolean(value)} />
      <Input label="Certificate Alias *" placeholder="Custom course name printed on certificate" value={aliasName} onChange={e => setAliasName(e.target.value)} maxLength={150} required disabled={busy} />
      <footer className="flex justify-end gap-3"><Button type="button" variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" disabled={busy || !trainingId || !aliasName.trim()}>{busy ? "Saving..." : value ? "Save Changes" : "Add Alias"}</Button></footer>
    </form>
  </Modal>;
}
