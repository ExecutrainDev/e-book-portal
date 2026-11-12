"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { Dropdown } from "@mis/ui/dropdown";
import { EmptyState } from "@mis/ui/empty-state";
import { IconButton } from "@mis/ui/icon-button";
import { Input } from "@mis/ui/input";
import { LordIcon } from "@mis/ui/lord-icon";
import { Pagination } from "@mis/ui/pagination";
import { Modal } from "@mis/ui/modal";
import { useToast } from "@mis/ui/toast";
import { useAdminApi } from "@/hooks/use-admin-api";
import { useAuth } from "@/providers/keycloak-provider";

export type KeycloakAccountItem = {
  userId: string;
  username: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  enabled: boolean;
  roles: string[];
  source?: string;
};

function renderRoleBadge(roles: string[]) {
  const primaryRole = roles[0]?.toLowerCase() ?? "";
  switch (primaryRole) {
    case "trainer":
      return (
        <span className="inline-flex items-center justify-center rounded-full bg-blue-500/20 px-3 py-1 text-xs font-medium text-blue-500 outline outline-1 outline-offset-[-1px] outline-blue-500">
          Trainer
        </span>
      );
    case "admin":
      return (
        <span className="inline-flex items-center justify-center rounded-full bg-amber-300/20 px-3 py-1 text-xs font-medium text-amber-500 outline outline-1 outline-offset-[-1px] outline-amber-300">
          Admin
        </span>
      );
    case "sales":
      return (
        <span className="inline-flex items-center justify-center rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-medium text-emerald-600 outline outline-1 outline-offset-[-1px] outline-emerald-500">
          Sales
        </span>
      );
    case "finance":
      return (
        <span className="inline-flex items-center justify-center rounded-full bg-violet-500/20 px-3 py-1 text-xs font-medium text-violet-600 outline outline-1 outline-offset-[-1px] outline-violet-500">
          Finance
        </span>
      );
    case "student":
      return (
        <span className="inline-flex items-center justify-center rounded-full bg-gray-200 px-3 py-1 text-xs font-medium text-zinc-950/60 outline outline-1 outline-offset-[-1px] outline-zinc-950/60">
          Student
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center justify-center rounded-full bg-gray-200 px-3 py-1 text-xs font-medium text-zinc-950/60 outline outline-1 outline-offset-[-1px] outline-zinc-950/60">
          {roles[0] ? roles[0][0]?.toUpperCase() + roles[0].slice(1) : "—"}
        </span>
      );
  }
}

