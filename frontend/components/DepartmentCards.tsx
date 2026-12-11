"use client";

import React from "react";
import { Ambulance, Bus, LifeBuoy, Users } from "lucide-react";
import { useDrishti } from "./AppContext";
import { apiFetch } from "@/lib/api";

export default function DepartmentCards() {
  const { state, session, refreshState, notify } = useDrishti();
  if (!state) return null;

  const ghats = Object.values(state.ghats);
  const roads = Object.values(state.roads);

  const toggleRoad = async (roadId: string, cur: string) => {
    try {
      const next = cur === "RED" ? "GREEN" : "RED";
      await apiFetch("/api/traffic", {
        method: "POST",
        body: { road_id: roadId, status: next, one_way_clear: next === "GREEN" },
      });
      await refreshState();
      notify(`Road ${roadId} set to ${next}`, "info");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Road update denied", "error");
    }
  };

  const setHospitalStatus = async (hospital_id: string, receiving_status: string) => {
    try {
      await apiFetch("/api/hospitals/status", {
        method: "POST",
        body: { hospital_id, receiving_status },
      });
      await refreshState();
      notify(`Hospital ${hospital_id} -> ${receiving_status}`, "success");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Only medical_controller can set hospital status", "error");
    }
  };

  const advanceIncident = async (incidentId: string) => {
    try {
      await apiFetch(`/api/incidents/${incidentId}/advance`, { method: "POST" });
      await refreshState();
      notify(`Incident ${incidentId} advanced`, "success");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Advance failed", "error");
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* 1. Ghat Capacity & Stewards */}
      <div className="ops-card p-4">
        <div className="flex items-center gap-2 mb-3">
          <Users className="w-4 h-4 text-terracotta" />
          <h3 className="font-serif text-xl text-ink">Ghat Command & Stewards</h3>
        </div>
        <div className="space-y-2.5">
          {ghats.map((g) => (
            <div key={g.ghat_id} className="ops-subcard px-3 py-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-ink">{g.name_en}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold tabular-nums ${
                    g.status === "RED"
                      ? "bg-alert text-white"
                      : g.status === "ORANGE"
                      ? "bg-terracotta text-white"
                      : "bg-sage text-white"
                  }`}
                >
                  {g.load_pct.toFixed(0)}% · {g.status}
                </span>
              </div>
              <div className="w-full h-2 bg-sand rounded-full mt-2 overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    g.status === "RED" ? "bg-alert" : g.status === "ORANGE" ? "bg-terracotta" : "bg-sage"
                  }`}
                  style={{ width: `${Math.min(100, g.load_pct)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 2. Traffic & Shuttles */}
      <div className="ops-card p-4">
        <div className="flex items-center gap-2 mb-3">
          <Bus className="w-4 h-4 text-terracotta" />
          <h3 className="font-serif text-xl text-ink">Traffic, Bridges & Shuttles</h3>
        </div>
        <div className="space-y-2">
          {roads.map((r) => (
            <div key={r.road_id} className="ops-subcard px-3 py-2 flex items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-semibold text-ink">{r.name}</div>
                <div className="text-[11px] text-stone">{r.one_way_clear ? "One-way clear" : "Congested"}</div>
              </div>
              <button
                type="button"
                onClick={() => toggleRoad(r.road_id, r.status)}
                className={`px-2.5 py-1 rounded-full font-semibold text-[10px] ${
                  r.status === "RED" ? "bg-alert text-white" : "bg-sage text-white"
                }`}
              >
                {r.status}
              </button>
            </div>
          ))}
          <div className="ops-subcard px-3 py-2.5 text-xs flex items-center justify-between">
            <span className="text-ink font-medium">Ghat 3 Shuttle Feed</span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                state.shuttles?.ghat3?.held ? "bg-marigold text-ink" : "bg-sage text-white"
              }`}
            >
              {state.shuttles?.ghat3?.held ? `HELD (${state.shuttles.ghat3.hold_minutes}m)` : "RUNNING"}
            </span>
          </div>
        </div>
      </div>

      {/* 3. River Rescue & Medical */}
      <div className="ops-card p-4">
        <div className="flex items-center gap-2 mb-3">
          <LifeBuoy className="w-4 h-4 text-sage" />
          <h3 className="font-serif text-xl text-ink">River Rescue & Medical</h3>
        </div>

        <div className="space-y-2.5 text-xs">
          {state.incidents.length === 0 ? (
            <div className="ops-subcard px-3 py-2.5 text-stone">
              No active river or medical incidents.
            </div>
          ) : (
            state.incidents.slice(0, 3).map((inc) => (
              <div key={inc.incident_id} className="rounded-[10px] px-3 py-2.5 bg-[#FFF1F3] border border-alert/40">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-ink">{inc.title}</span>
                  <span className="px-2 py-0.5 rounded-full bg-alert text-white text-[10px] font-semibold">{inc.status}</span>
                </div>
                <div className="flex items-center justify-between mt-1.5 text-[11px] text-stone">
                  <span>Team: {inc.assigned_team}</span>
                  {inc.status !== "RESOLVED" && (
                    <button
                      type="button"
                      onClick={() => advanceIncident(inc.incident_id)}
                      className="underline text-terracotta font-semibold"
                    >
                      Advance Stage
                    </button>
                  )}
                </div>
              </div>
            ))
          )}

          <div className="pt-1 space-y-1.5">
            <div className="text-[11px] uppercase tracking-wider text-stone flex items-center gap-1.5 font-medium">
              <Ambulance className="w-3.5 h-3.5 text-sage" />
              Hospitals ({session?.role === "medical_controller" ? "Editable" : "Medical Controller only"})
            </div>
            {state.hospitals.map((h) => (
              <div key={h.hospital_id} className="ops-subcard px-3 py-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-ink truncate">{h.name}</div>
                  <div className="text-[11px] text-stone">{h.available_beds} beds · {h.distance_km} km</div>
                </div>
                <select
                  value={h.receiving_status}
                  onChange={(e) => setHospitalStatus(h.hospital_id, e.target.value)}
                  aria-label={`Receiving status for ${h.name}`}
                  className="bg-white border border-sand rounded-[8px] px-2 py-1 text-[11px] font-semibold text-ink"
                >
                  <option value="RECEIVING">RECEIVING</option>
                  <option value="LIMITED">LIMITED</option>
                  <option value="DIVERT">DIVERT</option>
                </select>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
