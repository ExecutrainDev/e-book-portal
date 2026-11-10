"use client";

import { useEffect, useState } from "react";
import { IconButton } from "@mis/ui/icon-button";
import { Modal } from "@mis/ui/modal";
import { useApi } from "@/hooks/use-api";
import type { AssignedClass } from "../page";

type ParticipantsResponse = {
  accounts: Array<{
    name: string;
    participants: Array<{ name: string }>;
  }>;
};

export function ParticipantsModal({
  open,
  item,
  onClose,
}: {
  open: boolean;
  item: AssignedClass | null;
  onClose: () => void;
}) {
  const api = useApi();
  const [accounts, setAccounts] = useState<ParticipantsResponse["accounts"]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !item?.id) return;
    let active = true;
    setLoading(true);
    setError("");
    setAccounts([]);
    api<ParticipantsResponse>(`/api/v1/internal/trainers/me/trainings/${item.id}/detail`)
      .then((response) => {
        if (active) setAccounts(response.accounts ?? []);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load students.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [api, item?.id, open]);

  if (!open || !item) return null;

  const totalStudents = accounts.reduce((total, account) => total + account.participants.length, 0);

  return (
    <Modal open onClose={onClose} className="max-h-[90vh] w-full max-w-xl overflow-y-auto p-5">
      <div className="flex flex-col gap-5">
        <header className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-2xl font-medium text-gray-600">Students</h2>
            <p className="mt-1 truncate text-sm text-zinc-500">
              {item.courseName}{item.classCode ? ` | ${item.classCode}` : ""}
            </p>
          </div>
          <IconButton label="Close" icon="cross" onClick={onClose} />
        </header>

        <div className="rounded-xl border border-rose-50 bg-neutral-50 p-3 text-sm text-gray-600">
          {loading ? "Loading students..." : `${totalStudents} Student${totalStudents === 1 ? "" : "s"}`}
        </div>

        {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-600">{error}</p>}
        {!loading && !error && totalStudents === 0 && (
          <p className="rounded-xl border border-rose-50 bg-neutral-50 p-5 text-center text-sm text-zinc-500">
            No students are assigned to this class yet.
          </p>
        )}

        {!loading && !error && accounts.length > 0 && (
          <div className="flex flex-col gap-3">
            {accounts.map((account, accountIndex) => (
              <section key={`${account.name}-${accountIndex}`} className="overflow-hidden rounded-xl border border-rose-50">
                <h3 className="bg-neutral-50 px-3 py-2.5 text-sm font-medium text-gray-600">
                  {account.name}
                  <span className="ml-2 text-xs font-normal text-zinc-500">
                    {account.participants.length} Student{account.participants.length === 1 ? "" : "s"}
                  </span>
                </h3>
                <ul className="divide-y divide-rose-50 px-3">
                  {account.participants.map((student, studentIndex) => (
                    <li key={`${student.name}-${studentIndex}`} className="py-2.5 text-sm text-gray-700">
                      {student.name}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
