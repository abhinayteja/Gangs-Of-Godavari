"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Compass, Layers, MapPin, ShieldAlert } from "lucide-react";
import { useDrishti } from "./AppContext";
import { API_BASE } from "@/lib/api";
import type { Ghat } from "@/lib/types";

const STATUS_BADGE_HEX: Record<string, string> = {
  GREEN: "#2D6A4F",
  WATCH: "#FFB703",
  ORANGE: "#E85D3F",
  RED: "#D90429",
};

interface SchematicNode {
  ghat_id: string;
  x: number;
  y: number;
  label: string;
}

const SCHEMATIC_GHATS: SchematicNode[] = [
  { ghat_id: "ghat1", x: 560, y: 112, label: "Kotilingala (Ghat 1)" },
  { ghat_id: "ghat2", x: 515, y: 184, label: "Saraswati (Ghat 2)" },
  { ghat_id: "ghat3", x: 472, y: 262, label: "Pushkar Ghat (Ghat 3)" },
  { ghat_id: "ghat4", x: 432, y: 344, label: "Gouthami Ghat (Ghat 4)" },
  { ghat_id: "ghat5", x: 392, y: 425, label: "Markandeya (Ghat 5)" },
];

const CITY_PARCELS = [
  { x: 590, y: 110, w: 68, h: 42 },
  { x: 675, y: 145, w: 82, h: 48 },
  { x: 550, y: 195, w: 74, h: 44 },
  { x: 642, y: 215, w: 94, h: 52 },
  { x: 510, y: 278, w: 86, h: 46 },
  { x: 615, y: 298, w: 78, h: 50 },
  { x: 475, y: 360, w: 84, h: 44 },
  { x: 578, y: 382, w: 92, h: 48 },
  { x: 715, y: 255, w: 70, h: 58 },
  { x: 165, y: 80, w: 64, h: 36 },
  { x: 120, y: 235, w: 72, h: 40 },
];

