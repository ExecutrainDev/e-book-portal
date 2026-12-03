"use client";

import { Suspense, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { ROLES } from "@mis/shared-types";
import { useAuth } from "@/providers/keycloak-provider";
import { PageFlipReader } from "@/ui/trainer/courseware/page-flip-reader";

function TrainerBookReaderContent() {
  const searchParams = useSearchParams();
  const { keycloak, activeRole } = useAuth();
  const trainingId = searchParams.get("trainingId") ?? "";
  const title = searchParams.get("title") ?? "Assigned Book";

  const isAdmin = activeRole === ROLES.ADMIN;

  const getAccessToken = useCallback(async () => {
    await keycloak.updateToken(30);
    if (!keycloak.token) throw new Error("Trainer login session has expired");
    return keycloak.token;
  }, [keycloak]);

  const handleClose = () => {
    window.close();
    window.setTimeout(() => {
      window.location.href = isAdmin ? "/admin/trainings" : "/trainer/my-class-list";
    }, 150);
  };

  if (!trainingId) {
    return <div className="flex h-screen items-center justify-center bg-neutral-950 text-white">Training ID is missing.</div>;
  }
  if (!activeRole) {
    return <div className="flex h-screen items-center justify-center bg-neutral-950 text-white">Opening Book…</div>;
  }

  return (
    <PageFlipReader
      documentPath={isAdmin
        ? `/api/v1/internal/courseware/admin/trainings/${encodeURIComponent(trainingId)}/book/document`
        : `/api/v1/internal/courseware/trainer/me/${encodeURIComponent(trainingId)}/book/document`}
      documentTitle={title}
      getAccessToken={getAccessToken}
      activeRole={isAdmin ? "admin" : "trainer"}
      onClose={handleClose}
      isStandaloneTab
    />
  );
}

export default function TrainerBookReaderPage() {
  return (
    <Suspense fallback={<div className="flex h-screen items-center justify-center bg-neutral-950 text-white">Opening Book…</div>}>
      <TrainerBookReaderContent />
    </Suspense>
  );
}
