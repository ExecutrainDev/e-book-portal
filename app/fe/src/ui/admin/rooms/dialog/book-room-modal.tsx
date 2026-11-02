"use client";

import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { Dropdown } from "@mis/ui/dropdown";
import { IconButton } from "@mis/ui/icon-button";
import { LordIcon } from "@mis/ui/lord-icon";
import { Modal } from "@mis/ui/modal";
import { Textarea } from "@mis/ui/textarea";
import { formatDate } from "@/lib/date-format";
import { durationLabel, type RoomOption } from "../check-room-availability-panel";

export type RoomBookingReason = "MEETING" | "EVENTS" | "WORKSHOP" | "OTHERS";

export function BookRoomModal({
  room,
  date,
  startTime,
  durationMinutes,
  reason,
  reasonDetail,
  detailBooking,
  busy,
  error,
  onReasonChange,
  onReasonDetailChange,
  onDetailBookingChange,
  onClose,
  onSubmit,
}: {
  room: RoomOption;
  date: string;
  startTime: string;
  durationMinutes: number;
  reason: RoomBookingReason | "";
  reasonDetail: string;
  detailBooking: string;
  busy: boolean;
  error: string;
  onReasonChange: (reason: RoomBookingReason) => void;
  onReasonDetailChange: (value: string) => void;
  onDetailBookingChange: (value: string) => void;
  onClose: () => void;
  onSubmit: () => void;
}) {
  const endTotal = Number(startTime.slice(0, 2)) * 60 + Number(startTime.slice(3, 5)) + durationMinutes;
  const endTime = `${String(Math.floor(endTotal / 60) % 24).padStart(2, "0")}:${String(endTotal % 60).padStart(2, "0")}`;
  const dateLabel = formatDate(date);
  const ready = Boolean(reason && detailBooking.trim() && (reason !== "OTHERS" || reasonDetail.trim()));

  return (
    <Modal
      open
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <div className="flex flex-col gap-6">
        <header className="flex items-start justify-between gap-3">
          <h2 className="text-2xl font-medium text-gray-600">Book the Following Room?</h2>
          <IconButton label="Close" icon="close" size="sm" onClick={onClose} disabled={busy} />
        </header>

        <div className="h-px bg-zinc-950/20" />

        <section className="flex items-center gap-3 rounded-xl border border-rose-50 bg-[#FFFAFB] p-3 outline outline-1 outline-offset-[-1px] outline-[#FFE7EB]">
          <span className="flex size-10 items-center justify-center rounded-full bg-radial-[at_50%_0%] from-red-400 to-orange-600 text-sm font-medium text-white shadow-sm">
            {room.name.slice(0, 2).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-medium text-gray-600">{room.name}</p>
            <p className="text-sm text-zinc-950/60">{room.capacity} Capacity</p>
          </div>
          <Badge variant="success" showDot>
            Available
          </Badge>
        </section>

        <div className="grid grid-cols-2 gap-3 rounded-xl bg-neutral-50 p-3 text-sm text-gray-600">
          <p className="flex items-center gap-1.5">
            <LordIcon src="calendar-dots" size={16} colors="primary:#de1641,secondary:#de1641" />
            {dateLabel}
          </p>
          <p className="flex items-center gap-1.5">
            <LordIcon src="room" size={16} colors="primary:#de1641,secondary:#de1641" />
            {startTime} - {endTime}
          </p>
          <p className="col-span-2 text-zinc-500">Duration: {durationLabel(durationMinutes)}</p>
        </div>

        <Dropdown
          label="Reason *"
          required
          value={reason}
          onChange={(value) => onReasonChange(value as RoomBookingReason)}
          placeholder="Pick a Reason"
          options={[
            { value: "MEETING", label: "Meeting" },
            { value: "EVENTS", label: "Events" },
            { value: "WORKSHOP", label: "Workshop" },
            { value: "OTHERS", label: "Others" },
          ]}
          className="border-rose-600"
        />

        {reason === "OTHERS" && (
          <Textarea
            label="Specify Reason *"
            value={reasonDetail}
            onChange={(event) => onReasonDetailChange(event.target.value)}
            maxLength={255}
            placeholder="Enter the reason"
          />
        )}

        <Textarea
          label="Detail Booking *"
          value={detailBooking}
          onChange={(event) => onDetailBookingChange(event.target.value)}
          maxLength={1000}
          placeholder="Describe this room booking"
        />

        {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        <footer className="flex gap-3">
          <Button variant="ghost" fullWidth disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button fullWidth disabled={busy || !ready} leftIcon="calendar" onClick={onSubmit}>
            {busy ? "Booking…" : "Book"}
          </Button>
        </footer>
      </div>
    </Modal>
  );
}
