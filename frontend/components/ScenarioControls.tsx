"use client";

import React, { useState } from "react";
import { Play, RotateCcw, Send, Zap } from "lucide-react";
import { useDrishti } from "./AppContext";
import { apiFetch } from "@/lib/api";

const SCENARIOS = [
  { id: "normal", label: "Normal (GREEN)" },
  { id: "crowd_build", label: "Crowd Build (50→90%)" },
  { id: "full_crisis", label: "Full Crisis + River" },
  { id: "preflight_fail", label: "Ghat4 >80% Fallback" },
  { id: "officer_busy", label: "Officer Busy Chain" },
];

const FAILURES = [
  { id: "officer", label: "Fail: Officer" },
  { id: "camera", label: "Fail: Camera" },
  { id: "network", label: "Fail: Network" },
  { id: "power", label: "Fail: Power (UPS)" },
];

export default function ScenarioControls() {
  const { state, refreshState, refreshAudit, notify } = useDrishti();
  const [busy, setBusy] = useState(false);

  const runScenario = async (id: string) => {
    setBusy(true);
    try {
      await apiFetch(`/api/simulate/scenario/${id}`, { method: "POST" });
      await refreshState();
      await refreshAudit();
      notify(`Scenario '${id}' activated`, "info");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Scenario failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const injectFail = async (kind: string) => {
    setBusy(true);
    try {
      await apiFetch(`/api/simulate/fail/${kind}`, { method: "POST" });
      await refreshState();
      await refreshAudit();
      notify(`Injected failure: ${kind}`, "warn");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Failure inject error", "error");
    } finally {
      setBusy(false);
    }
  };

  const resetAll = async () => {
    setBusy(true);
    try {
      await apiFetch("/api/simulate/reset", { method: "POST" });
      await refreshState();
      await refreshAudit();
      notify("Demo state reset to GREEN", "success");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Reset failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const triggerManual = async () => {
    setBusy(true);
    try {
      await apiFetch("/api/engine/trigger", { method: "POST" });
      await refreshState();
      await refreshAudit();
      notify("Manual DETECT triggered", "info");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Trigger failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const pushToUserSite = async () => {
    setBusy(true);
    try {
      const res = await apiFetch<{ ok: boolean; push: { status: string; error?: string | null } }>(
        "/api/admin/push-to-user-site",
        { method: "POST" }
      );
      await refreshState();
      await refreshAudit();
      if (res.ok) {
        notify("Calculated data pushed live to User Website!", "success");
      } else {
        notify(`User Website sync status: ${res.push.status}`, "warn");
      }
    } catch (e) {
      notify(e instanceof Error ? e.message : "Push to User Website failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const pushInfo = state?.last_user_site_push;

  return (
    <div className="ops-card p-3 flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs font-semibold text-stone mr-1 inline-flex items-center gap-1">
          <Play className="w-3.5 h-3.5 text-terracotta" /> Scenarios:
        </span>
        {SCENARIOS.map((s) => {
          const active = state?.active_scenario === s.id;
          return (
            <button
              key={s.id}
              type="button"
              disabled={busy}
              onClick={() => runScenario(s.id)}
              className={`px-3 py-1.5 rounded-[10px] text-xs font-semibold border transition-colors ${active
                ? "bg-terracotta text-white border-terracotta"
                : "bg-paper border-sand text-ink hover:bg-sand/70"
                }`}
            >
              {s.label}
            </button>
          );
        })}
        <button
          type="button"
          disabled={busy}
          onClick={triggerManual}
          className="px-3 py-1.5 rounded-[10px] text-xs font-semibold bg-sage text-white hover:opacity-95 inline-flex items-center gap-1"
        >
          <Zap className="w-3.5 h-3.5" /> Trigger
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {FAILURES.map((f) => (
          <button
            key={f.id}
            type="button"
            disabled={busy}
            onClick={() => injectFail(f.id)}
            className="px-2.5 py-1.5 rounded-[10px] text-xs font-semibold bg-white border border-alert/50 text-alert hover:bg-[#FFF1F3]"
          >
            {f.label}
          </button>
        ))}
        <button
          type="button"
          disabled={busy}
          onClick={pushToUserSite}
          className="px-3 py-1.5 rounded-[10px] text-xs font-semibold bg-sage text-white hover:opacity-95 inline-flex items-center gap-1"
          title="Push calculated ghat counts, diversions, traffic & advisories to the User Website"
        >
          <Send className="w-3.5 h-3.5" /> Push to User Site
        </button>
        {pushInfo?.pushed_at && (
          <span
            className={`px-2 py-1 rounded-full text-[10px] font-semibold ${
              pushInfo.status === "DELIVERED" ? "bg-paper border border-sage text-sage" : "bg-sand text-stone"
            }`}
          >
            {pushInfo.status === "DELIVERED"
              ? `User Site Synced ${new Date(pushInfo.pushed_at).toLocaleTimeString()}`
              : `User Site: ${pushInfo.status}`}
          </span>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={resetAll}
          className="px-3 py-1.5 rounded-[10px] text-xs font-semibold bg-marigold text-ink hover:opacity-95 inline-flex items-center gap-1"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset
        </button>
      </div>
    </div>
  );
}

