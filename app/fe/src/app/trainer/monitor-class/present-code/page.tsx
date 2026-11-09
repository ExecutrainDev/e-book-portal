import { Suspense } from "react";
import PresentCodePage from "@/ui/trainer/monitor-class/present-code/page";

export default function Page() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <PresentCodePage />
    </Suspense>
  );
}

