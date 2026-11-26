"use client";

import { Suspense, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { useStudentPortalAuth } from "@/providers/student-portal-auth-provider";
import { PageFlipReader } from "@/components/page-flip-reader";

function ReaderContent() {
  const searchParams = useSearchParams();
  const { keycloak } = useStudentPortalAuth();

  const courseId = searchParams.get("courseId") ?? "";
  const fileId = searchParams.get("fileId") ?? "";
  const type = searchParams.get("type") ?? "book";
  const title = searchParams.get("title") ? decodeURIComponent(searchParams.get("title")!) : "Course Module";

  const getAccessToken = useCallback(async () => {
    if (!keycloak) throw new Error("Student login session is not available");
    await keycloak.updateToken(30);
    if (!keycloak.token) throw new Error("Student login session has expired");
    return keycloak.token;
  }, [keycloak]);

  const documentPath =
    type === "material" && fileId
      ? `/api/v1/internal/courseware/me/${encodeURIComponent(courseId)}/materials/${encodeURIComponent(fileId)}/document`
      : `/api/v1/internal/courseware/me/${encodeURIComponent(courseId)}/book/document`;

  const watermarkText =
    (keycloak?.tokenParsed?.email as string | undefined) ??
    (keycloak?.tokenParsed?.preferred_username as string | undefined) ??
    "ExecuTrain Student Portal";

  const handleClose = () => {
    window.close();
    setTimeout(() => {
      window.location.href = "/e-courseware";
    }, 150);
  };

  if (!courseId) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-neutral-950 p-6 text-white font-sans text-center">
        <h2 className="text-base font-medium text-rose-400">Missing Document Parameters</h2>
        <p className="mt-1 text-xs font-normal text-neutral-400">No course or document ID was provided in the URL.</p>
        <button
          type="button"
          onClick={() => (window.location.href = "/e-courseware")}
          className="mt-4 rounded-full bg-neutral-800 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-700"
        >
          Return to E-Courseware
        </button>
      </div>
    );
  }

  return (
    <PageFlipReader
      documentPath={documentPath}
      documentTitle={title}
      getAccessToken={getAccessToken}
      watermarkText={watermarkText}
      onClose={handleClose}
      isStandaloneTab
    />
  );
}

export default function DedicatedReaderPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen w-screen items-center justify-center bg-neutral-950 text-white font-sans">
          <div className="flex flex-col items-center gap-3">
            <div className="size-8 animate-spin rounded-full border-2 border-rose-500 border-t-transparent" />
            <p className="text-xs font-medium text-neutral-400">Opening dedicated reader…</p>
          </div>
        </div>
      }
    >
      <ReaderContent />
    </Suspense>
  );
}
