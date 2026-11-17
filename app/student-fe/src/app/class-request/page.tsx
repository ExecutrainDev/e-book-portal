"use client";

import { useState } from "react";
import { StudentPortalShell } from "@/components/student-portal-shell";
import { Badge } from "@mis/ui/badge";
import { Button } from "@mis/ui/button";
import { DescriptionBox } from "@mis/ui/description-box";
import { EmptyState } from "@mis/ui/empty-state";
import { IconButton } from "@mis/ui/icon-button";
import { LordIcon } from "@mis/ui/lord-icon";
import { Modal } from "@mis/ui/modal";

export type ClassRequestItem = {
  id: string;
  courseName: string;
  requiredCourse: string;
  requesterName: string;
  requesterInitials: string;
  requesterRole: string;
  requesterCompany: string;
  reason: string;
  sentToSales: boolean;
};

const DEFAULT_CLASS_REQUESTS: ClassRequestItem[] = [
  {
    id: "1",
    courseName: "SQL for Business Analyst",
    requiredCourse: "Power BI Fundamental",
    requesterName: "Rizky Ananda",
    requesterInitials: "RA",
    requesterRole: "Business Analyst",
    requesterCompany: "PT Hexindo AndiPerkasa",
    reason:
      "Because the next class talk about a subject which we needed to manage our company data.",
    sentToSales: false,
  },
  {
    id: "2",
    courseName: "SQL for Business Analyst",
    requiredCourse: "Power BI Fundamental",
    requesterName: "Rizky Ananda",
    requesterInitials: "RA",
    requesterRole: "Business Analyst",
    requesterCompany: "PT Hexindo AndiPerkasa",
    reason:
      "Because the next class talk about a subject which we needed to manage our company data.",
    sentToSales: false,
  },
];

