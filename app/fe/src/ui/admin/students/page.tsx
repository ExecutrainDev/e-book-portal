"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@mis/ui/badge";
import { Button, AddButton } from "@mis/ui/button";
import { DeleteConfirmationModal } from "@mis/ui/delete-confirmation-modal";
import { Dropdown } from "@mis/ui/dropdown";
import { EmptyState } from "@mis/ui/empty-state";
import { IconButton } from "@mis/ui/icon-button";
import { Input } from "@mis/ui/input";
import { Modal } from "@mis/ui/modal";
import { Pagination } from "@mis/ui/pagination";
import { useApi } from "@/hooks/use-api";
import { useToast } from "@mis/ui/toast";
import { StudentDetailsDialog } from "./dialog/student-details-dialog";
import { StudentBulkImportDialog } from "./dialog/student-bulk-import-dialog";
import { StudentDialog, type StudentAccountOption, type StudentValue } from "./dialog/student-dialog";

type StudentPage = { items: StudentValue[]; page: number; pageSize: number; total: number };
type Training = { id: string; name: string; status: string; training_type: string };
const EMPTY: StudentPage = { items: [], page: 1, pageSize: 8, total: 0 };
const statusLabel = (status: StudentValue["portal_status"]) =>
  status === "HAVENT_LOGIN" ? "Haven’t Login" : status === "ACTIVE" ? "Active" : "Inactive";
const statusVariant = (status: StudentValue["portal_status"]) =>
  status === "ACTIVE" ? "success" : status === "HAVENT_LOGIN" ? "warning" : "danger";

