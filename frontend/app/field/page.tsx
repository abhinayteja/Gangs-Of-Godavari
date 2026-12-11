"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Clock, Droplets, HeartPulse, ShieldAlert, Toilet, Users, WifiOff } from "lucide-react";
import { useDrishti } from "@/components/AppContext";
import { apiFetch } from "@/lib/api";
import { getOfflineQueue } from "@/lib/cache";
import { UI_TEXT } from "@/lib/i18n";

export default function FieldOfficerPage() {
  const { state, lang, setLang, session, switchRole, refreshState, notify, queuedCount } = useDrishti();
  const [manualCount, setManualCount] = useState("720");
  const [manualFlow, setManualFlow] = useState("0.7");
  const [localQueued, setLocalQueued] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setLang("te");
    if (!session || (session.role !== "field_officer" && session.role !== "steward")) {
      switchRole("field_officer");
    }
    setLocalQueued(getOfflineQueue().length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const t = UI_TEXT[lang];
  const engine = state?.engine;
  const officerOrder = engine?.orders?.find((o) => o.kind === "officer");
  const timers = engine?.timers || {};
  const countdown = timers.ack ?? timers.confirm ?? null;
  const countdownLabel = timers.ack !== null && timers.ack !== undefined ? "ACK SLA" : timers.confirm !== null && timers.confirm !== undefined ? "CONFIRM SLA" : null;

  const canAck = engine?.stage === "AWAITING_ACK" && officerOrder && !officerOrder.acked;
  const canConfirm = engine?.stage === "AWAITING_CONFIRM" && Boolean(officerOrder?.acked);

  const sendAction = async (path: string, body: unknown, label: string) => {
    setBusy(true);
    try {
      await apiFetch(path, { method: "POST", body, queueOnOffline: true, label });
      await refreshState();
      notify(`${label} sent!`, "success");
    } catch (e) {
      if (e instanceof Error && e.message === "OFFLINE_QUEUED") {
        setLocalQueued(getOfflineQueue().length);
        notify(`Offline: '${label}' queued and will auto-send when online.`, "warn");
      } else {
        notify(e instanceof Error ? e.message : "Action failed", "error");
      }
    } finally {
      setBusy(false);
    }
  };

  const orderText = officerOrder
    ? lang === "te"
      ? officerOrder.instruction_te
      : lang === "hi"
      ? officerOrder.instruction_hi
      : officerOrder.instruction
    : lang === "te"
    ? "ప్రస్తుతం కొత్త ఆదేశాలు లేవు. అన్ని ఎగ్జిట్లు తెరిచి ఉంచండి."
    : lang === "hi"
    ? "अभी कोई नया आदेश नहीं है। सभी निकास खुले रखें।"
    : "No active order. Keep all emergency exits clear & open.";

  const totalQueued = Math.max(queuedCount, localQueued);

  return (
    <div className="max-w-md mx-auto px-3 py-4 space-y-4 pb-16">
      {/* Header status strip */}
      <div className="ops-card p-3.5 flex items-center justify-between gap-2">
        <div>
          <div className="text-[11px] text-terracotta font-semibold uppercase">Field Officer Terminal</div>
          <div className="font-serif text-xl text-ink">{session?.display || "Field Officer"}</div>
        </div>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => switchRole("field_officer")}
            className={`px-3 py-1.5 rounded-[10px] text-xs font-semibold border ${
              session?.username === "field_officer"
                ? "bg-terracotta text-white border-terracotta"
                : "bg-paper border-sand text-ink"
            }`}
          >
            Officer A
          </button>
          <button
            type="button"
            onClick={() => switchRole("steward")}
            className={`px-3 py-1.5 rounded-[10px] text-xs font-semibold border ${
              session?.username === "steward"
                ? "bg-terracotta text-white border-terracotta"
                : "bg-paper border-sand text-ink"
            }`}
          >
            Steward
          </button>
        </div>
      </div>

      {/* Offline Queue Pill */}
      {totalQueued > 0 && (
        <div className="rounded-[12px] px-4 py-3 bg-marigold text-ink font-semibold text-sm flex items-center gap-2 border border-[#D99B00]">
          <WifiOff className="w-5 h-5 shrink-0" />
          QUEUED OFFLINE ({totalQueued}) — Auto-sending when connection returns
        </div>
      )}

      {/* Current Order Card (2-line mobile readable) */}
      <div className="ops-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-stone">
            {engine?.stage || "IDLE"} · Pushkar Ghat 3
          </span>
          {countdown !== null && countdownLabel && (
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-semibold tabular-nums inline-flex items-center gap-1 ${
                countdown <= 4 ? "bg-alert text-white" : "bg-marigold text-ink"
              }`}
            >
              <Clock className="w-3.5 h-3.5" /> {countdownLabel}: {countdown.toFixed(0)}s
            </span>
          )}
        </div>

        <p className="text-lg font-semibold text-ink leading-snug line-clamp-2">{orderText}</p>

        {/* HUGE ONE-HAND ACTION BUTTONS */}
        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            disabled={!canAck || busy}
            onClick={() => sendAction("/api/engine/ack", {}, "ACKNOWLEDGE")}
            className={`w-full min-h-[60px] rounded-[10px] text-base font-semibold tracking-wide flex items-center justify-center gap-2 transition-colors ${
              canAck
                ? "bg-sage text-white"
                : officerOrder?.acked
                ? "bg-paper border border-sage text-sage"
                : "bg-sand text-stone cursor-not-allowed"
            }`}
          >
            <CheckCircle2 className="w-5 h-5" />
            {officerOrder?.acked ? "ACKED ✓" : t.acknowledge}
          </button>

          <button
            type="button"
            disabled={!canConfirm || busy}
            onClick={() => sendAction("/api/engine/confirm", {}, "ENTRY METERED")}
            className={`w-full min-h-[60px] rounded-[10px] text-base font-semibold tracking-wide flex items-center justify-center gap-2 transition-colors ${
              canConfirm
                ? "bg-terracotta text-white"
                : officerOrder?.confirmed
                ? "bg-paper border border-terracotta text-terracotta"
                : "bg-sand text-stone cursor-not-allowed"
            }`}
          >
            <ShieldAlert className="w-5 h-5" />
            {officerOrder?.confirmed ? "METERED CONFIRMED ✓" : t.entryMetered}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={() =>
              sendAction(
                "/api/facility-alert",
                { type: "HELP_NEEDED", ghat_id: "ghat3", note: "Officer took over Gate 3A" },
                "Take Over Gate"
              )
            }
            className="min-h-[52px] rounded-[10px] bg-paper border border-sand text-ink font-semibold text-sm px-3 hover:bg-sand/60"
          >
            {t.takeOverGate}
          </button>

          <button
            type="button"
            onClick={() =>
              sendAction(
                "/api/facility-alert",
                { type: "HELP_NEEDED", ghat_id: "ghat3", note: "Urgent backup requested at Gate 3A" },
                "I Need Help"
              )
            }
            className="min-h-[52px] rounded-[10px] bg-alert text-white font-semibold text-sm px-3 flex items-center justify-center gap-1.5"
          >
            <AlertCircle className="w-4 h-4" /> {t.needHelp}
          </button>
        </div>
      </div>

      {/* Manual Headcount Form */}
      <div
        className={`ops-card p-4 space-y-3 ${
          state?.flags?.camera_down || state?.flags?.power_ups_mode ? "border-marigold" : ""
        }`}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-xl text-ink flex items-center gap-1.5">
            <Users className="w-4 h-4 text-terracotta" /> Manual Headcount (Ghat 3)
          </h2>
          {state?.flags?.camera_down && (
            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-alert text-white font-semibold">CAMERA DOWN</span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <label className="text-xs text-stone font-medium">
            Count (people)
            <input
              type="number"
              value={manualCount}
              onChange={(e) => setManualCount(e.target.value)}
              className="mt-1 w-full bg-paper border border-sand rounded-[10px] px-3 py-2.5 text-base font-semibold text-ink"
            />
          </label>
          <label className="text-xs text-stone font-medium">
            Flow Speed (m/s)
            <input
              type="number"
              step="0.1"
              value={manualFlow}
              onChange={(e) => setManualFlow(e.target.value)}
              className="mt-1 w-full bg-paper border border-sand rounded-[10px] px-3 py-2.5 text-base font-semibold text-ink"
            />
          </label>
        </div>
        <button
          type="button"
          onClick={() => {
            const cnt = Math.max(0, Number(manualCount) || 0);
            sendAction(
              "/api/field/manual-count",
              {
                zone_id: "entry_staircase",
                count: cnt,
                density: Number((cnt / 400).toFixed(2)),
                error_band: 0.35,
                confidence: "MANUAL",
                source: "MANUAL",
                flow_speed: Number(manualFlow) || 0.7,
                inflow_rate: 22.0,
              },
              "Manual Count"
            );
          }}
          className="w-full min-h-[50px] rounded-[10px] bg-marigold text-ink font-semibold text-sm"
        >
          Submit Manual Count
        </button>
      </div>

      {/* Facility Alerts */}
      <div className="ops-card p-4 space-y-2.5">
        <h2 className="font-serif text-xl text-ink">Facility & Medical Quick Alert</h2>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() =>
              sendAction("/api/facility-alert", { type: "TOILET_FULL", ghat_id: "ghat3" }, "Toilet Full")
            }
            className="min-h-[58px] rounded-[10px] bg-paper border border-sand text-ink font-semibold text-xs flex flex-col items-center justify-center gap-1 p-2 hover:bg-sand/60"
          >
            <Toilet className="w-5 h-5 text-terracotta" /> Toilet Full
          </button>
          <button
            type="button"
            onClick={() =>
              sendAction("/api/facility-alert", { type: "WATER_EMPTY", ghat_id: "ghat3" }, "Water Empty")
            }
            className="min-h-[58px] rounded-[10px] bg-paper border border-sand text-ink font-semibold text-xs flex flex-col items-center justify-center gap-1 p-2 hover:bg-sand/60"
          >
            <Droplets className="w-5 h-5 text-sage" /> Water Empty
          </button>
          <button
            type="button"
            onClick={() =>
              sendAction("/api/facility-alert", { type: "HEATSTROKE", ghat_id: "ghat3" }, "Heatstroke")
            }
            className="min-h-[58px] rounded-[10px] bg-[#FFF1F3] border border-alert/40 text-alert font-semibold text-xs flex flex-col items-center justify-center gap-1 p-2"
          >
            <HeartPulse className="w-5 h-5 text-alert" /> Heatstroke
          </button>
        </div>
      </div>
    </div>
  );
}
