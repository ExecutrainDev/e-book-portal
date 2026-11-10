import { Suspense } from "react";
import TrainerMonitorClassPage from "@/ui/trainer/monitor-class/page";

export default function Page() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <TrainerMonitorClassPage />
    </Suspense>
  );
}
