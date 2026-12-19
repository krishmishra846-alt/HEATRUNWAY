"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { SyntheticMap } from "@/components/SyntheticMap";
import { apiFetch } from "@/lib/api";
import { AssistanceRequestSummary } from "@/lib/types";

export default function CoordinatorHouseholdsPage() {
  const [items, setItems] = useState<AssistanceRequestSummary[]>([]);

  useEffect(() => {
    apiFetch<{ items: AssistanceRequestSummary[] }>("/api/v1/coordinator/incidents", {}, "demo-coordinator")
      .then((res) => setItems(res.items))
      .catch(() => setItems([]));
  }, []);

  return (
    <AppShell role="coordinator">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#18263D]">Synthetic households</h1>
          <p className="text-sm text-slate-500">
            Pseudonymous household references visible only to authorized coordinators.
          </p>
        </div>

        <SyntheticMap incidents={items} />

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((hh) => (
            <Link
              key={hh.id}
              href={`/coordinator/incidents/${hh.id}`}
              className="rounded-2xl border border-slate-200 bg-white p-4 hover:border-[#2F6FED] transition-colors space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#18263D]">{hh.pseudonym_code}</span>
                <StatusBadge value={hh.priority_tier} />
              </div>
              <p className="text-xs text-slate-500">{hh.approximate_zone}</p>
              <p className="text-xs text-slate-600">
                Latest indoor: <strong>{hh.latest_indoor_temp_c?.toFixed(1) ?? "—"} °C</strong>
              </p>
            </Link>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
