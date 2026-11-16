"use client";

import { useMemo, useState } from "react";
import { StudentPortalShell } from "@/components/student-portal-shell";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { Dropdown } from "@mis/ui/dropdown";
import { EmptyState } from "@mis/ui/empty-state";
import { Input } from "@mis/ui/input";
import { LordIcon } from "@mis/ui/lord-icon";
import { Pagination } from "@mis/ui/pagination";

export type SkillMatrixRow = {
  id: string;
  participantName: string;
  excel: "Intermediate" | "Beginner" | "Expert" | "-";
  powerBi: "Intermediate" | "Beginner" | "Expert" | "-";
  sql: "Intermediate" | "Beginner" | "Expert" | "-";
  projectManagement: "Intermediate" | "Beginner" | "Expert" | "-";
  leadership: "Intermediate" | "Beginner" | "Expert" | "Running" | "-";
};

export type KnowledgeGainRow = {
  id: string;
  participantName: string;
  preTest: string;
  postTest: string;
  knowledgeGain: string;
  status: "needs_post_test" | "completed";
  reminded?: boolean;
};

const DEFAULT_SKILL_ROWS: SkillMatrixRow[] = [
  {
    id: "1",
    participantName: "Rizky Ananda",
    excel: "Intermediate",
    powerBi: "-",
    sql: "Beginner",
    projectManagement: "Expert",
    leadership: "Running",
  },
  {
    id: "2",
    participantName: "Rizky Ananda",
    excel: "Intermediate",
    powerBi: "-",
    sql: "Beginner",
    projectManagement: "Beginner",
    leadership: "-",
  },
  {
    id: "3",
    participantName: "Rizky Ananda",
    excel: "Intermediate",
    powerBi: "-",
    sql: "Beginner",
    projectManagement: "Beginner",
    leadership: "-",
  },
  {
    id: "4",
    participantName: "Rizky Ananda",
    excel: "Intermediate",
    powerBi: "-",
    sql: "Beginner",
    projectManagement: "Beginner",
    leadership: "-",
  },
  {
    id: "5",
    participantName: "Rizky Ananda",
    excel: "Intermediate",
    powerBi: "-",
    sql: "Beginner",
    projectManagement: "Beginner",
    leadership: "-",
  },
  {
    id: "6",
    participantName: "Rizky Ananda",
    excel: "Intermediate",
    powerBi: "-",
    sql: "Beginner",
    projectManagement: "Beginner",
    leadership: "-",
  },
  {
    id: "7",
    participantName: "Rizky Ananda",
    excel: "Intermediate",
    powerBi: "-",
    sql: "Beginner",
    projectManagement: "Beginner",
    leadership: "-",
  },
  {
    id: "8",
    participantName: "Rizky Ananda",
    excel: "Intermediate",
    powerBi: "-",
    sql: "Beginner",
    projectManagement: "Beginner",
    leadership: "-",
  },
  {
    id: "9",
    participantName: "Rizky Ananda",
    excel: "Intermediate",
    powerBi: "-",
    sql: "Beginner",
    projectManagement: "Beginner",
    leadership: "-",
  },
  {
    id: "10",
    participantName: "Rizky Ananda",
    excel: "Intermediate",
    powerBi: "-",
    sql: "Beginner",
    projectManagement: "Beginner",
    leadership: "-",
  },
  {
    id: "11",
    participantName: "Rizky Ananda",
    excel: "Intermediate",
    powerBi: "-",
    sql: "Beginner",
    projectManagement: "Beginner",
    leadership: "-",
  },
];

