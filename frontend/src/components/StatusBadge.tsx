import React from "react";

const STYLES: Record<string, string> = {
  HIGH: "bg-emerald-50 text-emerald-700 border-emerald-200",
  MEDIUM: "bg-blue-50 text-blue-700 border-blue-200",
  LOW: "bg-amber-50 text-amber-800 border-amber-200",
  INSUFFICIENT: "bg-slate-100 text-slate-700 border-slate-300",
  EMERGENCY_ESCALATION: "bg-red-50 text-red-700 border-red-200",
  URGENT_REVIEW: "bg-red-50 text-red-700 border-red-200",
  SCHEDULED: "bg-amber-50 text-amber-800 border-amber-200",
  MONITOR: "bg-emerald-50 text-emerald-700 border-emerald-200",
  verified: "bg-emerald-50 text-emerald-700 border-emerald-200",
  check_needed: "bg-amber-50 text-amber-800 border-amber-200",
  stale: "bg-red-50 text-red-700 border-red-200",
  closed: "bg-slate-100 text-slate-600 border-slate-200",
  submitted: "bg-blue-50 text-blue-700 border-blue-200",
  in_review: "bg-amber-50 text-amber-800 border-amber-200",
  assigned: "bg-indigo-50 text-indigo-700 border-indigo-200",
  en_route: "bg-blue-50 text-blue-700 border-blue-200",
  arrived: "bg-teal-50 text-teal-700 border-teal-200",
  delivered: "bg-emerald-50 text-emerald-700 border-emerald-200",
  confirmed_closed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  escalated_emergency: "bg-red-50 text-red-700 border-red-200",
};

export function StatusBadge({ value, label }: { value: string; label?: string }) {
  const cls = STYLES[value] || "bg-slate-100 text-slate-700 border-slate-200";
  const text = label || value.replace(/_/g, " ").toUpperCase();
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${cls}`}>
      {text}
    </span>
  );
}