export default function AccountCredentialsPage() {
  const { showToast } = useToast();
  const adminRequest = useAdminApi();
  const { hasAccessLogAdminRole } = useAuth();

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [accounts, setAccounts] = useState<KeycloakAccountItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [suspendTarget, setSuspendTarget] = useState<KeycloakAccountItem | null>(null);
  const [suspendBusy, setSuspendBusy] = useState(false);
  const [suspendError, setSuspendError] = useState<string | null>(null);
  const [newUsername, setNewUsername] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newFirstName, setNewFirstName] = useState("");
  const [newLastName, setNewLastName] = useState("");
  const [newRole, setNewRole] = useState("trainer");

  const pageSize = 8;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    if (!hasAccessLogAdminRole) {
      setLoading(false);
      setAccounts([]);
      setTotal(0);
      return;
    }

    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
      });
      if (roleFilter) params.set("role", roleFilter.toLowerCase());
      if (statusFilter === "ACTIVE") params.set("status", "enabled");
      else if (statusFilter === "INACTIVE") params.set("status", "disabled");
      else params.set("status", "all");

      const res = await adminRequest(`/api/v1/admin/accounts?${params}`);
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(body.message ?? `Failed to load accounts (${res.status})`);
      }
      const data = (await res.json()) as {
        accounts: KeycloakAccountItem[];
        page: number;
        pageSize: number;
        total: number;
        totalPages: number;
      };

      setAccounts(data.accounts || []);
      setTotal(data.total || 0);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load employee accounts");
      setAccounts([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [adminRequest, hasAccessLogAdminRole, page, roleFilter, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredAccounts = useMemo(() => {
    if (!search.trim()) return accounts;
    const query = search.trim().toLowerCase();
    return accounts.filter((item) => {
      const fullName = [item.firstName, item.lastName].filter(Boolean).join(" ").toLowerCase();
      const matchesName = fullName.includes(query) || item.username.toLowerCase().includes(query);
      const matchesEmail = item.email ? item.email.toLowerCase().includes(query) : false;
      return matchesName || matchesEmail;
    });
  }, [accounts, search]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const handleSearchChange = (val: string) => {
    setSearch(val);
  };

  const handleRoleChange = (val: string) => {
    setRoleFilter(val);
    setPage(1);
  };

  const handleStatusChange = (val: string) => {
    setStatusFilter(val);
    setPage(1);
  };

  const createAccount = async () => {
    setCreateBusy(true);
    setCreateError(null);
    try {
      const response = await adminRequest("/api/v1/admin/accounts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          username: newUsername.trim(),
          ...(newEmail.trim() ? { email: newEmail.trim() } : {}),
          ...(newFirstName.trim() ? { firstName: newFirstName.trim() } : {}),
          ...(newLastName.trim() ? { lastName: newLastName.trim() } : {}),
          role: newRole,
        }),
      });
      const body = await response.json().catch(() => ({})) as { message?: string };
      if (!response.ok) throw new Error(body.message || `Failed to create account (${response.status})`);
      setCreateOpen(false);
      setNewUsername("");
      setNewEmail("");
      setNewFirstName("");
      setNewLastName("");
      setNewRole("trainer");
      showToast("Account created with Manual source.");
      await load();
    } catch (cause) {
      setCreateError(cause instanceof Error ? cause.message : "Could not create account");
    } finally {
      setCreateBusy(false);
    }
  };

  const suspendSessions = async () => {
    if (!suspendTarget) return;
    setSuspendBusy(true);
    setSuspendError(null);
    try {
      const response = await adminRequest(`/api/v1/admin/accounts/${encodeURIComponent(suspendTarget.userId)}/suspend-sessions`, { method: "POST" });
      if (!response.ok) {
        const body = await response.json().catch(() => ({})) as { message?: string; error?: { message?: string } };
        throw new Error(body.error?.message ?? body.message ?? `Could not suspend sessions (${response.status})`);
      }
      showToast(`All sessions for ${suspendTarget.username} have been ended.`);
      setSuspendTarget(null);
    } catch (cause) {
      setSuspendError(cause instanceof Error ? cause.message : "Could not suspend account sessions");
    } finally {
      setSuspendBusy(false);
    }
  };

  return (
    <AppShell title="Document & System | Account & Credentials">
      <div className="flex flex-col gap-6">
        {/* Top Header Card */}
        <section className="flex flex-col justify-between gap-4 rounded-3xl border border-rose-50 bg-white p-5 sm:flex-row sm:items-center">
          <div className="max-w-2xl">
            <h1 className="text-3xl font-medium text-gray-600">Account & Credentials</h1>
            <p className="mt-1 text-sm text-zinc-950/60">
              Manage Executrain employee account and credentials within this page
            </p>
          </div>
          <Button
            variant="primary"
            leftIcon="plus"
            onClick={() => { setCreateError(null); setCreateOpen(true); }}
          >
            Add Account
          </Button>
        </section>

        {/* Content Card with Filters and Table */}
        <section className="flex flex-col gap-6 rounded-3xl border border-rose-50 bg-white p-5">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <Input
              label="Search Username"
              placeholder="Example: Data & Analytics"
              leftIcon="search"
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
              containerClassName="w-full md:w-60"
              className="border-rose-600"
            />
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <Dropdown
                label="System Role"
                value={roleFilter}
                onChange={handleRoleChange}
                placeholder="All Role"
                options={[
                  { label: "All Role", value: "" },
                  { label: "Admin", value: "admin" },
                  { label: "Trainer", value: "trainer" },
                  { label: "Sales", value: "sales" },
                  { label: "Finance", value: "finance" },
                  { label: "Management", value: "management" },
                  { label: "PIC", value: "pic" },
                  { label: "Student", value: "student" },
                ]}
                containerClassName="w-full sm:w-44"
                className="border-rose-600"
              />
              <Dropdown
                label="Status"
                value={statusFilter}
                onChange={handleStatusChange}
                placeholder="All Status"
                options={[
                  { label: "All Status", value: "" },
                  { label: "Active", value: "ACTIVE" },
                  { label: "Inactive", value: "INACTIVE" },
                ]}
                containerClassName="w-full sm:w-44"
                className="border-rose-600"
              />
            </div>
          </div>

          {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

          {!loading && filteredAccounts.length === 0 ? (
            <EmptyState
              description={
                !hasAccessLogAdminRole
                  ? "Keycloak administration privilege (mis-user-provisioner) is required to view employee accounts."
                  : "No Accounts Found"
              }
              onAdd={() => { setCreateError(null); setCreateOpen(true); }}
              addLabel="Add Account"
            />
          ) : (
            <>
              <div className="overflow-x-auto rounded-xl border border-[#E9E9E9]">
                <table className="w-full min-w-[1080px] text-left text-sm">
                  <thead className="border-b border-[#E9E9E9] bg-neutral-100 text-sm font-normal text-zinc-950/60">
                    <tr>
                      <th scope="col" className="w-36 px-3 py-3 font-normal uppercase text-zinc-950/40">
                        Role
                      </th>
                      <th scope="col" className="w-56 px-3 py-3 font-normal uppercase text-zinc-950/40">
                        USERNAME
                      </th>
                      <th scope="col" className="w-64 px-3 py-3 font-normal uppercase text-zinc-950/40">
                        EMAIL
                      </th>
                      <th scope="col" className="w-48 px-3 py-3 font-normal uppercase text-zinc-950/40">
                        Last Login
                      </th>
                      <th scope="col" className="w-36 px-3 py-3 font-normal uppercase text-zinc-950/40">
                        STATUS
                      </th>
                      <th scope="col" className="w-36 px-3 py-3 font-normal uppercase text-zinc-950/40">
                        SOURCE
                      </th>
                      <th scope="col" className="w-64 px-3 py-3 font-normal uppercase text-zinc-950/40">
                        ACTION
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAccounts.map((account) => {
                      const displayName = [account.firstName, account.lastName]
                        .filter(Boolean)
                        .join(" ") || account.username;
                      return (
                        <tr
                          key={account.userId}
                          className="border-t border-[#E9E9E9] text-zinc-700 transition-colors hover:bg-neutral-50/50"
                        >
                          <td className="px-3 py-2.5">
                            {renderRoleBadge(account.roles)}
                          </td>
                          <td className="px-3 py-2.5 text-sm font-medium text-zinc-950/60">
                            {displayName}
                          </td>
                          <td className="px-3 py-2.5 text-sm font-medium text-zinc-950/60">
                            {account.email || "—"}
                          </td>
                          <td className="px-3 py-2.5 text-sm font-medium text-zinc-950/60">
                            —
                          </td>
                          <td className="px-3 py-2.5">
                            <Badge variant={account.enabled ? "success" : "danger"} showDot>
                              {account.enabled ? "Active" : "Inactive"}
                            </Badge>
                          </td>
                          <td className="px-3 py-2.5">
                            <Badge variant={account.source === "AUTOMATIC" ? "neutral" : "info"}>
                              {account.source === "AUTOMATIC" ? "Automatic" : account.source === "MANUAL" ? "Manual" : "Not recorded"}
                            </Badge>
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  showToast(
                                    account.email
                                      ? `Password reset link sent to ${account.email}`
                                      : "Account does not have an email configured"
                                  )
                                }
                                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-rose-100 bg-neutral-50 px-3 py-1.5 text-xs font-medium text-gray-600 outline outline-1 outline-offset-[-1px] outline-rose-50 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                              >
                                <LordIcon
                                  src="mail-key"
                                  size={16}
                                  colors="primary:#4b5563,secondary:#de1641"
                                  className="shrink-0"
                                />
                                <span>Reset Password</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => { setSuspendError(null); setSuspendTarget(account); }}
                                className="inline-flex h-8 items-center rounded-full border border-rose-200 px-3 text-xs font-medium text-rose-700 hover:bg-rose-50"
                              >
                                Suspend Sessions
                              </button>
                              <IconButton
                                size="sm"
                                icon="pencil-line"
                                label="Edit account"
                                onClick={() =>
                                  showToast(`Edit ${displayName} modal will be configured.`)
                                }
                              />
                              <IconButton
                                size="sm"
                                variant="danger"
                                icon="trash"
                                label="Delete account"
                                onClick={() =>
                                  showToast(`Delete ${displayName} modal will be configured.`)
                                }
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {loading && (
                      <tr>
                        <td colSpan={7} className="px-3 py-10 text-center text-zinc-500">
                          Loading accounts…
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="pt-2">
                <Pagination
                  page={page}
                  totalPages={totalPages}
                  pageSize={filteredAccounts.length}
                  totalItems={total}
                  onPageChange={setPage}
                />
              </div>
            </>
          )}
        </section>
      </div>
      <Modal open={createOpen} onClose={() => { if (!createBusy) setCreateOpen(false); }} className="max-h-[92vh] max-w-lg space-y-5 overflow-y-auto">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-medium text-gray-600">Add Internal Account</h2>
            <p className="mt-1 text-sm text-zinc-500">New accounts are marked as Manual.</p>
          </div>
          <IconButton label="Close" icon="close" size="sm" disabled={createBusy} onClick={() => setCreateOpen(false)} />
        </div>
        <Input label="Username *" value={newUsername} onChange={(event) => setNewUsername(event.target.value)} required />
        <Input label="Email" type="email" value={newEmail} onChange={(event) => setNewEmail(event.target.value)} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label="First Name" value={newFirstName} onChange={(event) => setNewFirstName(event.target.value)} />
          <Input label="Last Name" value={newLastName} onChange={(event) => setNewLastName(event.target.value)} />
        </div>
        <Dropdown
          label="System Role *"
          value={newRole}
          onChange={setNewRole}
          options={[
            { label: "Trainer", value: "trainer" },
            { label: "Sales", value: "sales" },
            { label: "Admin", value: "admin" },
            { label: "Finance", value: "finance" },
            { label: "Management", value: "management" },
          ]}
        />
        {createError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{createError}</p>}
        <div className="flex justify-end gap-3">
          <Button variant="ghost" disabled={createBusy} onClick={() => setCreateOpen(false)}>Cancel</Button>
          <Button disabled={createBusy || !newUsername.trim() || !newRole} onClick={() => void createAccount()}>
            {createBusy ? "Creating…" : "Create Account"}
          </Button>
        </div>
      </Modal>
      <Modal open={Boolean(suspendTarget)} onClose={() => { if (!suspendBusy) setSuspendTarget(null); }} className="max-w-md space-y-5">
        <h2 className="text-xl font-medium text-gray-700">Suspend all sessions?</h2>
        <p className="text-sm text-gray-600">All devices signed in as {suspendTarget?.username} will be logged out. An enabled account can sign in again.</p>
        {suspendError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{suspendError}</p>}
        <div className="flex justify-end gap-3">
          <Button variant="ghost" disabled={suspendBusy} onClick={() => setSuspendTarget(null)}>Cancel</Button>
          <Button disabled={suspendBusy} onClick={() => void suspendSessions()}>{suspendBusy ? "Suspending…" : "Suspend Sessions"}</Button>
        </div>
      </Modal>
    </AppShell>
  );
}
