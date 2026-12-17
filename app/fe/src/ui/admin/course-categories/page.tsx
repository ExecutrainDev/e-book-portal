"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { EmptyState } from "@mis/ui/empty-state";
import { useApi } from "@/hooks/use-api";

const PRODUCT_TYPE_OPTIONS = [
  { value: "A", label: "Business User" },
  { value: "B", label: "Power User" },
  { value: "C", label: "Technical" },
  { value: "D", label: "Blended" },
  { value: "E", label: "Softskill" },
] as const;

type CourseCategory = { id: string; product_type: string; product_type_label: string; amount_courses: number | string };

export default function CourseCategoryPage() {
  const api = useApi();
  const [items, setItems] = useState<CourseCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await api<{ items: CourseCategory[] }>("/api/v1/internal/course-categories?page=1&pageSize=100");
      setItems(result.items);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to load product types");
    } finally { setLoading(false); }
  }, [api]);

  useEffect(() => { void load(); }, [load]);

  return (
    <AppShell title="Master Data | Course Category">
      <div className="flex flex-col gap-6">
        <section className="rounded-3xl border border-rose-50 bg-white p-5">
          <h1 className="text-3xl font-medium text-gray-600">Course Category</h1>
          <p className="mt-1 text-sm text-zinc-600">Course categories are identified by Product Type.</p>
        </section>
        <section className="rounded-3xl border border-rose-50 bg-white p-5">
          {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          {!loading && items.length === 0 ? <EmptyState description="No Product Types Found" /> : (
            <div className="overflow-x-auto rounded-xl border border-[#E9E9E9]">
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead className="border-b border-[#E9E9E9] bg-neutral-100 text-zinc-950/60">
                  <tr>
                    <th className="px-3 py-3 font-normal uppercase">Code</th>
                    <th className="px-3 py-3 font-normal uppercase">Product Type</th>
                    <th className="px-3 py-3 font-normal uppercase">Amount Courses</th>
                  </tr>
                </thead>
                <tbody>
                  {PRODUCT_TYPE_OPTIONS.map(({ value, label }) => {
                    const type = items.find((item) => item.product_type === value);
                    return <tr key={value} className="border-t border-[#E9E9E9] text-zinc-700">
                      <td className="px-3 py-3">{value}</td>
                      <td className="px-3 py-3">{label}</td>
                      <td className="px-3 py-3">{Number(type?.amount_courses ?? 0)}</td>
                    </tr>;
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
