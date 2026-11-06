"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@mis/ui/button";
import { Dropdown } from "@mis/ui/dropdown";
import { IconButton } from "@mis/ui/icon-button";
import { Input } from "@mis/ui/input";
import { LordIcon } from "@mis/ui/lord-icon";
import { Modal } from "@mis/ui/modal";

export type StudentPortalStatus = "ACTIVE" | "INACTIVE" | "HAVENT_LOGIN";
export type StudentValue = {
  id: string;
  name: string;
  email: string;
  company_role: string | null;
  account_id: string;
  account_name: string;
  account_status?: "ACTIVE" | "INACTIVE";
  portal_status: StudentPortalStatus;
  first_login_at: string | null;
  last_login_at: string | null;
  activation_expires_at: string | null;
  class_history_count: number;
};
export type StudentAccountOption = { id: string; account_code: string; name: string };

export function StudentDialog({
  value,
  accounts,
  busy,
  error,
  onClose,
  onSubmit,
}: {
  value: StudentValue | null;
  accounts: StudentAccountOption[];
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (data: {
    name: string;
    email: string;
    accountId: string;
    companyRole: string;
    portalStatus?: "ACTIVE" | "INACTIVE";
  }) => void;
}) {
  const [name, setName] = useState(value?.name ?? "");
  const [email, setEmail] = useState(value?.email ?? "");
  const [accountId, setAccountId] = useState(value?.account_id ?? "");
  const [companyRole, setCompanyRole] = useState(value?.company_role ?? "");
  const [portalStatus, setPortalStatus] = useState<"ACTIVE" | "INACTIVE">(
    value?.portal_status === "INACTIVE" ? "INACTIVE" : "ACTIVE"
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit({
      name: name.trim(),
      email: email.trim(),
      accountId,
      companyRole: companyRole.trim(),
      ...(value ? { portalStatus } : {}),
    });
  };

  return (
    <Modal
      open
      onClose={() => {
        if (!busy) onClose();
      }}
      className="max-h-[calc(100vh-2rem)] w-full max-w-sm overflow-y-auto"
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="student-dialog-title"
        onSubmit={submit}
      >
        <header className="mb-6 flex items-start justify-between gap-4">
          <h2 id="student-dialog-title" className="text-2xl font-medium text-gray-600">
            {value ? "Edit Student" : "Add Student"}
          </h2>
          <IconButton label="Close" icon="close" onClick={onClose} disabled={busy} />
        </header>

        {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        <Input
          label="Student Name *"
          autoFocus
          required
          maxLength={200}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Example: Dewi Santoso"
          containerClassName="mb-4"
        />

        <div className="mb-4">
          <Input
            label="Email *"
            required
            type="email"
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={Boolean(value)}
            placeholder="student@company.com"
          />
          {value && (
            <span className="mt-1 block text-xs text-zinc-500">
              Email is the Keycloak username and cannot be changed here.
            </span>
          )}
        </div>

        <Dropdown
          label="Account"
          required
          searchable
          searchPlaceholder="Search Account..."
          placeholder="Pick an Account"
          value={accountId}
          onChange={(val) => setAccountId(val)}
          options={accounts.map((account) => ({
            value: account.id,
            label: account.name,
            description: account.account_code,
          }))}
          containerClassName="mb-4"
        />

        <Input
          label="Student Company Role"
          maxLength={200}
          value={companyRole}
          onChange={(event) => setCompanyRole(event.target.value)}
          placeholder="Example: HR Specialist"
          containerClassName="mb-5"
        />

        {value && (
          <div className="mb-5">
            <Dropdown
              label="Portal Status"
              value={portalStatus}
              onChange={(val) => setPortalStatus(val as "ACTIVE" | "INACTIVE")}
              options={[
                { label: "Active", value: "ACTIVE" },
                { label: "Inactive", value: "INACTIVE" },
              ]}
            />
            {value.portal_status === "HAVENT_LOGIN" && (
              <span className="mt-1 block text-xs text-zinc-500">
                Haven’t Login is determined by the system until the first successful login.
              </span>
            )}
          </div>
        )}

        {!value && (
          <div className="mb-6 rounded-3xl border border-blue-500 bg-blue-500/10 p-3 text-sm">
            <div className="flex items-center gap-1.5 font-medium text-blue-600">
              <LordIcon src="info" size={18} colors="primary:#2563eb,secondary:#3b82f6" />
              With Portal Account
            </div>
            <p className="mt-2 text-slate-600">
              An activation email will be sent to the Student. The link lets them set a password and access the
              portal.
            </p>
          </div>
        )}

        <footer className="flex justify-end gap-3">
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={busy || !name.trim() || !accountId || (!value && !email.trim())}
          >
            {busy ? "Saving…" : value ? "Save Student" : "Add Student"}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}
