"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@mis/ui/badge";
import { AddButton } from "@mis/ui/button";
import { DeleteConfirmationModal } from "@mis/ui/delete-confirmation-modal";
import { Dropdown } from "@mis/ui/dropdown";
import { EmptyState } from "@mis/ui/empty-state";
import { IconButton } from "@mis/ui/icon-button";
import { Input } from "@mis/ui/input";
import { NumberInput } from "@mis/ui/number-input";
import { Pagination } from "@mis/ui/pagination";
import { useApi } from "@/hooks/use-api";
import { useToast } from "@mis/ui/toast";
import { TrainingRoomDialog, type TrainingRoomFormValue } from "./dialog/training-room-dialog";

type TrainingRoom = TrainingRoomFormValue & { id: string; room_code: string; created_at: string; updated_at: string };
type TrainingRoomList = { items: TrainingRoom[]; page: number; pageSize: number; total: number };

function facilitiesLabel(facilities: TrainingRoom["facilities"]) {
  return facilities.length ? facilities.map((facility) => `${facility.name} (${facility.amount})`).join(", ") : "—";
}

export default function TrainingRoomsPage() {
  const api = useApi();
  const { showToast } = useToast();
  const [search, setSearch] = useState("");
  const [draftSearch, setDraftSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [minCapacity, setMinCapacity] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<TrainingRoomList>({ items: [], page: 1, pageSize: 8, total: 0 });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editor, setEditor] = useState<TrainingRoomFormValue | null>(null);
  const [deleting, setDeleting] = useState<TrainingRoom | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query = new URLSearchParams({ page: String(page), pageSize: "8", status });
      if (search) query.set("search", search);
      if (minCapacity) query.set("minCapacity", minCapacity);
      setResult(await api<TrainingRoomList>(`/api/v1/internal/rooms?${query}`));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to load Training Rooms");
    } finally {
      setLoading(false);
    }
  }, [api, page, search, status, minCapacity]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setPage(1);
      setSearch(draftSearch.trim());
    }, 250);
    return () => window.clearTimeout(timeout);
  }, [draftSearch]);

  const save = async (value: Omit<TrainingRoomFormValue, "id" | "room_code">) => {
    setBusy(true);
    setError(null);
    try {
      const id = editor?.id;
      await api(`/api/v1/internal/rooms${id ? `/${id}` : ""}`, {
        method: id ? "PUT" : "POST",
        body: JSON.stringify(value),
      });
      showToast(id ? "Training Room updated successfully." : "Training Room added successfully.");
      setEditor(null);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to save Training Room");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/api/v1/internal/rooms/${deleting.id}`, { method: "DELETE" });
      showToast("Training Room deleted successfully.");
      setDeleting(null);
      if (result.items.length === 1 && page > 1) setPage((value) => value - 1);
      else await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to delete Training Room");
      setDeleting(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell title="Master Data | Training Room">
      <div className="flex flex-col gap-6">
        <section className="flex flex-col justify-between gap-4 rounded-3xl border border-rose-50 bg-white p-5 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-3xl font-medium text-gray-600">Training Room</h1>
            <p className="mt-1 text-sm text-zinc-600">Manage training rooms, capacity, facilities, and availability.</p>
          </div>
          <AddButton onClick={() => setEditor({ name: "", capacity: "", facilities: [], status: "ACTIVE" })}>
            Add Training Room
          </AddButton>
        </section>

        <section className="rounded-3xl border border-rose-50 bg-white p-5">
          <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <Input
              id="training-room-search"
              label="Search Room"
              leftIcon="search"
              value={draftSearch}
              onChange={(event) => setDraftSearch(event.target.value)}
              placeholder="Search code or room name"
              containerClassName="w-full sm:w-64"
            />
            <div className="flex flex-wrap gap-3">
              <NumberInput
                label="Minimum Capacity"
                min={1}
                value={minCapacity}
                onChange={(event) => {
                  setPage(1);
                  setMinCapacity(event.target.value);
                }}
                placeholder="All Capacity"
                containerClassName="w-36"
              />
              <Dropdown
                label="Status"
                value={status}
                onChange={(val) => {
                  setPage(1);
                  setStatus(val);
                }}
                options={[
                  { label: "All Status", value: "ALL" },
                  { label: "Active", value: "ACTIVE" },
                  { label: "Inactive", value: "INACTIVE" },
                ]}
                containerClassName="w-36"
              />
            </div>
          </div>

          {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

          {!loading && result.items.length === 0 ? (
            <EmptyState
              description="No Training Rooms Found"
              onAdd={() => setEditor({ name: "", capacity: "", facilities: [], status: "ACTIVE" })}
              addLabel="Add Training Room"
            />
          ) : (
            <>
              <div className="overflow-x-auto rounded-xl border border-[#E9E9E9]">
                <table className="table-fixed w-full min-w-[760px] text-left text-sm">
                  <thead className="bg-neutral-100 text-sm font-normal text-zinc-950/60 border-b border-[#E9E9E9]">
                    <tr>
                      <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Code</th>
                      <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Room Name</th>
                      <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Capacity</th>
                      <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Facility</th>
                      <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">Status</th>
                      <th className="w-44 whitespace-nowrap px-6 py-3 font-normal text-zinc-950/60 uppercase">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.items.map((room) => (
                      <tr key={room.id} className="border-t border-[#E9E9E9] text-zinc-700 transition-colors hover:bg-neutral-50/50">
                        <td className="px-3 py-3 font-medium">{room.room_code}</td>
                        <td className="px-3 py-3">{room.name}</td>
                        <td className="px-3 py-3">{room.capacity}</td>
                        <td className="max-w-sm px-3 py-3 truncate">{facilitiesLabel(room.facilities)}</td>
                        <td className="px-3 py-3">
                          <Badge variant={room.status === "ACTIVE" ? "success" : "danger"} showDot>
                            {room.status === "ACTIVE" ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                        <td className="w-44 whitespace-nowrap px-6 py-2">
                          <div className="flex items-center gap-1">
                            <IconButton
                              label={`Edit ${room.name}`}
                              icon="pencil-line"
                              size="sm"
                              onClick={() => setEditor(room)}
                            />
                            <IconButton
                              label={`Delete ${room.name}`}
                              icon="trash"
                              variant="danger"
                              size="sm"
                              onClick={() => {
                                setError(null);
                                setDeleting(room);
                              }}
                            />
                          </div>
                        </td>
                      </tr>
                    ))}
                    {loading && (
                      <tr>
                        <td colSpan={6} className="px-3 py-10 text-center text-zinc-500">
                          Loading Training Rooms…
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="mt-4 w-full">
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
      {editor && <TrainingRoomDialog value={editor} busy={busy} onClose={() => setEditor(null)} onSubmit={save} />}
      <DeleteConfirmationModal
        open={Boolean(deleting)}
        itemName={deleting?.name ?? ""}
        description={`Training Room “${deleting?.name ?? ""}” will be permanently deleted. Rooms with bookings cannot be deleted.`}
        onClose={() => setDeleting(null)}
        onConfirm={() => void remove()}
        loading={busy}
      />
    </AppShell>
  );
}
