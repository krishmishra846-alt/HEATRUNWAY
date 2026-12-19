"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SyntheticMap } from "@/components/SyntheticMap";
import { apiFetch } from "@/lib/api";
import { AssistanceRequestSummary, WarmingCentre } from "@/lib/types";

interface IncidentsResponse {
  total: number;
  kpis: {
    open_requests: number;
    urgent_review: number;
    volunteers_available: number;
    shelter_capacity_available: number;
  };
  items: AssistanceRequestSummary[];
}

export default function CoordinatorDashboardPage() {
  const [data, setData] = useState<IncidentsResponse | null>(null);
  const [centres, setCentres] = useState<WarmingCentre[]>([]);
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const [incRes, cenRes] = await Promise.all([
        apiFetch<IncidentsResponse>("/api/v1/coordinator/incidents", {}, "demo-coordinator"),
        apiFetch<{ items: WarmingCentre[] }>("/api/v1/centres"),
      ]);
      setData(incRes);
      setCentres(cenRes.items);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 15000);
    return () => clearInterval(timer);
  }, []);

  const kpis = data?.kpis;

  return (
    <AppShell role="coordinator">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#18263D]">Winter operations centre</h1>
            <p className="text-sm text-slate-500">
              Demo Town · Outage scenario active · All records are synthetic
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-semibold text-amber-800">
              SIMULATION ACTIVE
            </span>
            <button
              type="button"
              onClick={load}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
          </div>
        </div>

        {/* 4 KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                Open Requests
              </span>
              <span className="h-2.5 w-2.5 rounded-full bg-[#2F6FED]" />
            </div>
            <p className="mt-2 text-3xl font-bold text-[#18263D]">
              {loading ? "—" : kpis?.open_requests ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500">Active community queue</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                Urgent Review
              </span>
              <span className="h-2.5 w-2.5 rounded-full bg-red-600" />
            </div>
            <p className="mt-2 text-3xl font-bold text-[#18263D]">
              {loading ? "—" : kpis?.urgent_review ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500">Short slack or low confidence</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                Volunteers Available
              </span>
              <span className="h-2.5 w-2.5 rounded-full bg-[#16A6A1]" />
            </div>
            <p className="mt-2 text-3xl font-bold text-[#18263D]">
              {loading ? "—" : kpis?.volunteers_available ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500">Verified responders</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                Shelter Capacity
              </span>
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
            </div>
            <p className="mt-2 text-3xl font-bold text-[#18263D]">
              {loading ? "—" : kpis?.shelter_capacity_available ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500">Verified spots available</p>
          </div>
        </div>

        {/* Map + Priority Queue */}
        <div className="grid lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <div>
              <h2 className="text-base font-bold text-[#18263D]">Neighborhood heat-risk map</h2>
              <p className="text-xs text-slate-500">
                Synthetic coordinates · Select a household pin to inspect the case
              </p>
            </div>
            <SyntheticMap
              incidents={data?.items || []}
              centres={centres}
              selectedIncidentId={selectedId}
              onSelectIncident={(id) => setSelectedId(id)}
            />
          </section>

          <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 space-y-3 flex flex-col">
            <div>
              <h2 className="text-base font-bold text-[#18263D]">Priority queue</h2>
              <p className="text-xs text-slate-500">Sorted by Intervention Slack & human review state</p>
            </div>

            <div className="space-y-2.5 flex-1 overflow-y-auto max-h-80 pr-1">
              {(data?.items || []).slice(0, 6).map((inc) => {
                const slack = inc.intervention_slack_min;
                const slackBadge =
                  slack == null
                    ? { text: "UNKNOWN", cls: "bg-amber-50 text-amber-800" }
                    : slack <= 30
                    ? { text: `${slack > 0 ? "+" : ""}${Math.round(slack)} min`, cls: "bg-red-50 text-red-700" }
                    : slack <= 120
                    ? { text: `+${Math.round(slack)} min`, cls: "bg-amber-50 text-amber-800" }
                    : { text: `+${(slack / 60).toFixed(1)} h`, cls: "bg-emerald-50 text-emerald-700" };

                return (
                  <Link
                    key={inc.id}
                    href={`/coordinator/incidents/${inc.id}`}
                    className={`flex items-center justify-between rounded-xl border p-3 transition-colors ${
                      selectedId === inc.id
                        ? "border-[#2F6FED] bg-[#EAF2FF]/50"
                        : "border-slate-200 bg-[#F8FAFC] hover:border-slate-300"
                    }`}
                  >
                    <div>
                      <p className="text-sm font-bold text-[#18263D]">{inc.reference_code}</p>
                      <p className="text-xs text-slate-500 capitalize">
                        {inc.request_type.replace(/_/g, " ")} · {inc.status.replace(/_/g, " ")}
                      </p>
                    </div>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${slackBadge.cls}`}>
                      {slackBadge.text}
                    </span>
                  </Link>
                );
              })}
            </div>

            <p className="text-[11px] text-slate-500 pt-1">
              Select a case to open human review and assignment.
            </p>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
