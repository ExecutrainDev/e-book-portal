"use client";

import { useState, useMemo, useEffect, useCallback } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { useApi } from "@/hooks/use-api";
import { useAuth } from "@/providers/keycloak-provider";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { DatePicker } from "@mis/ui/date-picker";
import { Dropdown } from "@mis/ui/dropdown";
import { EmptyState } from "@mis/ui/empty-state";
import { Input } from "@mis/ui/input";
import { Pagination } from "@mis/ui/pagination";
import { useToast } from "@mis/ui/toast";
import { LordIcon } from "@mis/ui/lord-icon";

export type FinishedClassItem = {
  id: string;
  courseCode?: string;
  courseName: string;
  accountType: "PUBLIC" | "PRIVATE";
  accountName?: string;
  accountCount?: number;
  participantCount?: number;
  classType: "Public" | "Private";
  dateSession: string[];
  dateSessionDisplay: string;
  roomOrPlace: string;
  status: "Finished";
};

// 1 dummy finished training matching the seeded COMPLETED database training
const DUMMY_FINISHED_CLASS: FinishedClassItem[] = [
  {
    id: "f1a2c3d4-0009-4000-8000-000000000001",
    courseCode: "CRS-COMM-001",
    courseName: "Communication Fundamentals",
    accountType: "PRIVATE",
    accountName: "PT Hexindo Adiperkasa",
    participantCount: 8,
    classType: "Private",
    dateSession: ["2026-10-24", "2026-10-28"],
    dateSessionDisplay: "24, 28 Oct 2026",
    roomOrPlace: "Demo Room",
    status: "Finished",
  },
];

