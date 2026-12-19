"use client";

import React from "react";
import { AssistanceRequestSummary, WarmingCentre } from "@/lib/types";

interface SyntheticMapProps {
  incidents?: AssistanceRequestSummary[];
  centres?: WarmingCentre[];
  onSelectIncident?: (id: string) => void;
  selectedIncidentId?: string;
  compact?: boolean;
}

export function SyntheticMap({
  incidents = [],
  centres = [],
  onSelectIncident,
  selectedIncidentId,
  compact = false,
}: SyntheticMapProps) {
  // Project synthetic Demo Town coordinates (~44.635..44.660, -63.592..-63.558) onto SVG 0..480 x 0..280
  const project = (lat: number | null, lon: number | null, fallbackIdx: number) => {
    if (lat == null || lon == null) {
      return { x: 80 + (fallbackIdx % 5) * 75, y: 70 + Math.floor(fallbackIdx / 5) * 90 };
    }
    const x = ((lon - -63.592) / (-63.558 - -63.592)) * 420 + 30;
    const y = (1 - (lat - 44.635) / (44.66 - 44.635)) * 220 + 30;
    return {
      x: Math.max(24, Math.min(456, x)),
      y: Math.max(24, Math.min(256, y)),
    };
  };

  return (
    <div className="relative rounded-xl border border-slate-200 bg-[#F8FAFC] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-slate-200 bg-white/80 text-[11px]">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center rounded-full bg-red-50 text-red-700 px-2 py-0.5 font-semibold">
            HIGH PRIORITY
          </span>
          <span className="inline-flex items-center rounded-full bg-amber-50 text-amber-800 px-2 py-0.5 font-semibold">
            MONITOR
          </span>
          <span className="inline-flex items-center rounded-full bg-emerald-50 text-emerald-700 px-2 py-0.5 font-semibold">
            CENTRE
          </span>
        </div>
        <span className="text-slate-500 font-medium">SYNTHETIC VECTOR MAP — ILLUSTRATIVE ONLY</span>
      </div>

      <svg
        viewBox="0 0 480 280"
        className={`w-full ${compact ? "h-52" : "h-72"} block select-none`}
        role="img"
        aria-label="Synthetic neighborhood heat-risk map for Demo Town"
      >
        <rect width="480" height="280" fill="#EFF4FA" />
        {/* Subtle grid */}
        <g stroke="#DCE6F2" strokeWidth="1">
          {[60, 120, 180, 240, 300, 360, 420].map((x) => (
            <line key={`vx-${x}`} x1={x} y1="0" x2={x} y2="280" />
          ))}
          {[56, 112, 168, 224].map((y) => (
            <line key={`hy-${y}`} x1="0" y1={y} x2="480" y2={y} />
          ))}
        </g>

        {/* Outage polygons */}
        <polygon
          points="75,65 185,48 215,155 110,205 55,140"
          fill="#F59E0B"
          fillOpacity="0.16"
          stroke="#F59E0B"
          strokeOpacity="0.4"
          strokeWidth="1.5"
        />
        <polygon
          points="240,55 395,85 375,205 265,180 225,115"
          fill="#DC2626"
          fillOpacity="0.14"
          stroke="#DC2626"
          strokeOpacity="0.35"
          strokeWidth="1.5"
        />

        {/* Road corridors */}
        <g stroke="#FFFFFF" strokeWidth="8" strokeLinecap="round">
          <line x1="20" y1="135" x2="460" y2="95" />
          <line x1="120" y1="15" x2="215" y2="265" />
          <line x1="290" y1="20" x2="235" y2="260" />
          <line x1="40" y1="230" x2="430" y2="170" />
        </g>

        {/* Warming Centres */}
        {centres.map((c, idx) => {
          const pt = project(c.lat, c.lon, idx);
          return (
            <g key={c.id} transform={`translate(${pt.x}, ${pt.y})`}>
              <circle r="11" fill="#16A6A1" stroke="#FFFFFF" strokeWidth="2" />
              <text
                textAnchor="middle"
                dy="3.5"
                fill="#FFFFFF"
                fontSize="9"
                fontWeight="700"
              >
                C{idx + 1}
              </text>
              <title>{`${c.name} (${c.capacity_available}/${c.capacity_total} cap)`}</title>
            </g>
          );
        })}

        {/* Household Incidents */}
        {incidents.map((inc, idx) => {
          const pt = project(inc.approx_lat, inc.approx_lon, idx);
          const isUrgent =
            inc.priority_tier === "URGENT_REVIEW" || inc.priority_tier === "EMERGENCY_ESCALATION";
          const fill = isUrgent ? "#DC2626" : inc.priority_tier === "SCHEDULED" ? "#F59E0B" : "#16A6A1";
          const selected = selectedIncidentId === inc.id;
          const shortNum = inc.reference_code.replace("HR-", "");
          return (
            <g
              key={inc.id}
              transform={`translate(${pt.x}, ${pt.y})`}
              onClick={() => onSelectIncident?.(inc.id)}
              className={onSelectIncident ? "cursor-pointer" : ""}
            >
              {selected && <circle r="16" fill="none" stroke="#2F6FED" strokeWidth="2.5" />}
              <circle r="11" fill={fill} stroke="#FFFFFF" strokeWidth="2" />
              <text
                textAnchor="middle"
                dy="3.5"
                fill="#FFFFFF"
                fontSize="8.5"
                fontWeight="700"
              >
                {shortNum}
              </text>
              <title>{`${inc.reference_code} · ${inc.priority_tier} · Slack: ${inc.intervention_slack_min ?? "Unknown"}m`}</title>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
