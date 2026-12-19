"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch } from "@/lib/api";
import { WarmingCentre } from "@/lib/types";

export default function ResidentCentresPage() {
  const [centres, setCentres] = useState<WarmingCentre[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ items: WarmingCentre[] }>("/api/v1/centres")
      .then((res) => setCentres(res.items))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell role="resident">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#18263D]">Warming centres</h1>
          <p className="text-sm text-slate-500">
            Capacity is not guaranteed until verified by the centre. Stale entries require confirmation.
          </p>
        </div>

        {loading ? (
          <div className="rounded-2xl bg-white p-8 text-sm text-slate-500">Loading warming centres...</div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {centres.map((c) => (
              <div key={c.id} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-bold text-[#18263D]">{c.name}</h2>
                    <p className="text-xs text-slate-500">{c.zone_name}</p>
                  </div>
                  <StatusBadge value={c.status} />
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <span className="text-slate-500 block">Available capacity</span>
                    <strong className="text-base text-[#18263D]">
                      {c.capacity_available} / {c.capacity_total}
                    </strong>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <span className="text-slate-500 block">Accessibility</span>
                    <strong className="text-slate-800">
                      {String(c.accessibility_json?.label || "Check on arrival")}
                    </strong>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                  <span>
                    Supplies:{" "}
                    {c.resources.length > 0
                      ? c.resources.map((r) => `${r.resource_type}: ${r.quantity_available}`).join(", ")
                      : "Not confirmed"}
                  </span>
                  <span>
                    Verified {new Date(c.verified_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
