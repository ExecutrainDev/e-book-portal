"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@mis/ui/button";
import { Dropdown } from "@mis/ui/dropdown";
import { IconButton } from "@mis/ui/icon-button";
import { LordIcon } from "@mis/ui/lord-icon";
import { DatePicker } from "@mis/ui/date-picker";
import { Modal } from "@mis/ui/modal";
import { Textarea } from "@mis/ui/textarea";

type ApiRequest = <T>(path: string, init?: RequestInit) => Promise<T>;
type AvailableTrainer = {
  id: string;
  name: string;
  specialization: string;
  email: string | null;
  status: string;
  rating: number | string;
  availability: "AVAILABLE" | "UNAVAILABLE";
};

export function TrainerBookingDialog({ api, onClose, onBooked }: { api: ApiRequest; onClose: () => void; onBooked: () => void }) {
  const [dates, setDates] = useState<string[]>([]);
  const [trainers, setTrainers] = useState<AvailableTrainer[]>([]);
  const [trainerId, setTrainerId] = useState("");
  const [selectedTrainerSnapshot, setSelectedTrainerSnapshot] = useState<AvailableTrainer | null>(null);
  const [reason, setReason] = useState("");
  const [reasonDetail, setReasonDetail] = useState("");
  const [detailBooking, setDetailBooking] = useState("");
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const selectedTrainer = useMemo(() => trainers.find((trainer) => trainer.id === trainerId) ?? selectedTrainerSnapshot, [trainers, trainerId, selectedTrainerSnapshot]);
  const datesQuery = dates.join(",");

  useEffect(() => {
    let active = true;
    if (!datesQuery) {
      setTrainers([]);
      setLoadingOptions(false);
      setError("");
      return () => { active = false; };
    }
    setLoadingOptions(true);
    setError("");
    api<{ items: AvailableTrainer[] }>(`/api/v1/internal/trainers/booking-options?dates=${encodeURIComponent(datesQuery)}`)
      .then((result) => { if (active) setTrainers(result.items); })
      .catch((cause) => {
        if (active) {
          setTrainers([]);
          setError(cause instanceof Error ? cause.message : "Could not check Trainer availability.");
        }
      })
      .finally(() => { if (active) setLoadingOptions(false); });
    return () => { active = false; };
  }, [api, datesQuery]);

  async function submit() {
    if (!trainerId || !dates.length || !selectedTrainer || selectedTrainer.availability !== "AVAILABLE" || error || !reason || (reason === "OTHERS" && !reasonDetail.trim()) || !detailBooking.trim()) return;
    setBusy(true);
    setError("");
    try {
      await api("/api/v1/internal/trainers/bookings", {
        method: "POST",
        body: JSON.stringify({ trainerId, dates, reason, ...(reason === "OTHERS" ? { reasonDetail: reasonDetail.trim() } : {}), detailBooking: detailBooking.trim() }),
      });
      onBooked();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not book this Trainer.");
    } finally {
      setBusy(false);
    }
  }

  return <Modal open onClose={() => { if (!busy) onClose(); }}>
    <div className="space-y-6">
      <header className="flex items-start justify-between">
        <h2 className="text-2xl font-medium text-gray-600">Book a Trainer?</h2>
        <IconButton label="Close" icon="close" onClick={onClose} disabled={busy}/>
      </header>
      <div className="h-px bg-zinc-950/20" />
      {selectedTrainer && <section className={`flex items-center gap-3 rounded-xl border p-3 ${selectedTrainer.availability === "AVAILABLE" ? "border-rose-50 bg-neutral-50" : "border-amber-300 bg-amber-50"}`}>
        <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-red-400 to-orange-600 text-base font-medium text-white">{selectedTrainer.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</div>
        <div className="min-w-0 flex-1"><p className="truncate text-base font-medium text-gray-600">{selectedTrainer.name}</p><p className="truncate text-sm font-medium text-zinc-600">{selectedTrainer.specialization}</p></div>
        <span className="flex shrink-0 items-center gap-1 text-base font-medium text-orange-400"><LordIcon src="star" size={16} trigger="hover" colors="primary:#fb923c,secondary:#fb923c"/>{Number(selectedTrainer.rating).toFixed(1)}</span>
        <span className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium ${selectedTrainer.availability === "AVAILABLE" ? "border-green-500 bg-green-500/20 text-green-600" : "border-amber-500 bg-amber-100 text-amber-700"}`}>{selectedTrainer.availability === "AVAILABLE" ? "Available" : "Unavailable on selected dates"}</span>
      </section>}
      <div>
        <Dropdown
          label="Trainer *"
          required
          value={trainerId}
          onChange={(value) => {
            setTrainerId(value);
            setSelectedTrainerSnapshot(trainers.find((trainer) => trainer.id === value) ?? selectedTrainerSnapshot);
          }}
          disabled={loadingOptions || busy}
          placeholder={loadingOptions ? "Checking Trainer availability…" : "Pick a Trainer"}
          options={trainers.map((trainer) => ({ value: trainer.id, label: `${trainer.name} · ${trainer.specialization}${trainer.availability === "UNAVAILABLE" ? " · Unavailable on selected dates" : ""}`, disabled: trainer.availability !== "AVAILABLE" }))}
          className="border-rose-600"
        />
        {!loadingOptions && dates.length > 0 && !trainers.some((trainer) => trainer.availability === "AVAILABLE") && !error && <span className="mt-1 block text-xs text-zinc-500">No Trainer is available on every selected date.</span>}
      </div>
      <Dropdown label="Reason *" required value={reason} onChange={(value) => { setReason(value); if (value !== "OTHERS") setReasonDetail(""); }} placeholder="Pick a Reason" options={[{ value: "MEETING", label: "Meeting" }, { value: "EVENTS", label: "Events" }, { value: "WORKSHOP", label: "Workshop" }, { value: "OTHERS", label: "Others" }]} className="border-rose-600" />
      {reason === "OTHERS" && <Textarea label="Specify Reason *" required value={reasonDetail} onChange={(event) => setReasonDetail(event.target.value)} maxLength={2000} placeholder="Enter the reason for this booking" />}
      <div>
        <DatePicker label="Dates *" required mode="multiple" disablePast value={dates} onChange={(value) => setDates([...new Set((Array.isArray(value) ? value : value ? [value] : []).filter(Boolean))].sort())} placeholder="Pick one or more dates"/>
        <span className="mt-1 block text-xs text-zinc-500">The Trainer is reserved for the full day on each selected date. Changing dates keeps your Trainer selection; availability is checked across all selected dates.</span>
      </div>
      <Textarea label="Detail Booking *" required value={detailBooking} onChange={(event) => setDetailBooking(event.target.value)} maxLength={4000} placeholder="Add booking details" />
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <footer className="flex gap-3">
        <Button variant="ghost" fullWidth disabled={busy} onClick={onClose}>Cancel</Button>
        <Button fullWidth disabled={busy || loadingOptions || Boolean(error) || !selectedTrainer || selectedTrainer.availability !== "AVAILABLE" || !dates.length || !reason || (reason === "OTHERS" && !reasonDetail.trim()) || !detailBooking.trim()} leftIcon="calendar" onClick={() => void submit()}>{busy ? "Booking…" : "Book"}</Button>
      </footer>
    </div>
  </Modal>;
}
