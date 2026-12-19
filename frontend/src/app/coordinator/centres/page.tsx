"use client";

import React, { useEffect, useState } from "react";
import { Plus, RefreshCw } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch } from "@/lib/api";
import { WarmingCentre } from "@/lib/types";

export default function CoordinatorCentresPage() {
  const [centres, setCentres] = useState<WarmingCentre[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState("");
  const [zoneName, setZoneName] = useState("Demo Town North");
  const [capTotal, setCapTotal] = useState("15");
  const [capAvail, setCapAvail] = useState("15");
  const [error, setError] = useState<string | null>(null);

  const loadCentres = () => {
    apiFetch<{ items: WarmingCentre[] }>("/api/v1/centres")
      .then((res) => setCentres(res.items))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load centres"));
  };

  useEffect(() => {
    loadCentres();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch(
        "/api/v1/centres",
        {
          method: "POST",
          body: JSON.stringify({
            name,
            zone_name: zoneName,
            capacity_total: parseInt(capTotal, 10),
            capacity_available: parseInt(capAvail, 10),
            accessibility_json: { label: "Wheelchair access" },
            status: "verified",
          }),
        },
        "demo-coordinator"
      );
      setName("");
      setShowAdd(false);
      loadCentres();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add centre");
    }
  };

  const handleVerifyRefresh = async (c: WarmingCentre) => {
    try {
      await apiFetch(
        `/api/v1/centres/${c.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ verify_now: true, status: "verified" }),
        },
        "demo-coordinator"
      );
      loadCentres();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to verify centre");
    }
  };

  const totalAvailable = centres.filter((c) => c.status === "verified").reduce((acc, c) => acc + c.capacity_available, 0);
  const supplyAlerts = centres.filter((c) => c.status !== "verified" || c.capacity_available === 0).length;

  return (
    <AppShell role="coordinator">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#18263D]">Warming centre network</h1>
            <p className="text-sm text-slate-500">
              Manage capacity, accessibility, supplies, and verification freshness.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd(!showAdd)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2F6FED] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> Add centre
          </button>
        </div>

        {error && <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-800">{error}</div>}

        {showAdd && (
          <form onSubmit={handleAdd} className="rounded-2xl border border-slate-200 bg-white p-5 grid sm:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Centre name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Zone</label>
              <input
                type="text"
                value={zoneName}
                onChange={(e) => setZoneName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Total cap</label>
                <input
                  type="number"
                  value={capTotal}
                  onChange={(e) => setCapTotal(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Avail</label>
                <input
                  type="number"
                  value={capAvail}
                  onChange={(e) => setCapAvail(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>
            <button type="submit" className="rounded-lg bg-[#F59E0B] px-4 py-2 text-xs font-semibold text-[#0B1730]">
              Save centre
            </button>
          </form>
        )}

        {/* 3 KPI Cards */}
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <span className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">Registered Centres</span>
            <p className="mt-2 text-3xl font-bold text-[#18263D]">{centres.length}</p>
            <p className="mt-1 text-xs text-slate-500">Across Demo Town</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <span className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">Available Capacity</span>
            <p className="mt-2 text-3xl font-bold text-[#18263D]">{totalAvailable}</p>
            <p className="mt-1 text-xs text-slate-500">Verified spots open</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <span className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">Verification Alerts</span>
            <p className="mt-2 text-3xl font-bold text-[#18263D]">{supplyAlerts}</p>
            <p className="mt-1 text-xs text-slate-500">Stale or full centres</p>
          </div>
        </div>

        {/* Directory Table */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-[#18263D]">Centre directory</h2>
            <p className="text-xs text-slate-500">Capacity is not guaranteed until verified by the centre.</p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-3 pr-4">Centre</th>
                  <th className="py-3 pr-4">Capacity</th>
                  <th className="py-3 pr-4">Accessibility</th>
                  <th className="py-3 pr-4">Supplies</th>
                  <th className="py-3 pr-4">Last Verified</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {centres.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3.5 pr-4 font-bold text-[#18263D]">{c.name}</td>
                    <td className="py-3.5 pr-4">
                      {c.capacity_available} / {c.capacity_total}
                    </td>
                    <td className="py-3.5 pr-4">{String(c.accessibility_json?.label || "Check")}</td>
                    <td className="py-3.5 pr-4">
                      {c.resources.length > 0
                        ? c.resources.map((r) => `${r.resource_type}: ${r.quantity_available}`).join(", ")
                        : "Not confirmed"}
                    </td>
                    <td className="py-3.5 pr-4">
                      {new Date(c.verified_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </td>
                    <td className="py-3.5 pr-4">
                      <StatusBadge value={c.status} />
                    </td>
                    <td className="py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleVerifyRefresh(c)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#2F6FED] hover:underline"
                      >
                        <RefreshCw className="h-3 w-3" /> Verify now
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs font-medium text-amber-900">
            Stale or unverified capacity must never be presented as confirmed availability.
          </div>
        </div>
      </div>
    </AppShell>
  );
}
