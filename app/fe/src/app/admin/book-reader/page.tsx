"use client";

import { Suspense, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/providers/keycloak-provider";
import { PageFlipReader } from "@/ui/trainer/courseware/page-flip-reader";

function AdminBookReaderContent() {
  const searchParams = useSearchParams();
  const { keycloak, activeRole } = useAuth();
  const bookId = searchParams.get("bookId") ?? "";
  const title = searchParams.get("title") ?? "Book";

  const getAccessToken = useCallback(async () => {
    await keycloak.updateToken(30);
    if (!keycloak.token) throw new Error("Admin login session has expired");
    return keycloak.token;
  }, [keycloak]);

  const handleClose = () => {
    window.close();
    window.setTimeout(() => {
      window.location.href = "/admin/trainings";
    }, 150);
  };

  if (!bookId) {
    return <div className="flex h-screen items-center justify-center bg-neutral-950 text-white">Book ID is missing.</div>;
  }
  if (!activeRole) {
    return <div className="flex h-screen items-center justify-center bg-neutral-950 text-white">Opening Book…</div>;
  }

  return (
    <PageFlipReader
      documentPath={`/api/v1/internal/courseware/admin/books/${encodeURIComponent(bookId)}/document`}
      documentTitle={title}
      getAccessToken={getAccessToken}
      activeRole="admin"
      onClose={handleClose}
      isStandaloneTab
    />
  );
}

export default function AdminBookReaderPage() {
  return (
    <Suspense fallback={<div className="flex h-screen items-center justify-center bg-neutral-950 text-white">Opening Book…</div>}>
      <AdminBookReaderContent />
    </Suspense>
  );
}
