"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { apiFetch } from "@/lib/api";
import { SimulatorResponse } from "@/lib/types";

export default function CoordinatorSimulatorPage() {
  const [severity, setSeverity] = useState<"moderate" | "severe" | "extreme">("severe");
  const [durationHours, setDurationHours] = useState(4);
  const [numHouseholds, setNumHouseholds] = useState(10);
  const [numVolunteers, setNumVolunteers] = useState(2);
  const [centreCapacity, setCentreCapacity] = useState(8);
  const [seed, setSeed] = useState(42);
  const [result, setResult] = useState<SimulatorResponse | null>(null);
  const [running, setRunning] = useState(false);

  const runSim = React.useCallback(async () => {
    setRunning(true);
    try {
      const res = await apiFetch<SimulatorResponse>(
        "/api/v1/simulator/run",
        {
          method: "POST",
          body: JSON.stringify({
            storm_severity: severity,
            outage_duration_hours: durationHours,
            num_households: numHouseholds,
            num_volunteers: numVolunteers,
            centre_capacity: centreCapacity,
            seed,
          }),
        },
        "demo-coordinator"
      );
      setResult(res);
    } finally {
      setRunning(false);
    }
  }, [severity, durationHours, numHouseholds, numVolunteers, centreCapacity, seed]);

  useEffect(() => {
    void apiFetch<SimulatorResponse>(
      "/api/v1/simulator/run",
      {
        method: "POST",
        body: JSON.stringify({
          storm_severity: "severe",
          outage_duration_hours: 4,
          num_households: 10,
          num_volunteers: 2,
          centre_capacity: 8,
          seed: 42,
        }),
      },
      "demo-coordinator"
    ).then(setResult);
  }, []);

  return (
    <AppShell role="coordinator">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#18263D]">Outage scenario simulator</h1>
            <p className="text-sm text-slate-500">
              Compare allocation strategies using synthetic households and resources.
            </p>
          </div>
          <span className="inline-flex items-center rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-semibold text-amber-800">
            SIMULATION ONLY
          </span>
        </div>

        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Controls */}
          <section className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
            <h2 className="text-base font-bold text-[#18263D]">Scenario controls</h2>

            <div>
              <span className="block text-xs font-semibold text-slate-600 mb-1.5">Storm severity</span>
              <div className="flex gap-2">
                {(["moderate", "severe", "extreme"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSeverity(s)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold uppercase ${
                      severity === s ? "bg-[#F59E0B] text-[#0B1730]" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="flex justify-between text-xs font-semibold text-slate-600 mb-1">
                <span>Outage duration</span>
                <span className="text-[#18263D] font-bold">{durationHours} hours</span>
              </label>
              <input
                type="range"
                min={1}
                max={12}
                value={durationHours}
                onChange={(e) => setDurationHours(parseInt(e.target.value, 10))}
                className="w-full"
              />
            </div>

            <div>
              <label className="flex justify-between text-xs font-semibold text-slate-600 mb-1">
                <span>Affected households</span>
                <span className="text-[#18263D] font-bold">{numHouseholds} households</span>
              </label>
              <input
                type="range"
                min={4}
                max={30}
                value={numHouseholds}
                onChange={(e) => setNumHouseholds(parseInt(e.target.value, 10))}
                className="w-full"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Volunteers</label>
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={numVolunteers}
                  onChange={(e) => setNumVolunteers(parseInt(e.target.value, 10) || 0)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Centre cap</label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={centreCapacity}
                  onChange={(e) => setCentreCapacity(parseInt(e.target.value, 10) || 0)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Deterministic seed</label>
              <input
                type="number"
                value={seed}
                onChange={(e) => setSeed(parseInt(e.target.value, 10) || 0)}
                className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
              />
            </div>

            <button
              type="button"
              onClick={runSim}
              disabled={running}
              className="w-full rounded-xl bg-[#2F6FED] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
            >
              {running ? "Running..." : "Run comparison"}
            </button>

            <p className="text-[11px] text-slate-500">
              Synthetic outputs only. Not an estimate of real-world lives saved.
            </p>
          </section>

          {/* Comparison Results */}
          <div className="lg:col-span-8 space-y-6">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
              <div>
                <h2 className="text-base font-bold text-[#18263D]">Allocation comparison</h2>
                <p className="text-xs text-slate-500">
                  Illustrative outcomes for the same seeded scenario (Seed {result?.seed ?? seed})
                </p>
              </div>

              {result && (
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-5 space-y-2">
                    <p className="text-sm font-bold text-[#18263D]">First-come-first-served</p>
                    <p className="text-xs text-slate-500">Baseline</p>
                    <p className="text-3xl font-bold text-[#18263D]">
                      {result.first_come_first_served.intervention_windows_met} /{" "}
                      {result.first_come_first_served.requests_total}
                    </p>
                    <p className="text-xs text-slate-600">simulated intervention windows met</p>
                    <div className="text-xs text-slate-500 pt-2 space-y-1 border-t border-slate-200">
                      <p>Assigned: {result.first_come_first_served.requests_assigned}</p>
                      <p>Unresolved: {result.first_come_first_served.unresolved_requests}</p>
                      <p>Avg volunteer workload: {result.first_come_first_served.avg_volunteer_workload}</p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-blue-200 bg-[#EAF2FF]/60 p-5 space-y-2">
                    <p className="text-sm font-bold text-[#18263D]">HeatRunway</p>
                    <p className="text-xs text-slate-500">Intervention slack</p>
                    <p className="text-3xl font-bold text-[#2F6FED]">
                      {result.heatrunway_intervention_slack.intervention_windows_met} /{" "}
                      {result.heatrunway_intervention_slack.requests_total}
                    </p>
                    <p className="text-xs text-slate-600">simulated intervention windows met</p>
                    <div className="text-xs text-slate-600 pt-2 space-y-1 border-t border-blue-200">
                      <p>Assigned: {result.heatrunway_intervention_slack.requests_assigned}</p>
                      <p>Unresolved: {result.heatrunway_intervention_slack.unresolved_requests}</p>
                      <p>Avg volunteer workload: {result.heatrunway_intervention_slack.avg_volunteer_workload}</p>
                    </div>
                  </div>
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
              <h2 className="text-base font-bold text-[#18263D]">What changed?</h2>
              <div className="divide-y divide-slate-100 text-xs">
                <div className="py-2.5 flex justify-between gap-4">
                  <strong className="text-[#18263D]">Baseline</strong>
                  <span className="text-slate-600">Sorted strictly by request arrival time.</span>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <strong className="text-[#18263D]">HeatRunway</strong>
                  <span className="text-slate-600">Considers lower-bound runway minus response estimate.</span>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <strong className="text-[#18263D]">Safety gate</strong>
                  <span className="text-slate-600">Low-confidence cases enter human verification; they are not deprioritized.</span>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <strong className="text-[#18263D]">Output</strong>
                  <span className="text-slate-600">Shows only measured synthetic metrics; no real-world impact claims.</span>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
