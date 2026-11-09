"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@mis/ui/button";
import { Dropdown } from "@mis/ui/dropdown";
import { IconButton } from "@mis/ui/icon-button";
import { Input } from "@mis/ui/input";
import { Modal } from "@mis/ui/modal";

export type AccountOption = { id: string; industry_code: string; name: string; status: "ACTIVE" | "INACTIVE" };
export type AccountValue = {
  id: string;
  account_code: string;
  name: string;
  industry_id: string;
  industry_name: string;
  address?: string | null;
  fax_number?: string | null;
  status: "ACTIVE" | "INACTIVE";
};

export function AccountDialog({ value, industries, busy, error, onClose, onSubmit }: {
  value: AccountValue | null; industries: AccountOption[];
  busy: boolean; error?: string | null; onClose: () => void; onSubmit: (payload: { name: string; industryId: string; address?: string | null; fax_number?: string | null; status: "ACTIVE" | "INACTIVE" }) => void;
}) {
  const [name, setName] = useState(value?.name ?? "");
  const [industryId, setIndustryId] = useState(value?.industry_id ?? "");
  const [address, setAddress] = useState(value?.address ?? "");
  const [faxNumber, setFaxNumber] = useState(value?.fax_number ?? "");
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">(value?.status ?? "ACTIVE");
  const [industryError, setIndustryError] = useState<string | null>(null);
  const activeIndustries = industries.filter((industry) => industry.status === "ACTIVE");

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!industryId) { setIndustryError("Choose an active Industry."); return; }
    setIndustryError(null);
    onSubmit({
      name: name.trim(),
      industryId,
      address: address.trim() || null,
      fax_number: faxNumber.trim() || null,
      status,
    });
  };

  return (
    <Modal open onClose={() => { if (!busy) onClose(); }} className="max-h-[90vh] overflow-y-auto">
      <form onSubmit={submit}>
        <header className="mb-6 flex items-start justify-between">
          <h2 id="account-dialog-title" className="text-2xl font-medium text-gray-600">
            {value ? "Edit Account" : "Add Account"}
          </h2>
          <IconButton label="Close" icon="cross" size="sm" onClick={onClose} disabled={busy} />
        </header>

        <Input
          label="Account Code"
          value={value?.account_code ?? "Generated automatically"}
          readOnly
          disabled
          containerClassName="mb-4"
        />

        <Input
          label="Account Name"
          autoFocus
          required
          maxLength={200}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Example: Executrain Indonesia"
          containerClassName="mb-4"
        />

        <div className="mb-4">
          <Dropdown
            label="Industry"
            required
            searchable
            value={industryId}
            placeholder="Choose an active Industry"
            onChange={(val) => {
              setIndustryId(val);
              setIndustryError(null);
            }}
            options={activeIndustries.map((ind) => ({ label: ind.name, value: ind.id }))}
          />
          {value && !activeIndustries.some((industry) => industry.id === value.industry_id) && (
            <span className="mt-1 block text-xs text-zinc-500">
              Current Industry is inactive. It remains unchanged unless you select an active Industry.
            </span>
          )}
          {(industryError || error) && (
            <p id="account-industry-error" role="alert" className="mt-1 text-sm text-red-600">
              {industryError ?? error}
            </p>
          )}
        </div>

        <Input
          label="Address"
          maxLength={500}
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          placeholder="Enter company address"
          containerClassName="mb-4"
        />

        <Input
          label="Fax No."
          maxLength={50}
          value={faxNumber}
          onChange={(event) => setFaxNumber(event.target.value)}
          placeholder="Example: (021) 1234567"
          containerClassName="mb-4"
        />

        <Dropdown
          label="Status"
          required
          value={status}
          onChange={(val) => setStatus(val as "ACTIVE" | "INACTIVE")}
          options={[
            { label: "Active", value: "ACTIVE" },
            { label: "Inactive", value: "INACTIVE" },
          ]}
          containerClassName="mb-6"
        />

        <footer className="flex justify-end gap-3">
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={busy || !name.trim() || !industryId}
            rightIcon={value ? "floppy-disk" : "plus"}
          >
            {busy ? "Saving..." : value ? "Save Changes" : "Add Account"}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}