const DEFAULT_KNOWLEDGE_ROWS: KnowledgeGainRow[] = [
  {
    id: "1",
    participantName: "Rizky Ananda",
    preTest: "4.00",
    postTest: "Not Taken",
    knowledgeGain: "Needs to finish post test",
    status: "needs_post_test",
  },
  {
    id: "2",
    participantName: "Rizky Ananda",
    preTest: "4.00",
    postTest: "6.00",
    knowledgeGain: "2.00",
    status: "completed",
  },
  {
    id: "3",
    participantName: "Rizky Ananda",
    preTest: "4.00",
    postTest: "10.00",
    knowledgeGain: "6.00",
    status: "completed",
  },
  {
    id: "4",
    participantName: "Rizky Ananda",
    preTest: "4.00",
    postTest: "10.00",
    knowledgeGain: "6.00",
    status: "completed",
  },
  {
    id: "5",
    participantName: "Rizky Ananda",
    preTest: "4.00",
    postTest: "10.00",
    knowledgeGain: "6.00",
    status: "completed",
  },
  {
    id: "6",
    participantName: "Rizky Ananda",
    preTest: "4.00",
    postTest: "10.00",
    knowledgeGain: "6.00",
    status: "completed",
  },
  {
    id: "7",
    participantName: "Rizky Ananda",
    preTest: "4.00",
    postTest: "10.00",
    knowledgeGain: "6.00",
    status: "completed",
  },
  {
    id: "8",
    participantName: "Rizky Ananda",
    preTest: "4.00",
    postTest: "10.00",
    knowledgeGain: "6.00",
    status: "completed",
  },
  {
    id: "9",
    participantName: "Rizky Ananda",
    preTest: "4.00",
    postTest: "10.00",
    knowledgeGain: "6.00",
    status: "completed",
  },
  {
    id: "10",
    participantName: "Rizky Ananda",
    preTest: "4.00",
    postTest: "10.00",
    knowledgeGain: "6.00",
    status: "completed",
  },
  {
    id: "11",
    participantName: "Rizky Ananda",
    preTest: "4.00",
    postTest: "10.00",
    knowledgeGain: "6.00",
    status: "completed",
  },
];

const STATUS_OPTIONS = [
  { label: "All Status", value: "All Status" },
  { label: "Beginner", value: "Beginner" },
  { label: "Intermediate", value: "Intermediate" },
  { label: "Expert", value: "Expert" },
  { label: "Running", value: "Running" },
] as const;

