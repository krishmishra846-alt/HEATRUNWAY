"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { apiFetch } from "@/lib/api";

interface ReportsResponse {
  disclaimer: string;
  total_requests: number;
  by_status: Record<string, number>;
  by_priority: Record<string, number>;
}

export default function CoordinatorReportsPage() {
  const [data, setData] = useState<ReportsResponse | null>(null);

  useEffect(() => {
    apiFetch<ReportsResponse>("/api/v1/coordinator/reports", {}, "demo-coordinator").then(setData);
  }, []);

  return (
    <AppShell role="coordinator">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#18263D]">Operational reports</h1>
          <p className="text-sm text-slate-500">
            Basic operational counts and response lifecycle metrics (synthetic demo data).
          </p>
        </div>

        {data && (
          <>
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
              {data.disclaimer}
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
                <h2 className="text-base font-bold text-[#18263D]">Requests by status (Total: {data.total_requests})</h2>
                <div className="divide-y divide-slate-100 text-xs">
                  {Object.entries(data.by_status).map(([k, v]) => (
                    <div key={k} className="py-2 flex justify-between">
                      <span className="capitalize">{k.replace(/_/g, " ")}</span>
                      <strong className="text-[#18263D]">{v}</strong>
                    </div>
                  ))}
                </div>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
                <h2 className="text-base font-bold text-[#18263D]">Requests by priority tier</h2>
                <div className="divide-y divide-slate-100 text-xs">
                  {Object.entries(data.by_priority).map(([k, v]) => (
                    <div key={k} className="py-2 flex justify-between">
                      <span>{k.replace(/_/g, " ")}</span>
                      <strong className="text-[#18263D]">{v}</strong>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
