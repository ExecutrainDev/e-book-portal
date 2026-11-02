"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@mis/ui/button";
import { Dropdown } from "@mis/ui/dropdown";
import { EmptyState } from "@mis/ui/empty-state";
import { useApi } from "@/hooks/use-api";
import { useToast } from "@mis/ui/toast";

type PersonalAccount = {
  id: string;
  account_code: string;
  name: string;
  status: string;
  personal_student_subject: string | null;
  student_name: string | null;
};

type Student = {
  subject: string;
  name: string;
  username: string;
  email: string | null;
};

export default function PersonalAccountLinksPage() {
  const api = useApi();
  const [accounts, setAccounts] = useState<PersonalAccount[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { showToast } = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await api<{ accounts: PersonalAccount[]; students: Student[] }>(
        "/api/v1/internal/accounts/admin/personal-links"
      );
      setAccounts(result.accounts);
      setStudents(result.students);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load Personal Accounts");
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  const link = async (account: PersonalAccount) => {
    const studentSubject = selected[account.id];
    if (!studentSubject) return;
    setSaving(account.id);
    setError(null);
    try {
      await api(`/api/v1/internal/accounts/admin/personal-links/${account.id}`, {
        method: "PUT",
        body: JSON.stringify({ studentSubject }),
      });
      showToast(`Student linked to Account ${account.account_code} successfully.`);
      setSelected((value) => {
        const next = { ...value };
        delete next[account.id];
        return next;
      });
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not link Student");
    } finally {
      setSaving(null);
    }
  };

  const studentOptions = [
    { value: "", label: "Choose Student" },
    ...students.map((student) => ({
      value: student.subject,
      label: `${student.name} · ${student.username}`,
    })),
  ];

  return (
    <AppShell title="Master Data | Personal Student">
      <div className="flex flex-col gap-6">
        <section className="flex flex-col justify-between gap-4 rounded-3xl border border-rose-50 bg-white p-5 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-3xl font-medium text-gray-600">Personal Student</h1>
            <p className="mt-1 text-sm text-zinc-600">
              Link each Personal Account to one enabled Keycloak user with the Student role. This does not create a Student profile.
            </p>
          </div>
        </section>

        <section className="rounded-3xl border border-rose-50 bg-white p-5">
          {error && (
            <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
              {error}
            </p>
          )}

          {!loading && accounts.length === 0 ? (
            <EmptyState description="No Personal Accounts Found" />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E9E9E9]">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-neutral-100 text-sm font-normal text-zinc-950/60 border-b border-[#E9E9E9]">
                  <tr>
                    <th className="px-4 py-3 font-normal text-zinc-950/40 uppercase">Account Code</th>
                    <th className="px-4 py-3 font-normal text-zinc-950/40 uppercase">Personal Account</th>
                    <th className="px-4 py-3 font-normal text-zinc-950/40 uppercase">Linked Student</th>
                    <th className="px-4 py-3 font-normal text-zinc-950/40 uppercase">Assign Student</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((account) => {
                    const isLinked = Boolean(account.personal_student_subject);
                    return (
                      <tr
                        key={account.id}
                        className="border-t border-[#E9E9E9] text-zinc-700 transition-colors hover:bg-neutral-50/50"
                      >
                        <td className="px-4 py-3 font-medium text-gray-800">{account.account_code}</td>
                        <td className="px-4 py-3">{account.name}</td>
                        <td className="px-4 py-3">
                          {account.student_name ? (
                            <span className="text-gray-800">{account.student_name}</span>
                          ) : (
                            <span className="text-zinc-400">Not linked</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {isLinked ? (
                            <span className="text-sm text-zinc-500">Student already linked</span>
                          ) : (
                            <div className="flex min-w-72 items-center gap-2">
                              <div className="flex-1">
                                <Dropdown
                                  value={selected[account.id] ?? ""}
                                  onChange={(val) =>
                                    setSelected((value) => ({
                                      ...value,
                                      [account.id]: val,
                                    }))
                                  }
                                  options={studentOptions}
                                  placeholder="Choose Student"
                                  className="w-full"
                                />
                              </div>
                              <Button
                                size="sm"
                                disabled={!selected[account.id] || saving === account.id}
                                onClick={() => void link(account)}
                              >
                                {saving === account.id ? "Saving…" : "Assign"}
                              </Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {loading && (
                    <tr>
                      <td colSpan={4} className="px-4 py-10 text-center text-zinc-500">
                        Loading Personal Accounts…
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