export default function SkillMatrixPage() {
  const [activeTab, setActiveTab] = useState<"skill-matrix" | "knowledge-gain">("skill-matrix");
  const [searchCourse, setSearchCourse] = useState("");
  const [statusFilter, setStatusFilter] = useState("All Status");
  const [currentPage, setCurrentPage] = useState(1);
  const [remindedIds, setRemindedIds] = useState<Record<string, boolean>>({});

  const handleSendReminder = (id: string) => {
    setRemindedIds((prev) => ({ ...prev, [id]: true }));
  };

  // Filter Skill Matrix Rows
  const filteredSkillRows = useMemo(() => {
    return DEFAULT_SKILL_ROWS.filter((row) => {
      const matchSearch =
        !searchCourse.trim() ||
        row.participantName.toLowerCase().includes(searchCourse.toLowerCase());

      const matchStatus =
        statusFilter === "All Status" ||
        row.excel === statusFilter ||
        row.powerBi === statusFilter ||
        row.sql === statusFilter ||
        row.projectManagement === statusFilter ||
        row.leadership === statusFilter;

      return matchSearch && matchStatus;
    });
  }, [searchCourse, statusFilter]);

  // Filter Knowledge Gain Rows
  const filteredKnowledgeRows = useMemo(() => {
    return DEFAULT_KNOWLEDGE_ROWS.filter((row) => {
      const matchSearch =
        !searchCourse.trim() ||
        row.participantName.toLowerCase().includes(searchCourse.toLowerCase());

      const matchStatus =
        statusFilter === "All Status" ||
        (statusFilter === "Running" && row.status === "needs_post_test");

      return matchSearch && matchStatus;
    });
  }, [searchCourse, statusFilter]);

  const itemsPerPage = 8;
  const currentSkillList = filteredSkillRows.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
  const currentKnowledgeList = filteredKnowledgeRows.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const totalCount = activeTab === "skill-matrix"
    ? (filteredSkillRows.length > 0 ? 150 : 0)
    : (filteredKnowledgeRows.length > 0 ? 150 : 0);
  const totalPages = Math.max(1, Math.ceil(totalCount / itemsPerPage));

  const renderSkillBadge = (level: "Intermediate" | "Beginner" | "Expert" | "Running" | "-") => {
    if (level === "-") {
      return <span className="text-zinc-950/60 text-sm font-medium font-sans">-</span>;
    }
    if (level === "Intermediate") {
      return <Badge variant="info" showDot={false}>Intermediate</Badge>;
    }
    if (level === "Beginner") {
      return <Badge variant="neutral" showDot={false}>Beginner</Badge>;
    }
    if (level === "Expert") {
      return <Badge variant="success" showDot={false}>Expert</Badge>;
    }
    if (level === "Running") {
      return <Badge variant="warning" showDot={false}>Running</Badge>;
    }
    return null;
  };

  return (
    <StudentPortalShell title="Skill Matrix">
      <div className="flex w-full flex-col items-start justify-start gap-6 font-sans">
        {/* Main Container Card */}
        <div className="w-full p-5 bg-white rounded-3xl border border-rose-50 flex flex-col justify-start items-start gap-6 shadow-xs">
          {/* Top Pill Tab Switcher */}
          <div className="p-1 bg-neutral-50 rounded-[100px] border border-rose-600 inline-flex items-center gap-2.5">
            <div className="inline-flex items-center gap-3">
              {/* Tab 1: Skill Matrix */}
              <button
                type="button"
                onClick={() => {
                  setActiveTab("skill-matrix");
                  setCurrentPage(1);
                }}
                className={`h-8 px-3 py-2 rounded-[100px] flex items-center gap-2 text-xs font-medium font-sans transition-all cursor-pointer ${
                  activeTab === "skill-matrix"
                    ? "bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-xs"
                    : "text-rose-600 hover:bg-rose-50"
                }`}
              >
                <LordIcon
                  src="figures"
                  size={16}
                  colors={activeTab === "skill-matrix" ? "primary:#ffffff,secondary:#ffffff" : "primary:#de1641,secondary:#de1641"}
                />
                Skill Matrix
              </button>

              {/* Tab 2: Knowledge Gain */}
              <button
                type="button"
                onClick={() => {
                  setActiveTab("knowledge-gain");
                  setCurrentPage(1);
                }}
                className={`h-8 px-3 py-2 rounded-[100px] flex items-center gap-2 text-xs font-medium font-sans transition-all cursor-pointer ${
                  activeTab === "knowledge-gain"
                    ? "bg-radial-[at_50%_0%] from-red-400 to-rose-600 text-white shadow-xs"
                    : "text-rose-600 hover:bg-rose-50"
                }`}
              >
                <LordIcon
                  src="arrow-trending-up"
                  size={16}
                  colors={activeTab === "knowledge-gain" ? "primary:#ffffff,secondary:#ffffff" : "primary:#de1641,secondary:#de1641"}
                />
                Knowledge Gain
              </button>
            </div>
          </div>

          {/* Header & Filter Controls Row */}
          <div className="w-full flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
            <div className="flex-1 flex flex-col justify-start items-start gap-1.5">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-gray-600 text-3xl font-medium font-sans">
                  {activeTab === "skill-matrix" ? "Skill Matrix" : "Knowledge Gain"}
                </h1>
                <Badge variant="info" className="gap-2">
                  <LordIcon
                    src="building"
                    size={14}
                    colors="primary:#3b82f6,secondary:#3b82f6"
                  />
                  PT Hexindo Andiperkasa
                </Badge>
              </div>
              <p className="text-zinc-950/60 text-sm font-normal font-sans">
                {activeTab === "skill-matrix"
                  ? "View the skill progress of participants from the learning path based on current or previously taken courses."
                  : "View the knowledge gained by each participant from taking the pre-test and post-test in the active class."}
              </p>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap items-center gap-4">
              <div className="w-full sm:w-60">
                <Input
                  label="Search Course"
                  leftIcon="search"
                  placeholder="Example: Data Analytics"
                  value={searchCourse}
                  onChange={(e) => {
                    setSearchCourse(e.target.value);
                    setCurrentPage(1);
                  }}
                />
              </div>

              <div className="w-full sm:w-44">
                <Dropdown
                  label="Status"
                  placeholder="All Status"
                  value={statusFilter}
                  options={STATUS_OPTIONS}
                  onChange={(val) => {
                    setStatusFilter(val ?? "All Status");
                    setCurrentPage(1);
                  }}
                />
              </div>
            </div>
          </div>

          {/* Tab 1 Content: Skill Matrix Table */}
          {activeTab === "skill-matrix" && (
            <div className="w-full overflow-x-auto">
              {filteredSkillRows.length === 0 ? (
                <div className="py-12">
                  <EmptyState
                    description="No participants or courses found matching your criteria."
                    size="sm"
                  />
                </div>
              ) : (
                <div className="min-w-[900px] flex flex-col gap-1">
                  {/* Table Header */}
                  <div className="grid grid-cols-[1.6fr_1fr_1fr_1fr_1.4fr_1fr] items-center p-3 bg-neutral-100 rounded-xl border border-rose-50 text-gray-600 text-sm font-medium font-sans">
                    <div>PARTICIPANT</div>
                    <div>EXCEL</div>
                    <div>POWER BI</div>
                    <div>SQL</div>
                    <div>PROJECT MANAGE...</div>
                    <div>LEADERSHIP</div>
                  </div>

                  {/* Table Rows */}
                  <div className="flex flex-col">
                    {currentSkillList.map((row) => (
                      <div
                        key={row.id}
                        className="grid grid-cols-[1.6fr_1fr_1fr_1fr_1.4fr_1fr] items-center px-3 py-3 border-b border-rose-50 hover:bg-neutral-50/80 transition-colors"
                      >
                        <div className="text-zinc-950/60 text-sm font-medium font-sans truncate">
                          {row.participantName}
                        </div>
                        <div>{renderSkillBadge(row.excel)}</div>
                        <div>{renderSkillBadge(row.powerBi)}</div>
                        <div>{renderSkillBadge(row.sql)}</div>
                        <div>{renderSkillBadge(row.projectManagement)}</div>
                        <div>{renderSkillBadge(row.leadership)}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Tab 2 Content: Knowledge Gain Table */}
          {activeTab === "knowledge-gain" && (
            <div className="w-full overflow-x-auto">
              {filteredKnowledgeRows.length === 0 ? (
                <div className="py-12">
                  <EmptyState
                    description="No participants or knowledge gain data found matching your criteria."
                    size="sm"
                  />
                </div>
              ) : (
                <div className="min-w-[900px] flex flex-col gap-1">
                  {/* Table Header */}
                  <div className="grid grid-cols-[1.8fr_1fr_1.2fr_2fr_1.4fr] items-center p-3 bg-neutral-100 rounded-xl border border-rose-50 text-gray-600 text-sm font-medium font-sans">
                    <div>PARTICIPANT</div>
                    <div>PRE-TEST</div>
                    <div>POST-TEST</div>
                    <div>KNOWLEDGE GAIN</div>
                    <div>ACTION</div>
                  </div>

                  {/* Table Rows */}
                  <div className="flex flex-col">
                    {currentKnowledgeList.map((row) => (
                      <div
                        key={row.id}
                        className="grid grid-cols-[1.8fr_1fr_1.2fr_2fr_1.4fr] items-center px-3 py-3 border-b border-rose-50 hover:bg-neutral-50/80 transition-colors"
                      >
                        {/* Participant */}
                        <div className="text-zinc-950/60 text-sm font-medium font-sans truncate">
                          {row.participantName}
                        </div>

                        {/* Pre-Test */}
                        <div className="text-zinc-950/60 text-sm font-medium font-sans">
                          {row.preTest}
                        </div>

                        {/* Post-Test */}
                        <div className="text-zinc-950/60 text-sm font-medium font-sans">
                          {row.postTest}
                        </div>

                        {/* Knowledge Gain */}
                        <div>
                          {row.status === "needs_post_test" ? (
                            <Badge variant="neutral" showDot={false} className="gap-2">
                              <LordIcon
                                src="clock"
                                size={14}
                                colors="primary:#64748b,secondary:#64748b"
                              />
                              Needs to finish post test
                            </Badge>
                          ) : (
                            <Badge
                              variant={parseFloat(row.knowledgeGain) > 3 ? "info" : "orange"}
                              showDot={false}
                            >
                              {row.knowledgeGain}
                            </Badge>
                          )}
                        </div>

                        {/* Action */}
                        <div>
                          {row.status === "needs_post_test" ? (
                            remindedIds[row.id] ? (
                              <Badge variant="success" showDot={false}>
                                Reminder Sent
                              </Badge>
                            ) : (
                              <Button
                                variant="primary"
                                size="sm"
                                rightIcon="send"
                                onClick={() => handleSendReminder(row.id)}
                              >
                                Send Reminder
                              </Button>
                            )
                          ) : (
                            <span className="text-zinc-950/60 text-sm font-medium font-sans">-</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Pagination Footer */}
          {((activeTab === "skill-matrix" && filteredSkillRows.length > 0) ||
            (activeTab === "knowledge-gain" && filteredKnowledgeRows.length > 0)) && (
            <div className="w-full pt-2">
              <Pagination
                page={currentPage}
                totalPages={totalPages}
                pageSize={itemsPerPage}
                totalItems={totalCount}
                onPageChange={setCurrentPage}
              />
            </div>
          )}
        </div>
      </div>
    </StudentPortalShell>
  );
}
