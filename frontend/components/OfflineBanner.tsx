"use client";

import React from "react";
import { AlertTriangle, BatteryCharging, CameraOff, WifiOff } from "lucide-react";
import { useDrishti } from "./AppContext";
import { apiFetch } from "@/lib/api";

export default function OfflineBanner() {
  const { state, isOffline, cachedAt, queuedCount, refreshState, notify } = useDrishti();
  const flags = state?.flags;

  const showAny =
    isOffline || flags?.network_down || flags?.power_ups_mode || flags?.camera_down || flags?.officer_down_sim || queuedCount > 0;
  if (!showAny) return null;

  const recover = async (kind: string) => {
    try {
      await apiFetch(`/api/simulate/recover/${kind}`, { method: "POST" });
      await refreshState();
      notify(`Recovered simulated ${kind} failure`, "success");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Recover failed", "error");
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2 px-4 py-2 bg-sand/70 border-b border-sand text-xs text-ink">
      {(isOffline || flags?.network_down) && (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[10px] bg-marigold text-ink font-semibold">
          <WifiOff className="w-3.5 h-3.5" />
          Cached Mode — Network degraded {cachedAt ? `(last sync ${new Date(cachedAt).toLocaleTimeString()})` : ""}
          {flags?.network_down && (
            <button onClick={() => recover("network")} className="ml-2 underline font-bold">
              Restore
            </button>
          )}
        </span>
      )}
      {flags?.power_ups_mode && (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[10px] bg-marigold text-ink font-semibold">
          <BatteryCharging className="w-3.5 h-3.5" />
          UPS Mode — Manual Headcount Active
          <button onClick={() => recover("power")} className="ml-2 underline font-bold">
            Restore
          </button>
        </span>
      )}
      {flags?.camera_down && (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[10px] bg-alert text-white font-semibold">
          <CameraOff className="w-3.5 h-3.5" />
          Staircase Camera Down — Submit Manual Count from Field App
          <button onClick={() => recover("camera")} className="ml-2 underline font-bold">
            Restore
          </button>
        </span>
      )}
      {flags?.officer_down_sim && (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[10px] bg-alert text-white font-semibold">
          <AlertTriangle className="w-3.5 h-3.5" />
          Assigned Officer Unreachable — Escalation Active
          <button onClick={() => recover("officer")} className="ml-2 underline font-bold">
            Restore
          </button>
        </span>
      )}
      {queuedCount > 0 && (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[10px] bg-terracotta text-white font-semibold">
          {queuedCount} Field Action(s) Queued Offline
        </span>
      )}
    </div>
  );
}
