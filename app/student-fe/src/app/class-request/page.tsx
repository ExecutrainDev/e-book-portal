"use client";

import { StudentPortalShell } from "@/components/student-portal-shell";
import { UnderConstruction } from "@mis/ui/under-construction";

export default function ClassRequestPage() {
  return (
    <StudentPortalShell title="Class Request">
      <div className="flex w-full flex-col gap-6 font-sans">
        <div className="w-full p-5 bg-white rounded-3xl border border-rose-50 flex flex-col justify-start items-start gap-1.5 shadow-xs">
          <h1 className="text-gray-600 text-3xl font-medium font-sans">Class Request</h1>
          <p className="text-zinc-950/60 text-sm font-normal font-sans">
            Submit and monitor custom training and course requests for your organization.
          </p>
        </div>
        <div className="w-full p-12 bg-white rounded-3xl border border-rose-50 flex justify-center items-center shadow-xs">
          <UnderConstruction />
        </div>
      </div>
    </StudentPortalShell>
  );
}
