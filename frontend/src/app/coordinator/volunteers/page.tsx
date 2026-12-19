"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch } from "@/lib/api";

interface VolunteerRow {
  id: string;
  code_name: string;
  skills: string[];
  availability: string;
  verification_state: string;
  zone_name: string;
  active_tasks: number;
}

export default function CoordinatorVolunteersPage() {
  const [vols, setVols] = useState<VolunteerRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ items: VolunteerRow[] }>("/api/v1/coordinator/volunteers", {}, "demo-coordinator")
      .then((res) => setVols(res.items))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell role="coordinator">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#18263D]">Volunteers</h1>
          <p className="text-sm text-slate-500">Availability, verified capabilities, and active workload.</p>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          {loading ? (
            <div className="rounded-2xl bg-white p-6 text-sm text-slate-500">Loading volunteers...</div>
          ) : (
            vols.map((v) => (
              <div key={v.id} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-bold text-[#18263D]">{v.code_name}</h2>
                    <p className="text-xs text-slate-500">{v.zone_name}</p>
                  </div>
                  <StatusBadge value={v.verification_state} />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {v.skills.map((s) => (
                    <span key={s} className="rounded-full bg-[#EAF2FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#2F6FED]">
                      {s.replace(/_/g, " ")}
                    </span>
                  ))}
                </div>
                <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
                  <span>
                    Availability: <strong className="capitalize">{v.availability}</strong>
                  </span>
                  <span>Active tasks: <strong>{v.active_tasks}</strong></span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </AppShell>
  );
}
