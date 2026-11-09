"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@mis/ui/button";
import { Dropdown } from "@mis/ui/dropdown";
import { IconButton } from "@mis/ui/icon-button";
import { Input } from "@mis/ui/input";
import { LordIcon } from "@mis/ui/lord-icon";
import { Modal } from "@mis/ui/modal";
import { DatePicker } from "@mis/ui/date-picker";

export type TrainerCertification = { id?: string; name: string; expires_at?: string; expiresAt?: string; days_until_expiry?: number };
export type TrainerValue = {
  id: string;
  trainer_code: string | null;
  name: string | null;
  email: string | null;
  specialization: string;
  rating: number;
  status: "PENDING" | "ACTIVE" | "INACTIVE";
  first_login_at: string | null;
  activation_expires_at: string | null;
  yearly_class_count: number;
  monthly_class_count: number;
  training_history_count: number;
  certifications: TrainerCertification[];
};
export type TrainerSubmitValue = {
  trainerCode?: string;
  name: string;
  email?: string;
  specialization: string;
  status?: "PENDING" | "ACTIVE" | "INACTIVE";
  certifications: { name: string; expiresAt: string }[];
};

export function TrainerDialog({
  value,
  busy,
  error,
  onClose,
  onSubmit,
}: {
  value: TrainerValue | null;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (payload: TrainerSubmitValue) => void;
}) {
  const [trainerCode, setTrainerCode] = useState(value?.trainer_code ?? "");
  const [name, setName] = useState(value?.name ?? "");
  const [email, setEmail] = useState(value?.email ?? "");
  const [specialization, setSpecialization] = useState(value?.specialization ?? "");
  const [status, setStatus] = useState<"PENDING" | "ACTIVE" | "INACTIVE">(value?.status ?? "ACTIVE");
  const [certifications, setCertifications] = useState<{ name: string; expiresAt: string }[]>(
    value?.certifications.map((certificate) => ({
      name: certificate.name,
      expiresAt: String(certificate.expires_at ?? certificate.expiresAt ?? "").slice(0, 10),
    })) ?? [{ name: "", expiresAt: "" }]
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit({
      ...(value ? {} : { trainerCode: trainerCode.trim(), email: email.trim() }),
      name: name.trim(),
      specialization: specialization.trim(),
      ...(value ? { status } : {}),
      certifications: certifications
        .filter((item) => item.name.trim() || item.expiresAt)
        .map((item) => ({ name: item.name.trim(), expiresAt: item.expiresAt })),
    });
  };

  return (
    <Modal
      open
      onClose={() => {
        if (!busy) onClose();
      }}
      className="max-h-[calc(100vh-2rem)] w-full max-w-md overflow-y-auto"
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="trainer-dialog-title"
        onSubmit={submit}
      >
        <header className="mb-6 flex items-start justify-between">
          <h2 id="trainer-dialog-title" className="text-2xl font-medium text-gray-600">
            {value ? "Edit Trainer" : "Add Trainer"}
          </h2>
          <IconButton label="Close" icon="close" onClick={onClose} disabled={busy} />
        </header>

        {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        {!value && (
          <Input
            label="Trainer Code *"
            autoFocus
            required
            maxLength={50}
            value={trainerCode}
            onChange={(event) => setTrainerCode(event.target.value)}
            placeholder="Example: TRN-001"
            containerClassName="mb-4"
          />
        )}
        <Input
          label="Trainer Name *"
          required
          maxLength={200}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Example: Dewi Santoso"
          containerClassName="mb-4"
        />
        {!value && (
          <Input
            label="Email *"
            required
            type="email"
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="trainer@company.com"
            containerClassName="mb-4"
          />
        )}
        <Input
          label="Speciality *"
          required
          autoComplete="off"
          maxLength={255}
          value={specialization}
          onChange={(event) => setSpecialization(event.target.value)}
          placeholder="Enter a speciality"
          containerClassName="mb-4"
        />
        {value && (
          <div className="mb-5">
            <Dropdown
              label="Trainer Status"
              value={status}
              disabled={value.status === "PENDING"}
              onChange={(val) => setStatus(val as "ACTIVE" | "INACTIVE")}
              options={[
                { label: "Pending", value: "PENDING" },
                { label: "Active", value: "ACTIVE" },
                { label: "Inactive", value: "INACTIVE" },
              ]}
            />
            {value.status === "PENDING" && (
              <span className="mt-1 block text-xs text-zinc-500">
                Pending status is managed by the activation flow.
              </span>
            )}
          </div>
        )}

        <section className="mb-6">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-medium text-rose-600">Certification</h3>
            <Button
              type="button"
              variant="ghost"
              leftIcon="plus"
              onClick={() => setCertifications((items) => [...items, { name: "", expiresAt: "" }])}
            >
              Add Certificate
            </Button>
          </div>
          {certifications.map((item, index) => (
            <div
              key={index}
              className="mb-3 grid grid-cols-1 gap-3 rounded-xl border border-rose-50 bg-neutral-50 p-3 sm:grid-cols-[1fr_150px]"
            >
              <Input
                label="Certification Name"
                value={item.name}
                maxLength={200}
                onChange={(event) =>
                  setCertifications((items) =>
                    items.map((current, i) => (i === index ? { ...current, name: event.target.value } : current))
                  )
                }
                placeholder="Example: PMP"
              />
              <DatePicker
                label="Expiry Date"
                required={Boolean(item.name)}
                mode="single"
                value={item.expiresAt}
                onChange={(val) =>
                  setCertifications((items) =>
                    items.map((current, i) =>
                      i === index ? { ...current, expiresAt: typeof val === "string" ? val : val[0] || "" } : current
                    )
                  )
                }
                placeholder="Pick Expiry Date"
              />
              <button
                type="button"
                onClick={() => setCertifications((items) => items.filter((_, i) => i !== index))}
                className="text-left text-xs text-rose-600 underline"
              >
                Remove certificate
              </button>
            </div>
          ))}
        </section>

        {!value && (
          <div className="mb-6 rounded-3xl border border-blue-500 bg-blue-500/10 p-3 text-sm">
            <div className="flex items-center gap-1.5 font-medium text-blue-600">
              <LordIcon src="info" size={18} colors="primary:#2563eb,secondary:#3b82f6" />
              With Portal Account
            </div>
            <p className="mt-2 text-slate-600">
              An activation email will be sent to the Trainer. The link is valid for 24 hours and lets them set a
              password.
            </p>
          </div>
        )}

        <footer className="flex justify-end gap-3">
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={busy || !name.trim() || !specialization.trim() || (!value && (!email.trim() || !trainerCode.trim()))}
          >
            {busy ? "Saving…" : value ? "Save Trainer" : "Add Trainer"}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}
