"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch } from "@/lib/api";
import { AssistanceRequestSummary } from "@/lib/types";

export default function ResidentRequestsPage() {
  const [items, setItems] = useState<AssistanceRequestSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadRequests = async () => {
    try {
      const res = await apiFetch<{ items: AssistanceRequestSummary[] }>("/api/v1/requests/mine", {}, "demo-resident");
      setItems(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load requests");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    queueMicrotask(() => void loadRequests());
  }, []);

  const handleConfirm = async (id: string) => {
    try {
      await apiFetch(
        `/api/v1/requests/${id}/confirm`,
        {
          method: "POST",
          body: JSON.stringify({ outcome: "confirmed_safe_warm", notes: "Resident confirmed warm & assisted." }),
        },
        "demo-resident"
      );
      loadRequests();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to confirm outcome");
    }
  };

  return (
    <AppShell role="resident">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-[#18263D]">My assistance requests</h1>
            <p className="text-sm text-slate-500">Track status updates and confirm when assistance is complete.</p>
          </div>
          <Link
            href="/resident/report"
            className="rounded-xl bg-[#F59E0B] px-4 py-2 text-sm font-semibold text-[#0B1730] hover:bg-amber-400"
          >
            New report
          </Link>
        </div>

        {error && <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-800">{error}</div>}

        {loading ? (
          <div className="rounded-2xl bg-white p-8 text-sm text-slate-500">Loading requests...</div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl bg-white p-8 text-sm text-slate-500">No requests submitted yet.</div>
        ) : (
          <div className="space-y-4">
            {items.map((req) => (
              <div key={req.id} className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <span className="font-bold text-[#18263D]">{req.reference_code}</span>
                    <StatusBadge value={req.status} />
                    {req.estimate && <StatusBadge value={req.estimate.confidence} />}
                  </div>
                  <p className="text-xs text-slate-500">
                    Type: {req.request_type.replace(/_/g, " ")} · Created{" "}
                    {new Date(req.created_at).toLocaleString()}
                  </p>
                  {req.estimate?.runway_low_min != null && (
                    <p className="text-xs text-slate-600">
                      Runway: {Math.round(req.estimate.runway_low_min)}–{Math.round(req.estimate.runway_high_min ?? 0)} min
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  {req.estimate?.id && (
                    <Link
                      href={`/resident/estimate/${req.estimate.id}`}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#18263D] hover:bg-slate-50"
                    >
                      View estimate
                    </Link>
                  )}
                  {req.status !== "confirmed_closed" && (
                    <button
                      type="button"
                      onClick={() => handleConfirm(req.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A6A1] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Confirm safe & close
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
