"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import { Compass, Layers, LocateFixed, RotateCw, Search, X } from "lucide-react";
import { SyntheticMap } from "@/components/SyntheticMap";
import { StatusBadge } from "@/components/StatusBadge";
import { AssistanceRequestSummary, WarmingCentre } from "@/lib/types";

interface Map3DProps {
  incidents: AssistanceRequestSummary[];
  centres: WarmingCentre[];
  onSelectIncident?: (id: string) => void;
  selectedIncidentId?: string;
}

const DEFAULT_STYLE =
  process.env.NEXT_PUBLIC_MAP_STYLE_URL ||
  "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";

export function Map3D({
  incidents,
  centres,
  onSelectIncident,
  selectedIncidentId,
}: Map3DProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);

  const [is3D, setIs3D] = useState(true);
  const [showHouseholds, setShowHouseholds] = useState(true);
  const [showCentres, setShowCentres] = useState(true);
  const [priorityFilter, setPriorityFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | undefined>(selectedIncidentId);
  const [mapFailed, setMapFailed] = useState(false);

  const filteredIncidents = useMemo(() => {
    return incidents.filter((inc) => {
      if (priorityFilter !== "ALL" && inc.priority_tier !== priorityFilter) return false;
      if (
        searchQuery &&
        !inc.reference_code.toLowerCase().includes(searchQuery.toLowerCase()) &&
        !inc.approximate_zone.toLowerCase().includes(searchQuery.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [incidents, priorityFilter, searchQuery]);

  const selectedIncident = useMemo(
    () => incidents.find((i) => i.id === (selectedIncidentId || selectedId)) || null,
    [incidents, selectedIncidentId, selectedId]
  );

  useEffect(() => {
    if (!mapContainerRef.current || mapFailed) return;

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: mapContainerRef.current,
        style: DEFAULT_STYLE,
        center: [-63.576, 44.649],
        zoom: 13.4,
        pitch: 52,
        bearing: -18,
      });
    } catch {
      queueMicrotask(() => setMapFailed(true));
      return;
    }

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");
    map.on("error", () => {
      // If tile style fails to load (e.g. offline), fallback cleanly to SyntheticMap
      setMapFailed(true);
    });

    map.on("load", () => {
      const style = map.getStyle();
      const hasBuildings = style?.layers?.some((l) => l.id.includes("building"));
      if (hasBuildings && !map.getLayer("heatrunway-3d-buildings")) {
        try {
          map.addLayer({
            id: "heatrunway-3d-buildings",
            source: "openmaptiles",
            "source-layer": "building",
            type: "fill-extrusion",
            minzoom: 13,
            paint: {
              "fill-extrusion-color": "#1E3A5F",
              "fill-extrusion-height": ["coalesce", ["get", "render_height"], 12],
              "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
              "fill-extrusion-opacity": 0.72,
            },
          });
        } catch {
          // Style does not expose openmaptiles building layer; ignore gracefully
        }
      }
    });

    mapRef.current = map;
    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, [mapFailed]);

  // Toggle 2D/3D pitch smoothly
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({
      pitch: is3D ? 52 : 0,
      bearing: is3D ? -18 : 0,
      duration: 600,
    });
  }, [is3D]);

  // Render interactive markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    if (showHouseholds) {
      filteredIncidents.forEach((inc) => {
        if (inc.approx_lat == null || inc.approx_lon == null) return;
        const isUrgent =
          inc.priority_tier === "URGENT_REVIEW" || inc.priority_tier === "EMERGENCY_ESCALATION";
        const el = document.createElement("button");
        el.type = "button";
        el.className = `h-7 w-7 rounded-full border-2 border-white text-[10px] font-bold text-white shadow-lg flex items-center justify-center transition-transform hover:scale-110 ${
          isUrgent ? "bg-red-600 animate-pulse" : inc.priority_tier === "SCHEDULED" ? "bg-amber-500" : "bg-teal-500"
        }`;
        el.textContent = inc.reference_code.replace("HR-", "");
        el.title = `${inc.reference_code} · ${inc.priority_tier}`;
        el.onclick = () => {
          setSelectedId(inc.id);
          onSelectIncident?.(inc.id);
          map.flyTo({ center: [inc.approx_lon!, inc.approx_lat!], zoom: 14.5, duration: 700 });
        };

        const marker = new maplibregl.Marker({ element: el })
          .setLngLat([inc.approx_lon, inc.approx_lat])
          .addTo(map);
        markersRef.current.push(marker);
      });
    }

    if (showCentres) {
      centres.forEach((c, idx) => {
        if (c.lat == null || c.lon == null) return;
        const el = document.createElement("div");
        el.className =
          "h-7 px-2 rounded-md border border-cyan-300/60 bg-[#0B1730]/90 text-[10px] font-bold text-cyan-200 shadow-lg flex items-center gap-1";
        el.textContent = `C${idx + 1}`;
        el.title = `${c.name} (${c.capacity_available}/${c.capacity_total})`;
        const marker = new maplibregl.Marker({ element: el }).setLngLat([c.lon, c.lat]).addTo(map);
        markersRef.current.push(marker);
      });
    }
  }, [filteredIncidents, centres, showHouseholds, showCentres, onSelectIncident]);

  const handleRotate = () => {
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({ bearing: map.getBearing() + 45, duration: 500 });
  };

  const handleResetCamera = () => {
    const map = mapRef.current;
    if (!map) return;
    map.flyTo({ center: [-63.576, 44.649], zoom: 13.4, pitch: is3D ? 52 : 0, bearing: is3D ? -18 : 0 });
  };

  if (mapFailed) {
    return (
      <SyntheticMap
        incidents={filteredIncidents}
        centres={showCentres ? centres : []}
        selectedIncidentId={selectedIncidentId || selectedId}
        onSelectIncident={(id) => {
          setSelectedId(id);
          onSelectIncident?.(id);
        }}
      />
    );
  }

  return (
    <div className="space-y-3">
      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search zone or HR-..."
              aria-label="Search map location or reference"
              className="rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 py-1 text-xs w-40"
            />
          </div>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            aria-label="Filter incidents on map"
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs"
          >
            <option value="ALL">All priorities</option>
            <option value="EMERGENCY_ESCALATION">Emergency</option>
            <option value="URGENT_REVIEW">Urgent review</option>
            <option value="SCHEDULED">Scheduled</option>
            <option value="MONITOR">Monitor</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowHouseholds(!showHouseholds)}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold ${
              showHouseholds ? "bg-[#2F6FED] text-white" : "bg-white border border-slate-200 text-slate-600"
            }`}
          >
            <Layers className="h-3 w-3" /> Households
          </button>
          <button
            type="button"
            onClick={() => setShowCentres(!showCentres)}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold ${
              showCentres ? "bg-[#16A6A1] text-white" : "bg-white border border-slate-200 text-slate-600"
            }`}
          >
            Centres
          </button>
          <button
            type="button"
            onClick={() => setIs3D(!is3D)}
            className="rounded-lg bg-[#0B1730] px-2.5 py-1 font-semibold text-cyan-300"
          >
            {is3D ? "3D View" : "2D View"}
          </button>
          <button
            type="button"
            onClick={handleRotate}
            aria-label="Rotate map"
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleResetCamera}
            aria-label="Reset map camera"
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
          >
            <LocateFixed className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* 3D Map Container + Side Detail Panel */}
      <div className="relative rounded-xl border border-slate-200 overflow-hidden bg-[#071124]">
        <div ref={mapContainerRef} className="w-full h-80 sm:h-96" />

        <div className="absolute top-2.5 left-2.5 rounded-lg bg-[#071124]/85 backdrop-blur px-2.5 py-1.5 text-[10px] text-slate-200 border border-white/10 flex items-center gap-2">
          <Compass className="h-3.5 w-3.5 text-cyan-400" />
          <span>SYNTHETIC DEMO ZONES · NO PRIVATE ADDRESSES EXPOSED</span>
        </div>

        {selectedIncident && (
          <div className="absolute top-2.5 right-2.5 w-64 rounded-xl bg-[#0B1730]/95 backdrop-blur border border-white/15 p-3.5 text-white shadow-xl space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <strong className="text-sm">{selectedIncident.reference_code}</strong>
              <button
                type="button"
                onClick={() => setSelectedId(undefined)}
                aria-label="Close incident panel"
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <StatusBadge value={selectedIncident.priority_tier} />
            <p className="text-slate-300">Zone: {selectedIncident.approximate_zone}</p>
            <p className="text-slate-300">
              Runway:{" "}
              {selectedIncident.estimate?.runway_low_min != null
                ? `${Math.round(selectedIncident.estimate.runway_low_min)}–${Math.round(selectedIncident.estimate.runway_high_min ?? 0)} min`
                : "Insufficient data"}
            </p>
            <p className="text-slate-300 capitalize">
              Assistance: {selectedIncident.request_type.replace(/_/g, " ")}
            </p>
            <a
              href={`/coordinator/incidents/${selectedIncident.id}`}
              className="block text-center rounded-lg bg-[#F59E0B] py-1.5 font-semibold text-[#0B1730] hover:bg-amber-400"
            >
              Open case review →
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
