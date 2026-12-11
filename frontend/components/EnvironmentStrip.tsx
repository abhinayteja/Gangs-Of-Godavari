"use client";

import React from "react";
import { CloudRain, Droplets, Gauge, ThermometerSun } from "lucide-react";
import { useDrishti } from "./AppContext";

export default function EnvironmentStrip() {
  const { state } = useDrishti();
  const env = state?.environment;
  if (!env) return null;

  const riverNearDanger = env.river_level >= env.river_danger_level - 1.0;
  const highHeat = env.heat_index >= 39;

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      <div className={`ops-card px-4 py-3 flex items-center gap-3 ${riverNearDanger ? "border-marigold" : ""}`}>
        <div className="w-9 h-9 rounded-[10px] bg-paper border border-sand flex items-center justify-center shrink-0">
          <Droplets className="w-4 h-4 text-sage" />
        </div>
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-stone uppercase tracking-wide">Godavari Level</div>
          <div className="text-base font-semibold tabular-nums text-ink">
            {env.river_level.toFixed(1)} m <span className="text-xs font-normal text-stone">/ {env.river_danger_level} m</span>
          </div>
        </div>
      </div>

      <div className="ops-card px-4 py-3 flex items-center gap-3">
        <div className="w-9 h-9 rounded-[10px] bg-paper border border-sand flex items-center justify-center shrink-0">
          <Gauge className="w-4 h-4 text-terracotta" />
        </div>
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-stone uppercase tracking-wide">Barrage Discharge</div>
          <div className="text-base font-semibold tabular-nums text-ink">
            {Math.round(env.barrage_discharge).toLocaleString()} <span className="text-xs font-normal text-stone">cusecs</span>
          </div>
        </div>
      </div>

      <div className={`ops-card px-4 py-3 flex items-center gap-3 ${highHeat ? "border-marigold" : ""}`}>
        <div className="w-9 h-9 rounded-[10px] bg-paper border border-sand flex items-center justify-center shrink-0">
          <ThermometerSun className={`w-4 h-4 ${highHeat ? "text-terracotta" : "text-marigold"}`} />
        </div>
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-stone uppercase tracking-wide">Heat Index</div>
          <div className="text-base font-semibold tabular-nums text-ink">{env.heat_index.toFixed(1)} °C</div>
        </div>
      </div>

      <div className="ops-card px-4 py-3 flex items-center gap-3">
        <div className="w-9 h-9 rounded-[10px] bg-paper border border-sand flex items-center justify-center shrink-0">
          <CloudRain className="w-4 h-4 text-sage" />
        </div>
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-stone uppercase tracking-wide">Rainfall</div>
          <div className="text-base font-semibold tabular-nums text-ink">{env.rain_mm.toFixed(1)} mm/hr</div>
        </div>
      </div>
    </div>
  );
}
