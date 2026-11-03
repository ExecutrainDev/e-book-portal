"use client";

import { useMemo, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@mis/ui/badge";
import { Button, AddButton } from "@mis/ui/button";
import { Dropdown } from "@mis/ui/dropdown";
import { DatePicker } from "@mis/ui/date-picker";
import { EmptyState } from "@mis/ui/empty-state";
import { IconButton } from "@mis/ui/icon-button";
import { LordIcon } from "@mis/ui/lord-icon";
import { Pagination } from "@mis/ui/pagination";
import { TabList, TabButton } from "@mis/ui/tabs";
import { DeleteConfirmationModal } from "@mis/ui/delete-confirmation-modal";
import { useToast } from "@mis/ui/toast";
import { AliasDialog, type CourseAlias } from "./dialog/alias-dialog";
import {
  BatchIssuanceDialog,
  type BatchIssuancePayload,
} from "./dialog/batch-issuance-dialog";
import {
  IssuanceDetailsDialog,
  type IssuedCertificateRecord,
} from "./dialog/issuance-details-dialog";

type CertificateTab = "template" | "aliases" | "issuance";

const INITIAL_ALIASES: CourseAlias[] = [
  {
    id: "alias-1",
    courseName: "Advanced Tableau Techniques",
    aliasName: "Tableau — Visual Analytics Mastery",
    usedSince: "March 2026",
  },
  {
    id: "alias-2",
    courseName: "Python for Data Science",
    aliasName: "Python — Data Analysis and Visualization",
    usedSince: "April 2026",
  },
  {
    id: "alias-3",
    courseName: "SQL Query Optimization",
    aliasName: "SQL — Database Performance Tuning",
    usedSince: "May 2026",
  },
  {
    id: "alias-4",
    courseName: "Google Data Studio",
    aliasName: "Google Data Studio — Reporting Essentials",
    usedSince: "August 2026",
  },
  {
    id: "alias-5",
    courseName: "R for Statistical Analysis",
    aliasName: "R Programming — Statistics and Graphics",
    usedSince: "September 2026",
  },
  {
    id: "alias-6",
    courseName: "AWS Data Analytics",
    aliasName: "Amazon Web Services — Big Data Solutions",
    usedSince: "October 2026",
  },
  {
    id: "alias-7",
    courseName: "Machine Learning Basics",
    aliasName: "ML Foundations — Algorithms Introduction",
    usedSince: "June 2026",
  },
  {
    id: "alias-8",
    courseName: "Excel Data Modeling",
    aliasName: "Microsoft Excel — Advanced Data Techniques",
    usedSince: "July 2026",
  },
];

const INITIAL_ISSUED_CERTIFICATES: IssuedCertificateRecord[] = [
  {
    id: "iss-1",
    trainingCode: "TRN-26109-02",
    courseName: "Advanced PowerPoint Techniques",
    generatedDate: "31 Jul 2026",
    accounts: "PT ABCD, PT IdeateInti",
  },
  {
    id: "iss-2",
    trainingCode: "TRN-26110-03",
    courseName: "Python for Data Science",
    generatedDate: "01 Aug 2026",
    accounts: "PT Hexindo A",
  },
  {
    id: "iss-3",
    trainingCode: "TRN-26111-04",
    courseName: "Effective Communication Skills",
    generatedDate: "02 Aug 2026",
    accounts: "PT Hexindo B",
  },
  {
    id: "iss-4",
    trainingCode: "TRN-26112-05",
    courseName: "Project Management Fundamentals",
    generatedDate: "03 Aug 2026",
    accounts: "PT Hexindo A",
  },
  {
    id: "iss-5",
    trainingCode: "TRN-26113-06",
    courseName: "Creative Graphic Design",
    generatedDate: "04 Aug 2026",
    accounts: "PT Hexindo C",
  },
];

export default function CertificationPage() {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<CertificateTab>("template");

  // Tab 1: Template Settings State
  const [template, setTemplate] = useState("Executrain Standard 2026");
  const [serialFormat, setSerialFormat] = useState("ETJ-{YYYY}-{MM}-{seq4}");
  const [signee, setSignee] = useState("Director, Maja Dwijani");
  const [requirement, setRequirement] = useState(
    "100% Attendance Session + Evaluation Completed"
  );
  const [savingTemplate, setSavingTemplate] = useState(false);

  // Computed sample serial number based on selected format
  const sampleSerial = useMemo(() => {
    if (serialFormat === "ETJ-{YYYY}-{seq5}") return "ETJ-2026-00517";
    if (serialFormat === "CERT-{YYYY}-{MM}-{seq4}") return "CERT-2026-08-0517";
    return "ETJ-2026-08-0517";
  }, [serialFormat]);

  const handleSaveTemplate = () => {
    setSavingTemplate(true);
    setTimeout(() => {
      setSavingTemplate(false);
      showToast("Certificate template settings saved successfully.");
    }, 400);
  };

  // Tab 2: Aliases State
  const [aliases, setAliases] = useState<CourseAlias[]>(INITIAL_ALIASES);
  const [aliasPage, setAliasPage] = useState(1);
  const [aliasEditor, setAliasEditor] = useState<CourseAlias | null | undefined>(undefined);
  const [deletingAlias, setDeletingAlias] = useState<CourseAlias | null>(null);

  const handleSaveAlias = (data: { courseName: string; aliasName: string; usedSince: string }) => {
    if (aliasEditor?.id) {
      setAliases((prev) =>
        prev.map((item) =>
          item.id === aliasEditor.id
            ? { ...item, ...data }
            : item
        )
      );
      showToast(`Alias for "${data.courseName}" updated successfully.`);
    } else {
      const newAlias: CourseAlias = {
        id: `alias-${Date.now()}`,
        ...data,
      };
      setAliases((prev) => [newAlias, ...prev]);
      showToast(`Alias for "${data.courseName}" added successfully.`);
    }
    setAliasEditor(undefined);
  };

  const handleDeleteAlias = () => {
    if (!deletingAlias) return;
    setAliases((prev) => prev.filter((item) => item.id !== deletingAlias.id));
    showToast(`Alias "${deletingAlias.aliasName}" deleted successfully.`);
    setDeletingAlias(null);
  };

  // Tab 3: Certificate Issuance State
  const [issuedRecords, setIssuedRecords] = useState<IssuedCertificateRecord[]>(
    INITIAL_ISSUED_CERTIFICATES
  );
  const [issuancePage, setIssuancePage] = useState(1);
  const [filterCourse, setFilterCourse] = useState("ALL");
  const [filterAccount, setFilterAccount] = useState("ALL");
  const [filterDate, setFilterDate] = useState("");
  const [batchDialogOpen, setBatchDialogOpen] = useState(false);
  const [selectedIssuance, setSelectedIssuance] = useState<IssuedCertificateRecord | null>(null);

  const filteredIssuance = useMemo(() => {
    return issuedRecords.filter((rec) => {
      if (filterCourse !== "ALL" && !rec.courseName.toLowerCase().includes(filterCourse.toLowerCase())) {
        return false;
      }
      if (filterAccount !== "ALL" && !rec.accounts.toLowerCase().includes(filterAccount.toLowerCase())) {
        return false;
      }
      if (filterDate && !rec.generatedDate.toLowerCase().includes(filterDate.toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [issuedRecords, filterCourse, filterAccount, filterDate]);

  const handleGenerateBatch = (payload: BatchIssuancePayload) => {
    const newRecord: IssuedCertificateRecord = {
      id: `iss-${Date.now()}`,
      trainingCode: payload.trainingCode,
      courseName: payload.courseName,
      generatedDate: payload.generatedDate,
      accounts: payload.accounts,
    };
    setIssuedRecords((prev) => [newRecord, ...prev]);
    setBatchDialogOpen(false);
    showToast(`Batch certificates generated for ${payload.trainingCode}.`);
  };

  return (
    <AppShell title="Document & System | Certification">
      <div className="flex flex-col gap-6">
        {/* Top Header Card */}
        <section className="flex flex-col justify-between gap-6 rounded-3xl border border-rose-50 bg-white p-5">
          <div className="flex max-w-2xl flex-col gap-1.5">
            <h1 className="text-3xl font-medium text-gray-600">Certification</h1>
            <p className="text-sm font-normal text-zinc-950/60">
              Settings for the certificate template and the list of naming aliases printed on the certificate
            </p>
          </div>

          {/* 3 Tabs using @mis/ui/tabs Component with full button hover animation */}
          <TabList>
            <TabButton
              active={activeTab === "template"}
              icon="puzzle"
              onClick={() => setActiveTab("template")}
            >
              Template
            </TabButton>

            <TabButton
              active={activeTab === "aliases"}
              icon="pen-nib"
              onClick={() => setActiveTab("aliases")}
            >
              Aliases
            </TabButton>

            <TabButton
              active={activeTab === "issuance"}
              icon="download"
              onClick={() => setActiveTab("issuance")}
            >
              Certificate Issuance
            </TabButton>
          </TabList>
        </section>

        {/* Tab 1: Template Settings & Compact A4 Landscape Certificate Preview */}
        {activeTab === "template" && (
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
            {/* Left Card: Template Settings */}
            <section className="flex flex-1 min-w-0 flex-col gap-6 rounded-3xl border border-rose-50 bg-white p-5 sm:p-6">
              <h2 className="text-2xl font-medium text-rose-600">Template Settings</h2>

              <div className="flex flex-col gap-4">
                <Dropdown
                  label="Template"
                  value={template}
                  onChange={(val) => setTemplate(val)}
                  options={[
                    { label: "Executrain Standard 2026", value: "Executrain Standard 2026" },
                    { label: "Executrain Modern Certificate 2026", value: "Executrain Modern Certificate 2026" },
                    { label: "Executrain Executive Partnership", value: "Executrain Executive Partnership" },
                  ]}
                />

                <div className="flex flex-col gap-1">
                  <Dropdown
                    label="Serial Number Format"
                    value={serialFormat}
                    onChange={(val) => setSerialFormat(val)}
                    options={[
                      { label: "ETJ-{YYYY}-{MM}-{seq4}", value: "ETJ-{YYYY}-{MM}-{seq4}" },
                      { label: "ETJ-{YYYY}-{seq5}", value: "ETJ-{YYYY}-{seq5}" },
                      { label: "CERT-{YYYY}-{MM}-{seq4}", value: "CERT-{YYYY}-{MM}-{seq4}" },
                    ]}
                  />
                  <span className="text-sm font-normal text-zinc-950/60">
                    It will show as: {sampleSerial}
                  </span>
                </div>

                <Dropdown
                  label="Certificate Signee"
                  value={signee}
                  onChange={(val) => setSignee(val)}
                  options={[
                    { label: "Director, Maja Dwijani", value: "Director, Maja Dwijani" },
                    { label: "Head of Training, Budi Santoso", value: "Head of Training, Budi Santoso" },
                    { label: "Operations Lead, Siti Rahma", value: "Operations Lead, Siti Rahma" },
                  ]}
                />

                <Dropdown
                  label="Automatic Issuance Requirement"
                  value={requirement}
                  onChange={(val) => setRequirement(val)}
                  options={[
                    {
                      label: "100% Attendance Session + Evaluation Completed",
                      value: "100% Attendance Session + Evaluation Completed",
                    },
                    {
                      label: "80% Attendance Session + Evaluation Completed",
                      value: "80% Attendance Session + Evaluation Completed",
                    },
                    {
                      label: "Manual Approval Only",
                      value: "Manual Approval Only",
                    },
                  ]}
                />
              </div>

              <div className="my-1 h-px bg-zinc-950/20" />

              <Button
                variant="primary"
                fullWidth
                rightIcon="check-circle"
                disabled={savingTemplate}
                onClick={handleSaveTemplate}
              >
                {savingTemplate ? "Saving Template..." : "Save Template"}
              </Button>
            </section>

            {/* Right Card: Certificate Preview (Reduced Size with A4 Landscape Ratio) */}
            <section className="flex w-full flex-col items-center gap-5 rounded-3xl border border-rose-50 bg-white p-5 sm:p-6 lg:w-[420px] xl:w-[440px] lg:shrink-0">
              <div className="flex w-full items-center justify-between">
                <div>
                  <h2 className="text-2xl font-medium text-rose-600">Certificate Preview</h2>
                  <p className="text-xs text-zinc-500">A4 Landscape Ratio (297 × 210 mm)</p>
                </div>
                <Badge variant="neutral">A4 Landscape</Badge>
              </div>

              {/* Reduced-size A4 Landscape Preview Container */}
              <div className="w-full flex justify-center py-1">
                <div className="relative w-full max-w-[390px] aspect-[297/210] overflow-hidden rounded-2xl border-4 border-double border-rose-950/20 bg-gradient-to-br from-[#FCFBF8] via-[#FFFFFF] to-[#FFF6F7] p-3 sm:p-4 shadow-md flex flex-col justify-between items-center text-center select-none">
                  {/* Subtle Inner Filigree Border */}
                  <div className="pointer-events-none absolute inset-2 rounded-lg border border-rose-900/10" />

                  {/* Top Header / Institution */}
                  <div className="relative z-10 flex flex-col items-center">
                    <span className="font-mono text-[8px] font-semibold tracking-[0.2em] text-gray-400 uppercase">
                      PT EXECUTRAIN INDONESIA
                    </span>
                    <h3 className="font-serif text-xs sm:text-sm font-semibold tracking-wide text-gray-800 uppercase">
                      CERTIFICATE OF ATTENDANCE
                    </h3>
                    <p className="text-[8px] text-zinc-400 uppercase tracking-wider">
                      Diberikan kepada:
                    </p>
                  </div>

                  {/* Recipient Name and Course Info */}
                  <div className="relative z-10 flex flex-col items-center gap-0.5 my-auto">
                    <div className="text-base sm:text-lg font-bold tracking-tight text-rose-600">
                      Rizky Ananda
                    </div>
                    <p className="text-[8px] text-zinc-500">
                      Atas keikutsertaan dalam pelatihan:
                    </p>
                    <div className="max-w-[280px] text-[10px] sm:text-xs font-semibold text-gray-800 leading-tight">
                      Microsoft Power BI — Data Analysis Fundamental
                    </div>
                    <p className="text-[8px] text-zinc-500">
                      14, 17, 19 Agustus 2026
                    </p>
                  </div>

                  {/* Bottom Footer: Serial, Verification Badge, and Signature */}
                  <div className="relative z-10 w-full border-t border-rose-900/10 pt-2 flex items-end justify-between text-left">
                    {/* Left: Serial Number & Verification */}
                    <div className="flex flex-col gap-0.5">
                      <div className="flex items-center gap-1 rounded-full border border-rose-200 bg-white/90 px-2 py-0.5">
                        <LordIcon
                          src="badge-check"
                          size={12}
                          colors="primary:#de1641,secondary:#de1641"
                        />
                        <span className="font-mono text-[8px] font-medium text-gray-700">
                          {sampleSerial}
                        </span>
                      </div>
                      <span className="text-[7px] text-zinc-400">
                        Course Alias: Visual Analytics Mastery
                      </span>
                    </div>

                    {/* Center: Official Seal */}
                    <div className="flex flex-col items-center gap-0.5">
                      <div className="size-8 rounded-full border border-rose-600/40 bg-gradient-to-tr from-rose-50 via-white to-amber-50 shadow-inner flex items-center justify-center">
                        <LordIcon
                          src="badge-check"
                          size={16}
                          colors="primary:#de1641,secondary:#de1641"
                        />
                      </div>
                      <span className="text-[6px] font-semibold tracking-wider text-rose-700 uppercase">
                        OFFICIAL SEAL
                      </span>
                    </div>

                    {/* Right: Signature & Signee */}
                    <div className="flex flex-col items-end text-right">
                      <div className="font-serif italic text-[9px] text-gray-600">
                        Maja Dwijani
                      </div>
                      <div className="h-px w-20 bg-gray-400 mb-0.5" />
                      <span className="text-[8px] font-medium text-gray-800">
                        {signee}
                      </span>
                      <span className="text-[7px] text-zinc-400">
                        Authorized Director
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* Tab 2: Aliases Management with Sales-style Table */}
        {activeTab === "aliases" && (
          <section className="flex flex-col gap-6 rounded-3xl border border-rose-50 bg-white p-5">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <span className="text-2xl font-medium text-rose-600">Aliases</span>
                <span className="text-base font-medium text-gray-600">
                  {" "}
                  - Courses name printed on the certificate
                </span>
              </div>
              <AddButton onClick={() => setAliasEditor(null)}>Add Alias</AddButton>
            </div>

            {aliases.length === 0 ? (
              <EmptyState
                icon="book"
                description="No course aliases found. Add your first certificate alias."
                onAdd={() => setAliasEditor(null)}
                addLabel="Add Alias"
              />
            ) : (
              <>
                {/* Sales-style Table Container */}
                <div className="overflow-x-auto rounded-xl border border-[#E9E9E9]">
                  <table className="table-fixed w-full min-w-[760px] text-left text-sm">
                    <thead className="bg-neutral-100 text-sm font-normal text-zinc-950/60 border-b border-[#E9E9E9]">
                      <tr>
                        <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">
                          Courses Within System
                        </th>
                        <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">
                          Certificate Alias
                        </th>
                        <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">
                          Used Since
                        </th>
                        <th className="w-44 whitespace-nowrap px-6 py-3 font-normal text-zinc-950/60 uppercase">
                          Action
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {aliases.map((item) => (
                        <tr
                          key={item.id}
                          className="border-t border-[#E9E9E9] text-zinc-700 transition-colors hover:bg-neutral-50/50"
                        >
                          <td className="px-3 py-3 text-zinc-950/60 font-medium">
                            {item.courseName}
                          </td>
                          <td className="px-3 py-3 text-zinc-950/60 font-medium">
                            {item.aliasName}
                          </td>
                          <td className="px-3 py-3 text-zinc-950/60">
                            {item.usedSince}
                          </td>
                          <td className="w-44 whitespace-nowrap px-6 py-2">
                            <div className="flex items-center gap-1">
                              <IconButton
                                label={`Edit ${item.courseName}`}
                                icon="pencil-line"
                                size="sm"
                                onClick={() => setAliasEditor(item)}
                              />
                              <IconButton
                                label={`Delete ${item.courseName}`}
                                icon="trash"
                                variant="danger"
                                size="sm"
                                onClick={() => setDeletingAlias(item)}
                              />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Sales-style Pagination */}
                <div className="mt-4 w-full">
                  <Pagination
                    page={aliasPage}
                    totalPages={3}
                    pageSize={8}
                    totalItems={150}
                    onPageChange={setAliasPage}
                  />
                </div>
              </>
            )}
          </section>
        )}

        {/* Tab 3: Certificate Issuance with Sales-style Table */}
        {activeTab === "issuance" && (
          <section className="flex flex-col gap-6 rounded-3xl border border-rose-50 bg-white p-5">
            {/* Header & Generate Batch CTA */}
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <h2 className="text-2xl font-medium text-rose-600">Issued Certificate</h2>
              <Button
                variant="primary"
                leftIcon="badge-check"
                onClick={() => setBatchDialogOpen(true)}
              >
                Generate Batch Per Training
              </Button>
            </div>

            <div className="my-1 h-px bg-zinc-950/20" />

            {/* Filter Bar */}
            <div className="flex flex-wrap items-center gap-4">
              <div className="w-full md:w-44">
                <Dropdown
                  label="Course"
                  value={filterCourse}
                  onChange={(val) => setFilterCourse(val)}
                  options={[
                    { label: "All Course", value: "ALL" },
                    { label: "PowerPoint", value: "PowerPoint" },
                    { label: "Python", value: "Python" },
                    { label: "Communication", value: "Communication" },
                    { label: "Project Management", value: "Project Management" },
                    { label: "Graphic Design", value: "Graphic Design" },
                  ]}
                />
              </div>

              <div className="w-full md:w-44">
                <Dropdown
                  label="Account"
                  value={filterAccount}
                  onChange={(val) => setFilterAccount(val)}
                  options={[
                    { label: "All Account", value: "ALL" },
                    { label: "PT ABCD", value: "PT ABCD" },
                    { label: "PT IdeateInti", value: "PT IdeateInti" },
                    { label: "PT Hexindo A", value: "PT Hexindo A" },
                    { label: "PT Hexindo B", value: "PT Hexindo B" },
                    { label: "PT Hexindo C", value: "PT Hexindo C" },
                  ]}
                />
              </div>

              <div className="w-full md:w-44">
                <DatePicker
                  label="Generated Date"
                  placeholder="Pick a Date"
                  value={filterDate}
                  onChange={(val) => {
                    if (typeof val === "string") setFilterDate(val);
                  }}
                  clearable
                />
              </div>
            </div>

            {/* Sales-style Table */}
            {filteredIssuance.length === 0 ? (
              <EmptyState
                icon="badge-check"
                description="No issued certificates found matching your filters."
                onAdd={() => {
                  setFilterCourse("ALL");
                  setFilterAccount("ALL");
                  setFilterDate("");
                }}
                addLabel="Reset Filters"
              />
            ) : (
              <>
                <div className="overflow-x-auto rounded-xl border border-[#E9E9E9]">
                  <table className="table-fixed w-full min-w-[760px] text-left text-sm">
                    <thead className="bg-neutral-100 text-sm font-normal text-zinc-950/60 border-b border-[#E9E9E9]">
                      <tr>
                        <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">
                          Training
                        </th>
                        <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">
                          Course
                        </th>
                        <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">
                          Generated Date
                        </th>
                        <th className="px-3 py-3 font-normal text-zinc-950/40 uppercase">
                          Accounts
                        </th>
                        <th className="w-44 whitespace-nowrap px-6 py-3 font-normal text-zinc-950/60 uppercase">
                          Action
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredIssuance.map((row) => (
                        <tr
                          key={row.id}
                          className="border-t border-[#E9E9E9] text-zinc-700 transition-colors hover:bg-neutral-50/50"
                        >
                          <td className="px-3 py-3 font-medium text-rose-600">
                            {row.trainingCode}
                          </td>
                          <td className="px-3 py-3 text-zinc-950/60 font-normal">
                            {row.courseName}
                          </td>
                          <td className="px-3 py-3 text-zinc-950/60 font-medium">
                            {row.generatedDate}
                          </td>
                          <td className="px-3 py-3 text-zinc-950/60">
                            {row.accounts}
                          </td>
                          <td className="w-44 whitespace-nowrap px-6 py-2">
                            <div className="flex items-center gap-1">
                              <IconButton
                                label={`View ${row.trainingCode}`}
                                icon="eye"
                                size="sm"
                                onClick={() => setSelectedIssuance(row)}
                              />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Sales-style Pagination */}
                <div className="mt-4 w-full">
                  <Pagination
                    page={issuancePage}
                    totalPages={3}
                    pageSize={8}
                    totalItems={150}
                    onPageChange={setIssuancePage}
                  />
                </div>
              </>
            )}
          </section>
        )}
      </div>

      {/* Add / Edit Alias Dialog */}
      {aliasEditor !== undefined && (
        <AliasDialog
          value={aliasEditor}
          onClose={() => setAliasEditor(undefined)}
          onSubmit={handleSaveAlias}
        />
      )}

      {/* Delete Confirmation Modal */}
      <DeleteConfirmationModal
        open={Boolean(deletingAlias)}
        itemName={deletingAlias?.aliasName ?? ""}
        description={`The certificate alias "${deletingAlias?.aliasName}" for course "${deletingAlias?.courseName}" will be permanently deleted.`}
        onClose={() => setDeletingAlias(null)}
        onConfirm={handleDeleteAlias}
      />

      {/* Batch Issuance Dialog */}
      {batchDialogOpen && (
        <BatchIssuanceDialog
          onClose={() => setBatchDialogOpen(false)}
          onSubmit={handleGenerateBatch}
        />
      )}

      {/* Slide-in Details Drawer */}
      {selectedIssuance && (
        <IssuanceDetailsDialog
          issuance={selectedIssuance}
          onClose={() => setSelectedIssuance(null)}
        />
      )}
    </AppShell>
  );
}
