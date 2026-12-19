"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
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
  const [error, setError] = useState<string | null>(null);

  const loadVols = async () => {
    try {
      const res = await apiFetch<{ items: VolunteerRow[] }>("/api/v1/coordinator/volunteers");
      setVols(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load volunteers");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    queueMicrotask(() => void loadVols());
  }, []);

  const handleApproval = async (id: string, approval_status: "approved" | "rejected") => {
    try {
      await apiFetch(`/api/v1/coordinator/volunteers/${id}/approve`, {
        method: "POST",
        body: JSON.stringify({ approval_status }),
      });
      await loadVols();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update volunteer approval");
    }
  };

  return (
    <AppShell role="coordinator">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#18263D]">Volunteers</h1>
          <p className="text-sm text-slate-500">
            Availability, verified capabilities, approval status, and active workload.
          </p>
        </div>

        {error && <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-800">{error}</div>}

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
                    <span
                      key={s}
                      className="rounded-full bg-[#EAF2FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#2F6FED]"
                    >
                      {s.replace(/_/g, " ")}
                    </span>
                  ))}
                </div>
                <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
                  <span>
                    Availability: <strong className="capitalize">{v.availability}</strong>
                  </span>
                  <span>
                    Active tasks: <strong>{v.active_tasks}</strong>
                  </span>
                </div>

                {v.verification_state === "pending" && (
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => handleApproval(v.id, "approved")}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#16A6A1] px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve volunteer
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApproval(v.id, "rejected")}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </AppShell>
  );
}
