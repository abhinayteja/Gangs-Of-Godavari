"use client";

import React, { useMemo, useState } from "react";
import { STATUS_COLORS } from "@/lib/iccc/constants";
import type { EBus, Ghat, ParkingLot, RoutePoint } from "@/lib/iccc/types";
import { StatusBadge } from "./StatusBadge";

interface RiverStretchMapProps {
  ghats: Ghat[];
  selectedGhatId?: number | null;
  onSelectGhat?: (ghat: Ghat) => void;
  parkingLots?: ParkingLot[];
  ebuses?: EBus[];
  routePolyline?: RoutePoint[];
  compact?: boolean;
}

/**
 * Interactive 9,918m Godavari River Stretch Map (373 live pins)
 * Uses natural Godavari color grading and requires zero third-party API keys.
 */
export function RiverStretchMap({
  ghats,
  selectedGhatId,
  onSelectGhat,
  parkingLots = [],
  ebuses = [],
  routePolyline = [],
  compact = false,
}: RiverStretchMapProps) {
  const [sectorFilter, setSectorFilter] = useState<string>("ALL");

  const sectors = useMemo(() => {
    const s = new Set<string>();
    ghats.forEach((g) => s.add(g.sector));
    return ["ALL", ...Array.from(s)];
  }, [ghats]);

  const visibleGhats = useMemo(() => {
    if (sectorFilter === "ALL") return ghats;
    return ghats.filter((g) => g.sector === sectorFilter);
  }, [ghats, sectorFilter]);

  const selectedGhat = useMemo(
    () => ghats.find((g) => g.id === selectedGhatId) ?? ghats[11] ?? ghats[0],
    [ghats, selectedGhatId]
  );

  // Project lat/lng onto 900x360 SVG canvas along the Rajahmundry-Kovvuru river corridor
  const project = (lat: number, lng: number) => {
    const minLat = 16.960;
    const maxLat = 17.046;
    const minLng = 81.730;
    const maxLng = 81.812;
    const x = ((lat - minLat) / (maxLat - minLat)) * 820 + 40; // South->North left->right
    const y = 320 - ((lng - minLng) / (maxLng - minLng)) * 270; // West->East top->bottom
    return {
      x: Math.max(24, Math.min(876, x)),
      y: Math.max(24, Math.min(336, y)),
    };
  };

  const polylinePoints = useMemo(() => {
    if (routePolyline.length === 0) return "";
    return routePolyline
      .map((pt) => {
        const p = project(pt.lat, pt.lng);
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      })
      .join(" ");
  }, [routePolyline]);

  return (
    <div className="card-stone rounded-lg p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-serif text-lg font-bold text-ink-text">
            9,918m Godavari GIS Map — {visibleGhats.length} Live Ghat Pins
          </h3>
          <p className="text-xs text-ink-muted">
            Click any pin to inspect crowd %, wait time &amp; ICCC load-balance suggestion
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="map-sector-filter" className="visually-hidden">
            Filter map by sector
          </label>
          <select
            id="map-sector-filter"
            value={sectorFilter}
            onChange={(e) => setSectorFilter(e.target.value)}
            className="min-h-[38px] rounded border border-temple-border bg-dawn-mist px-2.5 py-1 text-xs font-semibold text-ink-text"
          >
            {sectors.map((sec) => (
              <option key={sec} value={sec}>
                {sec === "ALL" ? "All Sectors (373 Ghats)" : sec}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* SVG Map Canvas */}
      <div className="overflow-x-auto rounded border border-temple-border bg-dawn-mist">
        <svg
          viewBox="0 0 900 360"
          role="img"
          aria-label="Godavari River 9,918 meter stretch live ghat status map"
          className={`w-full ${compact ? "h-60" : "h-72 sm:h-80"}`}
        >
          {/* Background Land */}
          <rect width="900" height="360" fill="#F5F1E8" />

          {/* Godavari River Channel (Natural River Teal #2F6B6B) */}
          <path
            d="M 0 185 Q 240 155, 450 185 T 900 175 L 900 245 Q 660 255, 450 235 T 0 240 Z"
            fill="#2F6B6B"
            opacity="0.88"
          />
          <text
            x="450"
            y="214"
            textAnchor="middle"
            fill="#F5F1E8"
            fontSize="13"
            fontWeight="600"
            letterSpacing="3"
          >
            GODAVARI RIVER (9,918m PUSHKARA STRETCH)
          </text>

          {/* Bank Labels */}
          <text x="36" y="42" fill="#5A584F" fontSize="11" fontWeight="700">
            WEST BANK (KOVVURU)
          </text>
          <text x="36" y="335" fill="#5A584F" fontSize="11" fontWeight="700">
            EAST BANK (DOWLESWARAM → KOTILINGALA → RAJAHMUNDRY)
          </text>

          {/* Road-cum-Rail Bridge indicator */}
          <line
            x1="410"
            y1="145"
            x2="410"
            y2="270"
            stroke="#8B3A3A"
            strokeWidth="3"
            strokeDasharray="6 4"
          />
          <text x="418" y="160" fill="#8B3A3A" fontSize="10" fontWeight="700">
            Godavari Bridge
          </text>

          {/* Personalized Route Polyline */}
          {polylinePoints && (
            <polyline
              points={polylinePoints}
              fill="none"
              stroke="#2F6B6B"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* 373 Ghat Pins */}
          {visibleGhats.map((g) => {
            const { x, y } = project(g.lat, g.lng);
            const isSelected = selectedGhat?.id === g.id;
            const isFeatured = g.id === 12 || g.id === 13;
            const color = g.is_closed ? "#23241F" : STATUS_COLORS[g.status].hex;
            const radius = isSelected ? 7.5 : isFeatured ? 6 : 3.2;

            return (
              <g
                key={g.id}
                onClick={() => onSelectGhat?.(g)}
                className="cursor-pointer"
              >
                <title>
                  Ghat {g.id}: {g.name} ({g.status} • {g.occupancy_pct}% • Wait{" "}
                  {g.wait_time_min}m)
                </title>
                {isSelected && (
                  <circle
                    cx={x}
                    cy={y}
                    r={12}
                    fill="none"
                    stroke="#23241F"
                    strokeWidth="2"
                  />
                )}
                <circle
                  cx={x}
                  cy={y}
                  r={radius}
                  fill={color}
                  stroke="#F5F1E8"
                  strokeWidth={isSelected || isFeatured ? "1.5" : "0.6"}
                />
                {isFeatured && (
                  <text
                    x={x}
                    y={y - 9}
                    textAnchor="middle"
                    fill="#23241F"
                    fontSize="10"
                    fontWeight="700"
                  >
                    G{g.id}
                  </text>
                )}
              </g>
            );
          })}

          {/* Parking Lot Markers */}
          {parkingLots.map((lot) => {
            const { x, y } = project(lot.lat, lot.lng);
            const color = STATUS_COLORS[lot.status].hex;
            return (
              <g key={`lot-${lot.id}`}>
                <title>
                  {lot.name}: {lot.occupancy_pct}% full (E-Bus {lot.shuttle_eta_min}m)
                </title>
                <rect
                  x={x - 9}
                  y={y - 9}
                  width="18"
                  height="18"
                  rx="3"
                  fill={color}
                  stroke="#23241F"
                  strokeWidth="1.2"
                />
                <text
                  x={x}
                  y={y + 4}
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="10"
                  fontWeight="700"
                >
                  P
                </text>
              </g>
            );
          })}

          {/* Live E-Bus Pins */}
          {ebuses.slice(0, 20).map((bus) => {
            const { x, y } = project(bus.lat, bus.lng);
            return (
              <circle
                key={bus.id}
                cx={x}
                cy={y}
                r={3.5}
                fill="#D4A76A"
                stroke="#23241F"
                strokeWidth="0.9"
              >
                <title>
                  {bus.id} ({bus.route_code}) • ETA {bus.eta_min} min
                </title>
              </circle>
            );
          })}
        </svg>
      </div>

      {/* Natural Legend + Selected Ghat Quick Readout */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          {(["GREEN", "YELLOW", "ORANGE", "RED"] as const).map((st) => (
            <span key={st} className="inline-flex items-center gap-1.5 font-medium">
              <span
                aria-hidden="true"
                className="h-3 w-3 rounded-full border border-ink-text/20"
                style={{ backgroundColor: STATUS_COLORS[st].hex }}
              />
              {st}
            </span>
          ))}
        </div>

        {selectedGhat && (
          <div className="flex flex-wrap items-center gap-2 rounded border border-temple-border bg-dawn-mist px-3 py-1.5">
            <span className="font-bold text-ink-text">
              Ghat {selectedGhat.id}: {selectedGhat.name}
            </span>
            <StatusBadge
              status={selectedGhat.status}
              pct={selectedGhat.occupancy_pct}
              closed={selectedGhat.is_closed}
            />
            <span className="text-ink-muted">
              Wait {selectedGhat.wait_time_min}m • Water {selectedGhat.water_level}m
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