export default function ClassRequestPage() {
  const [requests, setRequests] = useState<ClassRequestItem[]>(DEFAULT_CLASS_REQUESTS);
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [alertMessage, setAlertMessage] = useState<string | null>(null);

  const handleOpenSendModal = (id: string) => {
    setSelectedRequestId(id);
    setIsModalOpen(true);
  };

  const handleConfirmSendToSales = () => {
    if (!selectedRequestId) return;
    setRequests((prev) =>
      prev.map((item) =>
        item.id === selectedRequestId ? { ...item, sentToSales: true } : item
      )
    );
    setIsModalOpen(false);
    setSelectedRequestId(null);
    setAlertMessage("Class request successfully sent to Sales team!");
    setTimeout(() => {
      setAlertMessage(null);
    }, 5000);
  };

  return (
    <StudentPortalShell title="Class Request">
      <div className="flex w-full flex-col items-start justify-start gap-6 font-sans">
        {/* 1. Header Box */}
        <div className="w-full p-5 bg-white rounded-3xl border border-rose-50 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shadow-xs">
          <div className="flex flex-col justify-start items-start gap-1.5">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-gray-600 text-3xl font-medium font-sans">
                Class Request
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
              View all class requests from your participants regarding the courses they
              are interested in.
            </p>
          </div>
        </div>

        {/* Success Alert Banner */}
        {alertMessage && (
          <div className="w-full p-4 bg-green-500/10 border border-green-500 rounded-2xl flex items-center gap-3 transition-all">
            <LordIcon
              src="check-circle"
              size={20}
              colors="primary:#22c55e,secondary:#22c55e"
            />
            <span className="text-green-700 text-sm font-medium font-sans">
              {alertMessage}
            </span>
          </div>
        )}

        {/* 2. Main Content Card */}
        <div className="w-full p-5 bg-white rounded-3xl border border-rose-50 flex flex-col justify-start items-start gap-6 shadow-xs">
          {/* Card Header */}
          <div className="w-full flex items-center gap-2">
            <LordIcon
              src="file-check"
              size={20}
              colors="primary:#4b5563,secondary:#9ca3af"
            />
            <h2 className="text-slate-900 text-base font-medium font-sans">
              All Class Request
            </h2>
          </div>

          {/* Requests List */}
          {requests.length === 0 ? (
            <div className="py-12 w-full">
              <EmptyState
                description="No class requests found from your participants."
                size="sm"
              />
            </div>
          ) : (
            <div className="w-full flex flex-col gap-4">
              {requests.map((item) => (
                <div
                  key={item.id}
                  className="w-full p-4 bg-neutral-100 rounded-xl border border-gray-200 flex flex-col justify-center items-start gap-3 transition-all"
                >
                  {/* Top Row: Course Info & Send Request Button */}
                  <div className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      {/* Green radial gradient course badge */}
                      <div className="size-10 px-3 py-2.5 bg-radial-[at_50%_0%] from-green-400 to-green-600 rounded-[100px] flex justify-center items-center gap-3 shadow-xs shrink-0">
                        <LordIcon
                          src="student-cap"
                          size={20}
                          colors="primary:#ffffff,secondary:#ffffff"
                        />
                      </div>
                      <div className="flex flex-col justify-start items-start gap-0.5">
                        <div className="text-gray-600 text-base font-medium font-sans">
                          {item.courseName}
                        </div>
                        <div className="text-sm font-sans">
                          <span className="text-zinc-950/60 font-normal">Require: </span>
                          <span className="text-zinc-950/60 font-medium">
                            {item.requiredCourse}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Button or Status Badge */}
                    <div className="shrink-0">
                      {item.sentToSales ? (
                        <Badge variant="success" showDot={false}>
                          Request Sent to Sales
                        </Badge>
                      ) : (
                        <Button
                          variant="primary"
                          size="sm"
                          rightIcon="send"
                          onClick={() => handleOpenSendModal(item.id)}
                        >
                          Send Request To Sales
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Divider line */}
                  <div className="w-full border-t border-zinc-950/10" />

                  {/* Requested by header */}
                  <div className="flex items-center gap-2">
                    <LordIcon
                      src="avatar"
                      size={18}
                      colors="primary:#4b5563,secondary:#9ca3af"
                    />
                    <span className="text-slate-900 text-sm font-normal font-sans">
                      Requested by:
                    </span>
                  </div>

                  {/* Requester user details */}
                  <div className="flex items-center gap-3">
                    <div className="size-10 px-3 py-2.5 bg-radial-[at_50%_0%] from-red-400 to-orange-600 rounded-[100px] flex justify-center items-center gap-3 shadow-xs shrink-0">
                      <span className="text-white text-base font-medium font-sans">
                        {item.requesterInitials}
                      </span>
                    </div>
                    <div className="flex-1 flex flex-col justify-center items-start gap-0.5 min-w-0">
                      <div className="text-gray-600 text-sm font-medium font-sans truncate">
                        {item.requesterName}
                      </div>
                      <div className="text-zinc-950/60 text-xs font-normal font-sans truncate">
                        {item.requesterRole} - {item.requesterCompany}
                      </div>
                    </div>
                  </div>

                  {/* Reason Box (Disabled since submitted by student) */}
                  <div className="w-full">
                    <DescriptionBox
                      label="Reason *"
                      value={item.reason}
                      disabled
                      minHeightClassName="min-h-[56px]"
                      className="bg-neutral-50/80 border-slate-900/30 text-gray-600 font-sans cursor-not-allowed"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 3. Send Request To Sales Confirmation Modal */}
      <Modal
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        className="w-[480px] max-w-full p-5 bg-white rounded-3xl border border-rose-50 flex flex-col gap-6 shadow-2xl font-sans"
      >
        <div className="w-full flex flex-col gap-4">
          <div className="w-full flex justify-between items-start">
            <h2 className="text-gray-600 text-2xl font-medium font-sans">
              Send Request To Sales?
            </h2>
            <IconButton
              icon="close"
              label="Close"
              size="sm"
              onClick={() => setIsModalOpen(false)}
            />
          </div>

          <div className="border-b border-rose-50 w-full" />

          <p className="text-zinc-950/60 text-sm font-normal font-sans">
            Are you sure you want to forward this class request to the ExecuTrain sales
            team for scheduling and follow-up?
          </p>
        </div>

        <div className="w-full flex items-center gap-3">
          <Button
            variant="gray"
            fullWidth
            className="rounded-[100px] border border-zinc-200"
            onClick={() => setIsModalOpen(false)}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            fullWidth
            onClick={handleConfirmSendToSales}
          >
            Yes, Send Request
          </Button>
        </div>
      </Modal>
    </StudentPortalShell>
  );
}