export default function TrainerFinishedClassPage() {
  const api = useApi();
  const { keycloak, activeRole } = useAuth();
  const { showToast } = useToast();

  const [_loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [classes, setClasses] = useState<FinishedClassItem[]>(DUMMY_FINISHED_CLASS);
  const [searchQuery, setSearchQuery] = useState("");
  const [dateSessionFilter, setDateSessionFilter] = useState("");
  const [accountFilter, setAccountFilter] = useState("ALL");
  const [classTypeFilter, setClassTypeFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const pageSize = 5;

  const [accountOptions, setAccountOptions] = useState([
    { label: "All Account", value: "ALL" },
    { label: "Public", value: "PUBLIC" },
    { label: "PT Hexindo Adiperkasa", value: "PT Hexindo Adiperkasa" },
  ]);

  const classTypeOptions = [
    { label: "All Type", value: "ALL" },
    { label: "Public", value: "Public" },
    { label: "Private", value: "Private" },
  ];

  const loadClasses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api<{
        items: FinishedClassItem[];
        accounts?: Array<{ label: string; value: string }>;
      }>("/api/v1/internal/trainers/me/classes");

      const finishedOnly = (res.items || []).filter(
        (item) => (item.status as string) === "Finished"
      );

      if (finishedOnly.length > 0) {
        setClasses(finishedOnly);
        const distinctAccounts = Array.from(
          new Set(finishedOnly.map((i) => i.accountName).filter((n): n is string => Boolean(n)))
        );
        setAccountOptions([
          { label: "All Account", value: "ALL" },
          { label: "Public", value: "PUBLIC" },
          ...distinctAccounts.map((name) => ({ label: name, value: name })),
        ]);
      } else {
        setClasses(DUMMY_FINISHED_CLASS);
      }
    } catch {
      setClasses(DUMMY_FINISHED_CLASS);
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    void loadClasses();
  }, [loadClasses]);

  const filteredClasses = useMemo(() => {
    return classes.filter((item) => {
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesName = item.courseName.toLowerCase().includes(query);
        const matchesCode = item.courseCode?.toLowerCase().includes(query);
        if (!matchesName && !matchesCode) return false;
      }

      if (classTypeFilter !== "ALL" && item.classType !== classTypeFilter) {
        return false;
      }

      if (accountFilter !== "ALL") {
        if (accountFilter === "PUBLIC" && item.accountType !== "PUBLIC") {
          return false;
        }
        if (accountFilter !== "PUBLIC" && item.accountName !== accountFilter) {
          return false;
        }
      }

      if (dateSessionFilter) {
        const matchesDate = item.dateSession.some((d) => d === dateSessionFilter);
        if (!matchesDate) return false;
      }

      return true;
    });
  }, [classes, searchQuery, classTypeFilter, accountFilter, dateSessionFilter]);

  const totalPages = Math.ceil(filteredClasses.length / pageSize) || 1;
  const paginatedClasses = filteredClasses.slice((page - 1) * pageSize, page * pageSize);

  const handleDownloadRecap = async (item: FinishedClassItem, lang: "en" | "id") => {
    try {
      setDownloadingId(item.id);
      const langLabel = lang === "en" ? "English" : "Bahasa Indonesia";
      showToast(`Generating ${langLabel} recap report for ${item.courseName}...`);

      try {
        await keycloak.updateToken(30);
      } catch {
        await keycloak.login();
        return;
      }

      const token = keycloak.token;
      if (!token) throw new Error("No Keycloak token available");

      const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://api.localhost:4000";
      const response = await fetch(
        `${apiBaseUrl}/api/v1/internal/trainers/me/trainings/${item.id}/recap-pdf?lang=${lang}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "X-Active-Role": activeRole ?? "trainer",
          },
        }
      );

      if (!response.ok) {
        throw new Error(`Failed to download recap report (status ${response.status})`);
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const cleanName = item.courseName.replace(/[^a-zA-Z0-9_-]/g, "_");
      a.download = `Training_Report_${lang.toUpperCase()}_${cleanName}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      showToast(`${langLabel} recap report downloaded successfully!`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to download recap report";
      showToast(msg);
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <AppShell title="Trainer | Finished Class">
      <div className="flex flex-col gap-6">
        {/* Header Banner */}
        <section className="flex flex-col justify-between gap-1.5 rounded-3xl border border-rose-50 bg-white p-5">
          <h1 className="text-3xl font-medium text-gray-600 font-sans">Finished Class</h1>
          <p className="text-sm font-normal text-zinc-950/60 font-sans">
            This page displays all finished class for you to recap.
          </p>
        </section>

        {/* Main Card */}
        <section className="flex flex-col gap-6 rounded-3xl border border-rose-50 bg-white p-5">
          {/* Filters Row */}
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            {/* Search Course Name */}
            <Input
              label="Search Course Name"
              placeholder="Example: Data Analytics"
              leftIcon="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              containerClassName="w-60"
            />

            {/* Dropdown & Date Filters */}
            <div className="flex flex-wrap items-center gap-4">
              <DatePicker
                label="Date Session"
                mode="single"
                value={dateSessionFilter}
                onChange={(val) => {
                  setPage(1);
                  setDateSessionFilter(typeof val === "string" ? val : val[0] || "");
                }}
                placeholder="Pick Date"
                clearable
                containerClassName="w-44"
              />
              <Dropdown
                label="Account"
                value={accountFilter}
                onChange={(val) => {
                  setPage(1);
                  setAccountFilter(val);
                }}
                options={accountOptions}
                containerClassName="w-44"
              />
              <Dropdown
                label="All Class Type"
                value={classTypeFilter}
                onChange={(val) => {
                  setPage(1);
                  setClassTypeFilter(val);
                }}
                options={classTypeOptions}
                containerClassName="w-44"
              />
            </div>
          </div>

          {/* Table */}
          {filteredClasses.length === 0 ? (
            <EmptyState description="No Finished Classes Found" />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E9E9E9] min-h-[260px]">
              <table className="w-full min-w-[950px] text-left text-sm font-sans">
                <thead className="border-b border-[#E9E9E9] bg-neutral-100 text-sm font-normal text-zinc-950/60">
                  <tr>
                    <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">COURSE</th>
                    <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">ACCOUNT</th>
                    <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">CLASS TYPE</th>
                    <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">DATE SESSION</th>
                    <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">ROOM OR PLACE</th>
                    <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">STATUS</th>
                    <th className="px-3.5 py-3 font-normal text-zinc-950/40 uppercase">ACTION</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9E9E9]">
                  {paginatedClasses.map((item) => (
                    <tr key={item.id} className="transition-colors hover:bg-neutral-50/50">
                      <td className="px-3.5 py-3 font-medium text-zinc-950/70">
                        <div>{item.courseName}</div>
                        {item.courseCode && (
                          <div className="text-xs text-zinc-400">| {item.courseCode}</div>
                        )}
                      </td>
                      <td className="px-3.5 py-3 font-medium text-sm">
                        {item.accountType === "PUBLIC" ? (
                          <span>
                            <span className="text-zinc-950/60">Public (</span>
                            <span className="text-rose-600">{item.accountCount ?? 1} Account</span>
                            <span className="text-zinc-950/60">)</span>
                          </span>
                        ) : (
                          <div className="flex flex-col gap-0.5">
                            <span className="text-zinc-950/60">{item.accountName}</span>
                            <span className="text-xs font-medium text-rose-600">
                              {item.participantCount} Participant
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="px-3.5 py-3">
                        <Badge variant={item.classType === "Public" ? "warning" : "info"} showDot>
                          {item.classType}
                        </Badge>
                      </td>
                      <td className="px-3.5 py-3 font-medium text-zinc-950/60">
                        {item.dateSessionDisplay}
                      </td>
                      <td className="px-3.5 py-3 font-medium text-zinc-950/60">
                        {item.roomOrPlace}
                      </td>
                      <td className="px-3.5 py-3">
                        <Badge variant="success" showDot>
                          {item.status}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3">
                        <div className="relative inline-block text-left">
                          <Button
                            variant="ghost"
                            size="sm"
                            leftIcon="download"
                            disabled={downloadingId === item.id}
                            className="outline outline-1 outline-offset-[-1px] outline-rose-50 !bg-neutral-50 !text-gray-600 hover:!bg-neutral-100 hover:outline-rose-300 font-sans cursor-pointer disabled:opacity-50"
                            onClick={() =>
                              setOpenMenuId((prev) => (prev === item.id ? null : item.id))
                            }
                          >
                            {downloadingId === item.id ? "Generating..." : "Download Recap"}
                          </Button>

                          {/* Dropdown Menu matching the More Menu style in monitor-class */}
                          {openMenuId === item.id && (
                            <>
                              <div
                                className="fixed inset-0 z-20"
                                onClick={() => setOpenMenuId(null)}
                              />
                              <div className="absolute right-0 top-full mt-2 w-64 bg-white rounded-[28px] shadow-[0px_10px_36px_0px_rgba(0,0,0,0.12)] border border-rose-100 p-3 flex flex-col gap-1.5 z-30 animate-in fade-in slide-in-from-top-1 duration-150">
                                <button
                                  type="button"
                                  disabled={downloadingId === item.id}
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    void handleDownloadRecap(item, "en");
                                  }}
                                  className="group self-stretch h-10 px-3.5 py-2 rounded-2xl inline-flex justify-start items-center gap-3 text-gray-600 hover:bg-rose-50 hover:text-rose-600 transition-colors text-xs font-medium font-sans cursor-pointer disabled:opacity-50"
                                >
                                  <LordIcon
                                    src="file-text"
                                    size={18}
                                    trigger="hover"
                                    target="button"
                                    colors="primary:#de1641,secondary:#de1641"
                                    className="transition-colors group-hover:[--lord-icon-primary:#de1641] group-hover:[--lord-icon-secondary:#de1641]"
                                  />
                                  <span>English</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={downloadingId === item.id}
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    void handleDownloadRecap(item, "id");
                                  }}
                                  className="group self-stretch h-10 px-3.5 py-2 rounded-2xl inline-flex justify-start items-center gap-3 text-gray-600 hover:bg-rose-50 hover:text-rose-600 transition-colors text-xs font-medium font-sans cursor-pointer disabled:opacity-50"
                                >
                                  <LordIcon
                                    src="file-text"
                                    size={18}
                                    trigger="hover"
                                    target="button"
                                    colors="primary:#de1641,secondary:#de1641"
                                    className="transition-colors group-hover:[--lord-icon-primary:#de1641] group-hover:[--lord-icon-secondary:#de1641]"
                                  />
                                  <span>Bahasa Indonesia</span>
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          <Pagination
            page={page}
            totalPages={totalPages}
            pageSize={pageSize}
            totalItems={filteredClasses.length}
            onPageChange={setPage}
          />
        </section>
      </div>
    </AppShell>
  );
}
