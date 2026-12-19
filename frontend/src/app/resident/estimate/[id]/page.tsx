"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, AlertTriangle } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { CoolingChart } from "@/components/CoolingChart";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch } from "@/lib/api";
import { HeatEstimate } from "@/lib/types";

function EstimateDetailInner() {
  const params = useParams<{ id: string }>();
  const [estimate, setEstimate] = useState<HeatEstimate | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<HeatEstimate>(`/api/v1/estimates/${params.id}`, {}, "demo-resident")
      .then(setEstimate)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load estimate"))
      .finally(() => setLoading(false));
  }, [params.id]);

  const latestTemp = estimate?.readings?.[estimate.readings.length - 1]?.indoor_temp_c ?? 18.4;

  return (
    <AppShell role="resident">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <Link href="/resident" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2F6FED] hover:underline mb-2">
              <ArrowLeft className="h-3.5 w-3.5" /> Back to dashboard
            </Link>
            <h1 className="text-2xl font-bold text-[#18263D]">Your HeatRunway estimate</h1>
            <p className="text-sm text-slate-500">
              A planning estimate of when your home may reach your selected temperature threshold.
            </p>
          </div>
        </div>

        {loading && <div className="rounded-2xl bg-white p-8 text-sm text-slate-500">Loading estimate...</div>}
        {error && <div className="rounded-2xl bg-red-50 border border-red-200 p-4 text-sm text-red-800">{error}</div>}

        {estimate && (
          <>
            <div className="grid lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                    Estimated time to selected threshold
                  </span>
                  <StatusBadge value={estimate.confidence} label={`${estimate.confidence} CONFIDENCE`} />
                </div>

                <p className="text-4xl font-bold text-[#18263D]">
                  {estimate.runway_low_min != null && estimate.runway_high_min != null
                    ? `${Math.round(estimate.runway_low_min)}–${Math.round(estimate.runway_high_min)} min`
                    : "Insufficient data"}
                </p>

                <p className="text-xs font-semibold text-red-600">
                  {estimate.disclaimer} Do not use this estimate to delay seeking help.
                </p>
                <p className="text-sm text-slate-600">{estimate.explanation}</p>
              </div>

              <div className="lg:col-span-4 rounded-2xl border border-blue-100 bg-[#EAF2FF] p-6 space-y-2">
                <span className="text-xs font-semibold text-slate-600">Selected threshold</span>
                <p className="text-3xl font-bold text-[#18263D]">
                  {(estimate.target_temp_c ?? 15.0).toFixed(1)}°C
                </p>
                <p className="text-xs text-slate-600">For household planning only</p>
                <p className="text-xs text-slate-500 pt-2">
                  Calculated {new Date(estimate.calculated_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </p>
              </div>
            </div>

            <div className="grid lg:grid-cols-12 gap-6">
              <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
                <h2 className="text-base font-bold text-[#18263D]">Estimated cooling trajectory</h2>
                <p className="text-xs text-slate-500">
                  Illustrative model curve — uncertainty grows as forecast horizon increases.
                </p>
                {estimate.runway_low_min != null ? (
                  <CoolingChart
                    currentTempC={latestTemp}
                    targetTempC={estimate.target_temp_c ?? 15.0}
                    runwayLowMin={estimate.runway_low_min}
                    runwayHighMin={estimate.runway_high_min}
                  />
                ) : (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>No numeric cooling trajectory could be plotted due to insufficient or non-cooling inputs.</span>
                  </div>
                )}
              </section>

              <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
                <h2 className="text-base font-bold text-[#18263D]">What drives this estimate</h2>
                <ul className="divide-y divide-slate-100 text-xs text-slate-600">
                  {estimate.inputs_used.map((inp) => (
                    <li key={inp} className="py-2">{inp}</li>
                  ))}
                </ul>
                {estimate.warnings.length > 0 && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 space-y-1">
                    <p className="text-xs font-semibold text-amber-900">Warnings</p>
                    {estimate.warnings.map((w) => (
                      <p key={w} className="text-xs text-amber-800">• {w}</p>
                    ))}
                  </div>
                )}
              </section>
            </div>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-2">
              <h2 className="text-base font-bold text-[#18263D]">Assumptions & Model Limitations</h2>
              <ul className="list-disc pl-5 text-xs text-slate-600 space-y-1">
                {estimate.assumptions.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}

export default function EstimateDetailPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading estimate...</div>}>
      <EstimateDetailInner />
    </Suspense>
  );
}