export default function StudentsPage() {
  const api = useApi();
  const { showToast } = useToast();
  const [result, setResult] = useState<StudentPage>(EMPTY);
  const [accounts, setAccounts] = useState<StudentAccountOption[]>([]);
  const [searchDraft, setSearchDraft] = useState("");
  const [search, setSearch] = useState("");
  const [accountId, setAccountId] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [editor, setEditor] = useState<StudentValue | null | undefined>(undefined);
  const [selected, setSelected] = useState<StudentValue | null>(null);
  const [trainings, setTrainings] = useState<Training[]>([]);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [deleting, setDeleting] = useState<StudentValue | null>(null);
  const [showBulkImport, setShowBulkImport] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query = new URLSearchParams({ page: String(page), pageSize: "8", status });
      if (search) query.set("search", search);
      if (accountId !== "ALL") query.set("accountId", accountId);
      setResult(await api<StudentPage>(`/api/v1/internal/students?${query}`));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to load Students");
    } finally {
      setLoading(false);
    }
  }, [api, accountId, page, search, status]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.removeEventListener("focus", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [load]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPage(1);
      setSearch(searchDraft.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchDraft]);

  useEffect(() => {
    void api<{ items: StudentAccountOption[] }>("/api/v1/internal/students/accounts")
      .then((response) => setAccounts(response.items))
      .catch((cause) => setError(cause instanceof Error ? cause.message : "Failed to load Account options"));
  }, [api]);

  const openDetails = async (student: StudentValue) => {
    setSelected(student);
    setTrainings([]);
    setDetailsLoading(true);
    try {
      const response = await api<{ item: StudentValue; trainings: Training[] }>(
        `/api/v1/internal/students/${student.id}`
      );
      setSelected(response.item);
      setTrainings(response.trainings);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to load Student details");
    } finally {
      setDetailsLoading(false);
    }
  };

  const save = async (value: {
    name: string;
    email: string;
    accountId: string;
    companyRole: string;
    portalStatus?: "ACTIVE" | "INACTIVE";
  }) => {
    setBusy(true);
    setDialogError(null);
    try {
      if (editor?.id)
        await api(`/api/v1/internal/students/${editor.id}`, {
          method: "PUT",
          body: JSON.stringify({
            name: value.name,
            accountId: value.accountId,
            companyRole: value.companyRole,
            portalStatus: value.portalStatus,
          }),
        });
      else await api("/api/v1/internal/students", { method: "POST", body: JSON.stringify(value) });
      showToast(editor?.id ? "Student updated successfully." : "Student added successfully.");
      setEditor(undefined);
      setSelected(null);
      await load();
    } catch (cause) {
      setDialogError(cause instanceof Error ? cause.message : "Failed to save Student");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!deleting?.id || deleting.class_history_count > 0) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/api/v1/internal/students/${deleting.id}`, { method: "DELETE" });
      showToast("Student deleted successfully.");
      setDeleting(null);
      setSelected(null);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to delete Student");
      setDeleting(null);
    } finally {
      setBusy(false);
    }
  };

  const resendActivation = async (student: StudentValue) => {
    setBusy(true);
    setError(null);
    try {
      const response = await api<{ expiresAt: string }>(
        `/api/v1/internal/students/${student.id}/resend-activation`,
        { method: "POST" }
      );
      showToast("Student activation email resent successfully.");
      setSelected((current) =>
        current?.id === student.id ? { ...current, activation_expires_at: response.expiresAt } : current
      );
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to resend activation email");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell title="Master Data | Student List">
      <div className="flex flex-col gap-6">
        <section className="flex flex-col justify-between gap-4 rounded-3xl border border-rose-50 bg-white p-5 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-3xl font-medium text-gray-600">Student</h1>
            <p className="mt-1 text-sm text-zinc-600">
              Manage master data for students and their portal accounts. These records are used when adding Training
              Participants.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="soft"
              leftIcon="upload"
              onClick={() => setShowBulkImport(true)}
            >
              Upload Batch
            </Button>
            <AddButton
              onClick={() => {
                setDialogError(null);
                setEditor(null);
              }}
            >
              Add Student
            </AddButton>
          </div>
        </section>

        <section className="rounded-3xl border border-rose-50 bg-white p-5">
          <div className="mb-6 flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
            <Input
              id="student-search"
              label="Search Student"
              leftIcon="search"
              value={searchDraft}
              onChange={(event) => setSearchDraft(event.target.value)}
              placeholder="Search name, email, or role"
              containerClassName="w-full xl:w-60"
            />
            <div className="flex flex-col gap-4 sm:flex-row">
              <Dropdown
                label="Account Name"
                value={accountId}
                onChange={(val) => {
                  setPage(1);
                  setAccountId(val);
                }}
                options={[
                  { label: "All Account", value: "ALL" },
                  ...accounts.map((acc) => ({ label: acc.name, value: acc.id })),
                ]}
                containerClassName="w-full sm:w-52"
              />
              <Dropdown
                label="Portal Status"
                value={status}
                onChange={(val) => {
                  setPage(1);
                  setStatus(val);
                }}
                options={[
                  { label: "All Status", value: "ALL" },
                  { label: "Active", value: "ACTIVE" },
                  { label: "Inactive", value: "INACTIVE" },
                  { label: "Haven’t Login", value: "HAVENT_LOGIN" },
                ]}
                containerClassName="w-full sm:w-44"
              />
            </div>
          </div>

          {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

          {!loading && result.items.length === 0 ? (
            <EmptyState
              description="No Students Found"
              onAdd={() => {
                setDialogError(null);
                setEditor(null);
              }}
              addLabel="Add Student"
            />
          ) : (
            <>
              <div className="overflow-x-auto rounded-xl border border-[#E9E9E9]">
                <table className="table-fixed w-full min-w-[850px] text-left text-sm">
                  <thead className="bg-neutral-100 text-sm font-normal text-zinc-950/60 border-b border-[#E9E9E9]">
                    <tr>
                      <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Name</th>
                      <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Account Name</th>
                      <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Email</th>
                      <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Role</th>
                      <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Portal Status</th>
                      <th className="w-44 whitespace-nowrap px-6 py-3 font-normal text-zinc-950/60 uppercase">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.items.map((row) => (
                      <tr key={row.id} className="border-t border-[#E9E9E9] text-zinc-700 transition-colors hover:bg-neutral-50/50">
                        <td className="px-3 py-3">
                          <button
                            className="text-left font-medium text-rose-600 hover:underline"
                            onClick={() => void openDetails(row)}
                          >
                            {row.name}
                          </button>
                        </td>
                        <td className="px-3 py-3">{row.account_name}</td>
                        <td className="px-3 py-3">{row.email}</td>
                        <td className="px-3 py-3">{row.company_role || <span className="text-zinc-400">—</span>}</td>
                        <td className="px-3 py-3">
                          <Badge variant={statusVariant(row.portal_status)} showDot>
                            {statusLabel(row.portal_status)}
                          </Badge>
                        </td>
                        <td className="w-44 whitespace-nowrap px-6 py-2">
                          <div className="flex items-center gap-1">
                            <IconButton
                              label={`View ${row.name}`}
                              icon="eye"
                              size="sm"
                              onClick={() => void openDetails(row)}
                            />
                            <IconButton
                              label={`Edit ${row.name}`}
                              icon="pencil-line"
                              size="sm"
                              onClick={() => {
                                setDialogError(null);
                                setEditor(row);
                              }}
                            />
                            <IconButton
                              label={
                                row.class_history_count
                                  ? `Cannot delete ${row.name}: has class history`
                                  : `Delete ${row.name}`
                              }
                              icon="trash"
                              variant="danger"
                              size="sm"
                              onClick={() => setDeleting(row)}
                            />
                          </div>
                        </td>
                      </tr>
                    ))}
                    {loading && (
                      <tr>
                        <td colSpan={6} className="px-3 py-10 text-center text-zinc-500">
                          Loading Students…
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="mt-4">
                <Pagination
                  page={page}
                  totalPages={Math.max(1, Math.ceil(result.total / result.pageSize))}
                  pageSize={result.items.length}
                  totalItems={result.total}
                  onPageChange={setPage}
                />
              </div>
            </>
          )}
        </section>
      </div>

      {editor !== undefined && (
        <StudentDialog
          value={editor}
          accounts={accounts}
          busy={busy}
          error={dialogError}
          onClose={() => {
            setEditor(undefined);
            setDialogError(null);
          }}
          onSubmit={save}
        />
      )}
      {showBulkImport && (
        <StudentBulkImportDialog
          api={api}
          onClose={() => setShowBulkImport(false)}
          onComplete={() => {
            void load();
          }}
        />
      )}
      {selected && (
        <StudentDetailsDialog
          student={selected}
          trainings={trainings}
          loading={detailsLoading}
          busy={busy}
          onClose={() => setSelected(null)}
          onEdit={() => {
            setDialogError(null);
            setEditor(selected);
            setSelected(null);
          }}
          onDelete={() => {
            setSelected(null);
            setDeleting(selected);
          }}
          onResendActivation={() => void resendActivation(selected)}
        />
      )}
      {deleting && deleting.class_history_count > 0 ? (
        <Modal open onClose={() => setDeleting(null)}>
          <h2 className="text-2xl font-medium text-gray-600">Student cannot be deleted</h2>
          <div className="my-4 h-px bg-zinc-950/20" />
          <p className="text-sm text-zinc-600">
            {deleting.name} has {deleting.class_history_count} class history record
            {deleting.class_history_count === 1 ? "" : "s"}. The Student and their class history must remain in the
            system.
          </p>
          <div className="mt-6 flex justify-end">
            <Button onClick={() => setDeleting(null)}>Close</Button>
          </div>
        </Modal>
      ) : (
        <DeleteConfirmationModal
          open={Boolean(deleting)}
          itemName={deleting?.name ?? ""}
          description={`Student “${deleting?.name ?? ""}” and its Keycloak account will be permanently deleted. The audit record will be retained.`}
          onClose={() => setDeleting(null)}
          onConfirm={() => void remove()}
          loading={busy}
        />
      )}
    </AppShell>
  );
}
