"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, CloudSnow, RefreshCw } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { CoolingChart } from "@/components/CoolingChart";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch } from "@/lib/api";
import { getSavedSession, saveDemoSession, DEMO_IDENTITIES } from "@/lib/auth";
import { listOfflineReports, QueuedReport, removeOfflineReport } from "@/lib/offlineQueue";
import { AssistanceRequestSummary, HeatEstimate, WeatherResponse } from "@/lib/types";

interface MineResponse {
  items: AssistanceRequestSummary[];
  latest_reading: { indoor_temp_c: number; recorded_at: string } | null;
  latest_estimate: HeatEstimate | null;
}

export default function ResidentDashboardPage() {
  const [data, setData] = useState<MineResponse | null>(null);
  const [weather, setWeather] = useState<WeatherResponse | null>(null);
  const [queued, setQueued] = useState<QueuedReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = async () => {
    setError(null);
    if (!getSavedSession()) {
      saveDemoSession(DEMO_IDENTITIES[0]);
    }
    try {
      const [mineRes, weatherRes, offlineItems] = await Promise.all([
        apiFetch<MineResponse>("/api/v1/requests/mine", {}, "demo-resident"),
        apiFetch<WeatherResponse>("/api/v1/weather?lat=44.6488&lon=-63.5752").catch(() => null),
        listOfflineReports(),
      ]);
      setData(mineRes);
      setWeather(weatherRes);
      setQueued(offlineItems);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load resident dashboard");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    queueMicrotask(() => void loadAll());
  }, []);

  const syncOfflineItem = async (item: QueuedReport) => {
    try {
      await apiFetch("/api/v1/requests", {
        method: "POST",
        body: JSON.stringify(item.payload),
      }, "demo-resident");
      await removeOfflineReport(item.id);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sync failed — still queued locally");
    }
  };

  const latestReq = data?.items?.[0] || null;
  const est = data?.latest_estimate || latestReq?.estimate || null;
  const temp = data?.latest_reading?.indoor_temp_c ?? latestReq?.latest_indoor_temp_c ?? null;

  const runwayLabel =
    est?.runway_low_min != null && est?.runway_high_min != null
      ? `${Math.round(est.runway_low_min)}–${Math.round(est.runway_high_min)} min`
      : "Insufficient data";

  return (
    <AppShell role="resident">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#18263D]">Good evening, Krish</h1>
            <p className="text-sm text-slate-500">
              Your winter readiness snapshot for Demo Town.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-semibold text-amber-800">
              OUTAGE WATCH
            </span>
            <Link
              href="/resident/report"
              className="inline-flex items-center gap-2 rounded-xl bg-[#F59E0B] px-4 py-2 text-sm font-semibold text-[#0B1730] hover:bg-amber-400 transition-colors"
            >
              Report an outage <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {/* Offline Queue Notice */}
        {queued.length > 0 && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-sm text-amber-900">
              <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <strong>Pending sync — not yet received by the response team.</strong>{" "}
                {queued.length} report(s) saved in local offline storage.
              </div>
            </div>
            <button
              type="button"
              onClick={() => syncOfflineItem(queued[0])}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Retry sync now
            </button>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {error}
          </div>
        )}

        {/* 3 KPI Cards */}
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                Indoor Temperature
              </span>
              <span className="h-3 w-3 rounded bg-[#2F6FED]" />
            </div>
            <p className="mt-2 text-3xl font-bold text-[#18263D]">
              {loading ? "—" : temp != null ? `${temp.toFixed(1)}°C` : "No reading"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {data?.latest_reading
                ? `Updated ${new Date(data.latest_reading.recorded_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                : "Submit a reading to start"}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                Warmth Runway
              </span>
              <span className="h-3 w-3 rounded bg-[#F59E0B]" />
            </div>
            <p className="mt-2 text-3xl font-bold text-[#18263D]">
              {loading ? "—" : runwayLabel}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {est ? `${est.confidence} confidence estimate` : "Awaiting readings"}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                Assistance Request
              </span>
              <span className="h-3 w-3 rounded bg-[#16A6A1]" />
            </div>
            <p className="mt-2 text-3xl font-bold text-[#18263D] capitalize">
              {loading ? "—" : latestReq ? latestReq.status.replace(/_/g, " ") : "None"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {latestReq ? `${latestReq.request_type.replace(/_/g, " ")} support` : "No active request"}
            </p>
          </div>
        </div>

        {/* Weather Context Strip */}
        {weather && (
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <CloudSnow className="h-4 w-4 text-[#2F6FED]" />
              <span>
                Outdoor baseline: <strong>{weather.outdoor_temp_c.toFixed(1)} {weather.units}</strong>{" "}
                ({weather.provider})
              </span>
            </div>
            <span>
              Retrieved {new Date(weather.retrieved_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              {weather.stale ? " · Stale/Fallback" : ""}
            </span>
          </div>
        )}

        {/* Main 2-column grid */}
        <div className="grid lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#18263D]">Your warmth estimate</h2>
                <p className="text-xs text-slate-500">
                  Illustrative model output based on submitted readings. Planning estimate only.
                </p>
              </div>
              {est?.id && (
                <Link
                  href={`/resident/estimate/${est.id}`}
                  className="text-xs font-semibold text-[#2F6FED] hover:underline shrink-0"
                >
                  Full details →
                </Link>
              )}
            </div>

            {est && temp != null ? (
              <CoolingChart
                currentTempC={temp}
                targetTempC={est.target_temp_c ?? 15.0}
                runwayLowMin={est.runway_low_min}
                runwayHighMin={est.runway_high_min}
              />
            ) : (
              <div className="h-44 flex items-center justify-center rounded-xl bg-slate-50 text-sm text-slate-500">
                Submit two indoor temperature readings to see your cooling trajectory.
              </div>
            )}
          </section>

          <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="text-lg font-bold text-[#18263D]">Recommended next steps</h2>
            <div className="space-y-3">
              {[
                {
                  num: "1",
                  title: "Keep readings current",
                  desc: "Add another indoor reading in 30 minutes to improve estimate confidence.",
                  href: "/resident/report",
                },
                {
                  num: "2",
                  title: "Review warming centres",
                  desc: "See verified capacity, accessibility, and supplies nearby.",
                  href: "/resident/centres",
                },
                {
                  num: "3",
                  title: "Track your request",
                  desc: "A human coordinator will review and update assignment status.",
                  href: "/resident/requests",
                },
              ].map((step) => (
                <Link
                  key={step.num}
                  href={step.href}
                  className="flex items-start gap-3 rounded-xl border border-slate-100 bg-[#F8FAFC] p-3 hover:border-slate-300 transition-colors"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EAF2FF] text-xs font-bold text-[#2F6FED]">
                    {step.num}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[#18263D]">{step.title}</p>
                    <p className="text-xs text-slate-500">{step.desc}</p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        </div>

        {/* Bottom Assistance Request Banner */}
        <section className="rounded-2xl border border-blue-100 bg-[#EAF2FF] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[#18263D]">Your assistance request</h2>
            {latestReq ? (
              <>
                <p className="text-xs font-medium text-slate-600">
                  {latestReq.reference_code} · {latestReq.request_type.replace(/_/g, " ")} · Submitted{" "}
                  {new Date(latestReq.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </p>
                <p className="text-xs text-slate-600">
                  Use official emergency services (911 / 112) for life-threatening situations.
                </p>
              </>
            ) : (
              <p className="text-xs text-slate-600">
                No active request. Report an outage if indoor temperatures are dropping.
              </p>
            )}
          </div>
          <div className="flex items-center gap-3">
            {latestReq && <StatusBadge value={latestReq.status} />}
            <Link
              href="/resident/requests"
              className="rounded-lg bg-white border border-slate-200 px-3.5 py-2 text-xs font-semibold text-[#18263D] hover:bg-slate-50"
            >
              Manage requests
            </Link>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
