"use client";

import React from "react";
import { BellRing, Wrench } from "lucide-react";
import { useDrishti } from "./AppContext";

export default function AlertList() {
  const { state } = useDrishti();
  if (!state) return null;

  return (
    <div className="ops-card p-4">
      <div className="flex items-center gap-2 mb-3">
        <BellRing className="w-4 h-4 text-marigold" />
        <h3 className="font-serif text-xl text-ink">
          Live Alerts, Facility & Reunification Feed
        </h3>
      </div>

      <div className="space-y-2 max-h-56 ops-scroll text-xs">
        {state.facility_alerts.map((fa) => (
          <div key={fa.alert_id} className="rounded-[10px] px-3 py-2 bg-[#FFF7DF] border border-marigold flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-ink">
              <Wrench className="w-3.5 h-3.5 text-terracotta" />
              <strong>{fa.type}</strong> at {fa.ghat_id} {fa.note ? `— ${fa.note}` : ""}
            </span>
            <span className="text-[11px] text-stone tabular-nums">{new Date(fa.created_at).toLocaleTimeString()}</span>
          </div>
        ))}

        {state.reunifications.map((r) => (
          <div key={r.case_id} className="ops-subcard px-3 py-2 flex items-center justify-between gap-2">
            <span className="text-ink">
              <strong>REUNIFICATION ({r.type})</strong> · {r.age_group} · Village: {r.home_village} · Contact: {r.contact_number}
            </span>
            <span className="text-[11px] text-stone">{r.ghat_id}</span>
          </div>
        ))}

        {state.pa_broadcasts.slice(0, 4).map((bc) => (
          <div key={bc.broadcast_id} className="ops-subcard px-3 py-2">
            <div className="flex items-center justify-between text-[11px] text-terracotta font-semibold uppercase">
              <span>PA Broadcast ({bc.severity})</span>
              <span className="text-stone">{new Date(bc.timestamp).toLocaleTimeString()}</span>
            </div>
            <div className="text-ink mt-0.5">{bc.text_en}</div>
          </div>
        ))}

        {state.facility_alerts.length === 0 && state.reunifications.length === 0 && state.pa_broadcasts.length === 0 && (
          <div className="text-stone py-2">No active facility, reunification, or broadcast alerts.</div>
        )}
      </div>
    </div>
  );
}