export default function MapView() {
  const { state, lang } = useDrishti();
  const [mode, setMode] = useState<"leaflet" | "schematic">("leaflet");
  const [selectedGhatId, setSelectedGhatId] = useState<string>("ghat3");
  const [geoData, setGeoData] = useState<{ roads?: { features?: Array<{ properties: { road_id: string; name: string; kind?: string; verified?: boolean }; geometry: { coordinates: [number, number][] } }> }; facilities?: { features?: Array<{ properties: { name: string; kind: string }; geometry: { coordinates: [number, number] } }> } } | null>(null);
  const leafletContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletLibRef = useRef<typeof import("leaflet") | null>(null);
  const mapObjRef = useRef<import("leaflet").Map | null>(null);
  const overlayGroupRef = useRef<import("leaflet").LayerGroup | null>(null);

  const ghats = state?.ghats || {};
  const roads = state?.roads || {};
  const engine = state?.engine;
  const selectedGhat: Ghat | undefined = ghats[selectedGhatId] || ghats["ghat3"];

  const ghatName = (g: Ghat) =>
    lang === "te" ? g.name_te : lang === "hi" ? g.name_hi : g.name_en;

  const diversionTarget = useMemo(() => {
    if (!engine) return null;
    if (engine.chosen_option === "DIVERT_GHAT5") return "ghat5";
    if (engine.chosen_option === "DIVERT_GHAT4") return "ghat4";
    return null;
  }, [engine]);

  // Initialize Leaflet map once per mode switch (no API key required; Esri World Street Map warm light tiles)
  useEffect(() => {
    if (mode !== "leaflet" || !leafletContainerRef.current) return;
    let cancelled = false;

    (async () => {
      const L = await import("leaflet");
      if (cancelled || !leafletContainerRef.current) return;
      leafletLibRef.current = L;

      const el = leafletContainerRef.current;
      el.innerHTML = "";

      const map = L.map(el, {
        center: [17.0028, 81.7745],
        zoom: 14,
        zoomControl: true,
      });
      mapObjRef.current = map;

      const esriStreet = L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
        {
          attribution: "Tiles &copy; Esri &mdash; Rajahmundry | DRISHTI DEMO",
          maxZoom: 19,
        }
      ).addTo(map);

      const osmStandard = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors | DRISHTI DEMO",
        maxZoom: 19,
      });

      L.control.layers({ "Warm Street Map": esriStreet, OpenStreetMap: osmStandard }).addTo(map);

      // Godavari River in soft teal #2D6A4F, 3px solid (not glowing)
      L.polyline(
        [
          [17.018, 81.762],
          [17.011, 81.766],
          [17.003, 81.769],
          [16.995, 81.771],
          [16.986, 81.774],
        ],
        {
          color: "#2D6A4F",
          weight: 3,
          opacity: 0.95,
        }
      )
        .bindPopup("<b>Godavari River</b><br/>Soft Teal Corridor")
        .addTo(map);

      overlayGroupRef.current = L.layerGroup().addTo(map);

      try {
        const geo = await fetch(`${API_BASE}/api/geo`).then((r) => r.json());
        if (!cancelled) setGeoData(geo);
      } catch {
        // offline fallback still renders state ghats
      }
    })();

    return () => {
      cancelled = true;
      overlayGroupRef.current = null;
      if (mapObjRef.current) {
        mapObjRef.current.remove();
        mapObjRef.current = null;
      }
    };
  }, [mode]);

  // Refresh dynamic markers & road statuses without tearing down the base map
  useEffect(() => {
    const L = leafletLibRef.current;
    const group = overlayGroupRef.current;
    if (mode !== "leaflet" || !L || !group) return;

    group.clearLayers();

    if (geoData?.roads?.features) {
      for (const feat of geoData.roads.features) {
        const coords = feat.geometry.coordinates.map(([lng, lat]) => [lat, lng] as [number, number]);
        const roadState = roads[feat.properties.road_id];
        const color =
          roadState?.status === "RED"
            ? "#D90429"
            : roadState?.status === "ORANGE"
            ? "#FFB703"
            : "#9B8E83";
        L.polyline(coords, {
          color,
          weight: feat.properties.kind === "bridge" ? 4 : 2.5,
          dashArray: feat.properties.verified === false ? "6 6" : undefined,
        })
          .bindPopup(`<b>${feat.properties.name}</b><br/>Status: ${roadState?.status || "GREEN"}<br/><i>Provisional (verified:false)</i>`)
          .addTo(group);
      }
    }

    if (geoData?.facilities?.features) {
      for (const feat of geoData.facilities.features) {
        const [lng, lat] = feat.geometry.coordinates;
        L.circleMarker([lat, lng], {
          radius: 6,
          color: "#9B8E83",
          weight: 1.5,
          dashArray: "4 4",
          fillColor: "#F2E8CF",
          fillOpacity: 1,
        })
          .bindPopup(`<b>${feat.properties.name}</b><br/>${feat.properties.kind} (provisional)`)
          .addTo(group);
      }
    }

    Object.values(ghats).forEach((g) => {
      const ringColor = STATUS_BADGE_HEX[g.status] || "#2D6A4F";
      const marker = L.circleMarker([g.lat, g.lng], {
        radius: g.load_pct > 80 ? 12 : 9,
        color: g.verified ? ringColor : "#9B8E83",
        weight: 2,
        dashArray: g.verified ? undefined : "4 3",
        fillColor: "#E85D3F",
        fillOpacity: 0.9,
      })
        .bindPopup(
          `<b>${g.name_en}</b><br/>Load: ${g.load_pct}% (${g.current_count}/${g.capacity})<br/>Flow: ${g.flow_speed} m/s<br/>Status: <b>${g.status}</b> | <i>provisional</i>`
        )
        .addTo(group);
      marker.on("click", () => setSelectedGhatId(g.ghat_id));
    });
  }, [mode, ghats, roads, geoData]);

  const approachRoadRed = roads["road_pushkar_approach"]?.status === "RED";

  return (
    <div className="ops-card overflow-hidden flex flex-col">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-sand bg-white">
        <div className="flex items-center gap-2">
          <Compass className="w-4 h-4 text-terracotta" />
          <h2 className="font-serif text-xl text-ink">
            Rajahmundry Godavari Ghat Map
          </h2>
          <span className="text-[11px] px-2.5 py-0.5 rounded-full border border-dashed border-stone text-stone font-medium">
            Provisional (verified: false)
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMode("leaflet")}
            className={`px-3 py-1.5 rounded-[10px] text-xs font-semibold flex items-center gap-1 border transition-colors ${
              mode === "leaflet"
                ? "bg-terracotta text-white border-terracotta"
                : "bg-paper border-sand text-ink hover:bg-sand/60"
            }`}
          >
            <MapPin className="w-3.5 h-3.5" /> Street Geo Map
          </button>
          <button
            type="button"
            onClick={() => setMode("schematic")}
            className={`px-3 py-1.5 rounded-[10px] text-xs font-semibold flex items-center gap-1 border transition-colors ${
              mode === "schematic"
                ? "bg-terracotta text-white border-terracotta"
                : "bg-paper border-sand text-ink hover:bg-sand/60"
            }`}
          >
            <Layers className="w-3.5 h-3.5" /> City Schematic
          </button>
        </div>
      </div>

      {/* Main Map Viewport */}
      {mode === "leaflet" ? (
        <div className="relative">
          <div ref={leafletContainerRef} className="w-full h-[430px] bg-[#F6F1E2]" />
          {/* Selected Ghat Inspection Card */}
          {selectedGhat && (
            <div className="absolute top-3 right-3 z-[400] w-64 bg-white border border-sand rounded-[12px] p-3 shadow-card text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-ink truncate">{ghatName(selectedGhat)}</span>
                <span
                  className="px-2 py-0.5 rounded-full text-[10px] font-semibold text-white"
                  style={{ backgroundColor: STATUS_BADGE_HEX[selectedGhat.status] }}
                >
                  {selectedGhat.status}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 mt-2 tabular-nums text-[11px]">
                <div className="bg-paper border border-sand rounded-[8px] px-2 py-1">
                  <div className="text-stone text-[10px]">Load</div>
                  <div className="font-semibold text-ink">{selectedGhat.load_pct.toFixed(1)}%</div>
                </div>
                <div className="bg-paper border border-sand rounded-[8px] px-2 py-1">
                  <div className="text-stone text-[10px]">Flow Speed</div>
                  <div className="font-semibold text-ink">{selectedGhat.flow_speed.toFixed(2)} m/s</div>
                </div>
                <div className="bg-paper border border-sand rounded-[8px] px-2 py-1">
                  <div className="text-stone text-[10px]">Count / Cap</div>
                  <div className="font-semibold text-ink">{selectedGhat.current_count}/{selectedGhat.capacity}</div>
                </div>
                <div className="bg-paper border border-sand rounded-[8px] px-2 py-1">
                  <div className="text-stone text-[10px]">Exits</div>
                  <div className="font-semibold text-sage flex items-center gap-1">
                    <ShieldAlert className="w-3 h-3" /> ALL OPEN
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="relative w-full h-[430px] bg-paper overflow-hidden select-none">
          <svg viewBox="0 0 840 480" className="w-full h-full block" role="img" aria-label="Schematic Map of Godavari River and Ghats">
            <defs>
              <marker id="divertArrowWarm" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
                <path d="M0,0 L8,4 L0,8 Z" fill="#2D6A4F" />
              </marker>
            </defs>

            {/* Clean warm paper background + soft grid */}
            <rect width="840" height="480" fill="#FFFBF0" />
            <g stroke="#F2E8CF" strokeWidth="1">
              {Array.from({ length: 16 }).map((_, i) => (
                <line key={`v${i}`} x1={i * 56} y1="0" x2={i * 56} y2="480" />
              ))}
              {Array.from({ length: 10 }).map((_, i) => (
                <line key={`h${i}`} x1="0" y1={i * 52} x2="840" y2={i * 52} />
              ))}
            </g>

            {/* Riverbed tint (flat soft tint) */}
            <path
              d="M 465,-20 C 425,110 385,220 340,335 C 305,420 275,465 250,500 L 145,500 C 175,455 215,395 255,305 C 305,195 345,95 375,-20 Z"
              fill="#E6EFEA"
              stroke="#C9DDD3"
              strokeWidth="1"
            />

            {/* Godavari River in soft teal #2D6A4F, 3px solid, no glow */}
            <path
              d="M 420,-20 C 380,110 340,220 295,335 C 260,420 230,465 205,500"
              className="godavari-river"
            />
            <text
              x="252"
              y="245"
              transform="rotate(-66 252 245)"
              fill="#2D6A4F"
              fontSize="12"
              fontWeight="700"
              letterSpacing="4"
            >
              GODAVARI RIVER
            </text>

            {/* Flat sand-toned city parcels */}
            {CITY_PARCELS.map((b, idx) => (
              <rect
                key={idx}
                x={b.x}
                y={b.y}
                width={b.w}
                height={b.h}
                rx="6"
                fill="#F2E8CF"
                stroke="#DFD2B2"
                strokeWidth="1"
              />
            ))}

            {/* Bridges */}
            <g>
              <line x1="150" y1="215" x2="462" y2="255" stroke="#1A1A1E" strokeWidth="3" strokeDasharray="6 3" />
              <rect x="165" y="186" width="142" height="20" rx="6" fill="#FFFFFF" stroke="#F2E8CF" />
              <text x="174" y="199" fill="#1A1A1E" fontSize="10" fontWeight="600">
                Havelock Bridge (1897)
              </text>

              <line x1="125" y1="335" x2="432" y2="352" stroke="#2D6A4F" strokeWidth="3" />
              <rect x="145" y="346" width="122" height="20" rx="6" fill="#FFFFFF" stroke="#F2E8CF" />
              <text x="154" y="359" fill="#1A1A1E" fontSize="10" fontWeight="600">
                New Arch Bridge
              </text>
            </g>

            {/* Approach road */}
            <line
              x1="472"
              y1="262"
              x2="755"
              y2="258"
              stroke={approachRoadRed ? "#D90429" : "#2D6A4F"}
              strokeWidth="3"
              strokeDasharray="6 4"
            />
            <text x="605" y="249" fill={approachRoadRed ? "#D90429" : "#2D6A4F"} fontSize="10" fontWeight="600">
              Pushkar Approach ({roads["road_pushkar_approach"]?.status || "GREEN"})
            </text>

            {/* Diversion arrow */}
            {diversionTarget && (
              <path
                d={
                  diversionTarget === "ghat5"
                    ? "M 488,262 Q 550,340 412,425"
                    : "M 488,262 Q 525,305 450,344"
                }
                fill="none"
                stroke="#2D6A4F"
                strokeWidth="3"
                strokeDasharray="6 4"
                markerEnd="url(#divertArrowWarm)"
              />
            )}

            {/* Facilities */}
            <g transform="translate(730, 145)">
              <rect x="-12" y="-12" width="24" height="24" rx="6" fill="#FFFFFF" stroke="#9B8E83" strokeDasharray="3 2" />
              <text x="0" y="4" textAnchor="middle" fill="#2D6A4F" fontSize="13" fontWeight="700">+</text>
              <text x="18" y="4" fill="#1A1A1E" fontSize="10" fontWeight="600">GGH Hospital</text>
            </g>
            <g transform="translate(340, 388)">
              <polygon points="0,-10 10,8 -10,8" fill="#FFFFFF" stroke="#9B8E83" strokeDasharray="3 2" />
              <text x="16" y="4" fill="#1A1A1E" fontSize="10" fontWeight="600">River Rescue</text>
            </g>
            <g transform="translate(705, 345)">
              <rect x="-15" y="-10" width="30" height="20" rx="5" fill="#FFFFFF" stroke="#9B8E83" strokeDasharray="3 2" />
              <text x="0" y="3" textAnchor="middle" fill="#E85D3F" fontSize="9" fontWeight="700">BUS</text>
              <text x="20" y="4" fill="#1A1A1E" fontSize="10" fontWeight="600">
                Holding ({state?.shuttles?.ghat3?.held ? "HELD" : "OPEN"})
              </text>
            </g>

            {/* Ghat Nodes in Terracotta #E85D3F */}
            {SCHEMATIC_GHATS.map((node) => {
              const g = ghats[node.ghat_id];
              const status = g?.status || "GREEN";
              const statusColor = STATUS_BADGE_HEX[status];
              const load = g?.load_pct ?? 0;
              const isSelected = selectedGhatId === node.ghat_id;

              return (
                <g
                  key={node.ghat_id}
                  transform={`translate(${node.x}, ${node.y})`}
                  onClick={() => setSelectedGhatId(node.ghat_id)}
                  className="cursor-pointer"
                >
                  <circle
                    r={isSelected ? "18" : "15"}
                    fill="#FFFFFF"
                    stroke={g?.verified ? statusColor : "#9B8E83"}
                    strokeWidth="1.5"
                    strokeDasharray={g?.verified ? undefined : "4 3"}
                  />
                  <circle r="9" fill="#E85D3F" />
                  <g transform="translate(-150, -14)">
                    <rect
                      x="0"
                      y="0"
                      width="128"
                      height="28"
                      rx="8"
                      fill="#FFFFFF"
                      stroke={isSelected ? "#E85D3F" : "#F2E8CF"}
                      strokeWidth={isSelected ? "1.5" : "1"}
                    />
                    <text x="8" y="12" fill="#1A1A1E" fontSize="9.5" fontWeight="600">
                      {node.label}
                    </text>
                    <text x="8" y="23" fill={statusColor} fontSize="8.5" fontWeight="700">
                      {load.toFixed(0)}% · {status} {!g?.verified ? "· prov." : ""}
                    </text>
                  </g>
                </g>
              );
            })}
          </svg>
        </div>
      )}

      {/* Clean Legend Footer */}
      <div className="px-4 py-2.5 border-t border-sand bg-paper text-[11px] flex flex-wrap items-center gap-4 text-ink">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-4 h-[3px] bg-sage inline-block rounded" /> Godavari River (#2D6A4F)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-terracotta inline-block" /> Ghats (#E85D3F)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-marigold inline-block" /> Watch (#FFB703)
        </span>
        <span className="inline-flex items-center gap-1.5 text-stone">
          <span className="w-3.5 h-2.5 border border-dashed border-stone inline-block rounded-sm" /> Provisional (verified: false)
        </span>
      </div>
    </div>
  );
}
