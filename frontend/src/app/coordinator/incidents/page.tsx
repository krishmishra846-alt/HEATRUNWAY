"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch } from "@/lib/api";
import { AssistanceRequestSummary } from "@/lib/types";

export default function CoordinatorIncidentsPage() {
  const [items, setItems] = useState<AssistanceRequestSummary[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const params = new URLSearchParams();
    if (statusFilter) params.set("status", statusFilter);
    if (priorityFilter) params.set("priority", priorityFilter);
    apiFetch<{ items: AssistanceRequestSummary[] }>(
      `/api/v1/coordinator/incidents?${params.toString()}`,
      {},
      "demo-coordinator"
    )
      .then((res) => setItems(res.items))
      .finally(() => setLoading(false));
  }, [statusFilter, priorityFilter]);

  return (
    <AppShell role="coordinator">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#18263D]">Incidents queue</h1>
            <p className="text-sm text-slate-500">Filter by lifecycle status or priority tier.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium"
            >
              <option value="">All statuses</option>
              <option value="submitted">Submitted</option>
              <option value="in_review">In review</option>
              <option value="assigned">Assigned</option>
              <option value="en_route">En route</option>
              <option value="delivered">Delivered</option>
              <option value="confirmed_closed">Confirmed closed</option>
            </select>
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              aria-label="Filter by priority"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium"
            >
              <option value="">All priorities</option>
              <option value="EMERGENCY_ESCALATION">Emergency escalation</option>
              <option value="URGENT_REVIEW">Urgent review</option>
              <option value="SCHEDULED">Scheduled</option>
              <option value="MONITOR">Monitor</option>
            </select>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Case</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Runway Range</th>
                <th className="px-4 py-3">Confidence</th>
                <th className="px-4 py-3">Slack</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                    Loading incidents...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                    No matching incidents.
                  </td>
                </tr>
              ) : (
                items.map((inc) => (
                  <tr key={inc.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-bold text-[#18263D]">
                      {inc.reference_code}
                      <div className="text-[11px] font-normal text-slate-500">{inc.approximate_zone}</div>
                    </td>
                    <td className="px-4 py-3 capitalize">{inc.request_type.replace(/_/g, " ")}</td>
                    <td className="px-4 py-3">
                      {inc.estimate?.runway_low_min != null
                        ? `${Math.round(inc.estimate.runway_low_min)}–${Math.round(inc.estimate.runway_high_min ?? 0)} min`
                        : "Insufficient"}
                    </td>
                    <td className="px-4 py-3">
                      {inc.estimate && <StatusBadge value={inc.estimate.confidence} />}
                    </td>
                    <td className="px-4 py-3 font-semibold">
                      {inc.intervention_slack_min != null ? `${Math.round(inc.intervention_slack_min)} min` : "UNKNOWN"}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={inc.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/coordinator/incidents/${inc.id}`}
                        className="font-semibold text-[#2F6FED] hover:underline"
                      >
                        Review →
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
