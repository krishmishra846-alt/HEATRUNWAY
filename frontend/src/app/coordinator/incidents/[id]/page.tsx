"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch } from "@/lib/api";
import { AssistanceRequestSummary, CandidateOption } from "@/lib/types";

interface IncidentDetailResponse {
  incident: AssistanceRequestSummary;
  home_context: Record<string, unknown>;
  notes_minimized: string;
  candidates: CandidateOption[];
  audit_trail: Array<{
    id: string;
    action: string;
    created_at: string;
    metadata: Record<string, unknown>;
  }>;
}

function CoordinatorIncidentDetailInner() {
  const params = useParams<{ id: string }>();
  const [data, setData] = useState<IncidentDetailResponse | null>(null);
  const [selectedCandidate, setSelectedCandidate] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadDetail = React.useCallback(async () => {
    try {
      const res = await apiFetch<IncidentDetailResponse>(
        `/api/v1/coordinator/incidents/${params.id}`,
        {},
        "demo-coordinator"
      );
      setData(res);
      const firstSuitable = res.candidates.find((c) => c.suitable);
      if (firstSuitable) {
        setSelectedCandidate(`${firstSuitable.candidate_type}:${firstSuitable.candidate_id}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load incident");
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    queueMicrotask(() => void loadDetail());
  }, [loadDetail]);

  const handleAssign = async () => {
    if (!selectedCandidate) return;
    const [ctype, cid] = selectedCandidate.split(":");
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      await apiFetch(
        `/api/v1/coordinator/incidents/${params.id}/assign`,
        {
          method: "POST",
          body: JSON.stringify({
            volunteer_id: ctype === "volunteer" ? cid : null,
            centre_id: ctype === "warming_centre" ? cid : null,
          }),
        },
        "demo-coordinator"
      );
      setSuccess("Human assignment recorded. Notification queued for responder.");
      loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Assignment failed");
    } finally {
      setSubmitting(false);
    }
  };

  const inc = data?.incident;
  const est = inc?.estimate;

  return (
    <AppShell role="coordinator">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <Link
              href="/coordinator"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2F6FED] hover:underline mb-1"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to operations centre
            </Link>
            <h1 className="text-2xl font-bold text-[#18263D]">Incident review</h1>
            {inc && (
              <p className="text-sm text-slate-500">
                {inc.reference_code} · {inc.approximate_zone} · Human review required
              </p>
            )}
          </div>
          {inc && <StatusBadge value={inc.priority_tier} />}
        </div>

        {error && <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-800">{error}</div>}
        {success && <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-800">{success}</div>}

        {loading || !inc ? (
          <div className="rounded-2xl bg-white p-8 text-sm text-slate-500">Loading case details...</div>
        ) : (
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            {/* Left: Case Summary */}
            <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 space-y-6">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-base font-bold text-[#18263D]">Case summary</h2>
                  <p className="text-xs text-slate-500 mt-1">Estimated warmth runway</p>
                  <p className="text-3xl font-bold text-[#18263D] mt-0.5">
                    {est?.runway_low_min != null
                      ? `${Math.round(est.runway_low_min)}–${Math.round(est.runway_high_min ?? 0)} min`
                      : "Insufficient data"}
                  </p>
                </div>
                {est && <StatusBadge value={est.confidence} label={`${est.confidence} CONFIDENCE`} />}
              </div>

              <div>
                <p className="text-xs text-slate-500">Intervention Slack</p>
                <p className="text-2xl font-bold text-red-600">
                  {inc.intervention_slack_min != null
                    ? `${inc.intervention_slack_min > 0 ? "+" : ""}${Math.round(inc.intervention_slack_min)} min`
                    : "UNKNOWN"}
                </p>
                <p className="text-xs text-slate-500">
                  Runway lower bound minus estimated response time
                </p>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-1">
                <p className="text-xs font-bold text-amber-900">Why this case is prioritized</p>
                <p className="text-xs text-amber-800">
                  {inc.reason_codes.map((r) => r.replace(/_/g, " ").toLowerCase()).join(" · ")}
                </p>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-sm font-bold text-[#18263D]">Decision checklist</h3>
                {[
                  "Confirm the resident's current situation",
                  "Verify the latest temperature reading",
                  "Check that support capability is appropriate and available",
                  "Escalate immediately if the resident reports imminent danger",
                ].map((item) => (
                  <div key={item} className="flex items-center gap-2.5 text-xs text-slate-700">
                    <CheckCircle2 className="h-4 w-4 text-[#16A6A1] shrink-0" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>

              <div className="border-t border-slate-100 pt-4 space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Audit trail</h3>
                <ul className="space-y-1.5 text-xs text-slate-600">
                  {data.audit_trail.map((a) => (
                    <li key={a.id} className="flex items-center justify-between">
                      <span>{a.action.replace(/_/g, " ")}</span>
                      <span className="text-slate-400">
                        {new Date(a.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            {/* Right: Available response options */}
            <aside className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
              <div>
                <h2 className="text-base font-bold text-[#18263D]">Available response options</h2>
                <p className="text-xs text-slate-500">Resource and volunteer matching</p>
              </div>

              <div className="space-y-3">
                {data.candidates.map((cand) => {
                  const val = `${cand.candidate_type}:${cand.candidate_id}`;
                  return (
                    <div
                      key={val}
                      onClick={() => cand.suitable && setSelectedCandidate(val)}
                      className={`rounded-xl border p-3.5 transition-colors ${
                        selectedCandidate === val
                          ? "border-[#2F6FED] bg-[#EAF2FF]/40"
                          : "border-slate-200 bg-[#F8FAFC]"
                      } ${cand.suitable ? "cursor-pointer" : "opacity-70"}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold text-[#18263D]">{cand.label}</p>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            cand.suitable
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-red-50 text-red-700"
                          }`}
                        >
                          {cand.status_badge}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Approx. {Math.round(cand.estimated_response_min)} min · {cand.distance_km.toFixed(1)} km
                      </p>
                      <p className="text-[11px] text-slate-500 mt-1">{cand.reasons.slice(0, 2).join(" · ")}</p>
                    </div>
                  );
                })}
              </div>

              <div className="border-t border-slate-100 pt-4 space-y-3">
                <label htmlFor="assignSelect" className="block text-xs font-bold text-[#18263D]">
                  Human assignment action
                </label>
                <select
                  id="assignSelect"
                  value={selectedCandidate}
                  onChange={(e) => setSelectedCandidate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                >
                  <option value="">Select suitable resource...</option>
                  {data.candidates
                    .filter((c) => c.suitable)
                    .map((c) => (
                      <option key={`${c.candidate_type}:${c.candidate_id}`} value={`${c.candidate_type}:${c.candidate_id}`}>
                        {c.label} (~{Math.round(c.estimated_response_min)} min)
                      </option>
                    ))}
                </select>

                <button
                  type="button"
                  disabled={!selectedCandidate || submitting || Boolean(inc.active_assignment_id)}
                  onClick={handleAssign}
                  className="w-full rounded-xl bg-[#F59E0B] px-4 py-2.5 text-sm font-semibold text-[#0B1730] hover:bg-amber-400 disabled:opacity-50"
                >
                  {inc.active_assignment_id
                    ? `Already assigned (${inc.active_assignment_status?.replace(/_/g, " ")})`
                    : submitting
                    ? "Assigning..."
                    : "Assign and notify"}
                </button>
                <p className="text-[11px] text-slate-500 text-center">
                  Assignment is not confirmed until accepted by the responder.
                </p>
              </div>
            </aside>
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function CoordinatorIncidentDetailPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading case...</div>}>
      <CoordinatorIncidentDetailInner />
    </Suspense>
  );
}
