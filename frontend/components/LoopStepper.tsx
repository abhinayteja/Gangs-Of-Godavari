"use client";

import React from "react";
import { Activity, AlertOctagon, CheckCircle2, Clock } from "lucide-react";
import { useDrishti } from "./AppContext";
import { UI_TEXT } from "@/lib/i18n";
import type { EngineStage } from "@/lib/types";

const STEP_MAP: Array<{ key: string; stages: EngineStage[] }> = [
  { key: "detect", stages: ["DETECTED"] },
  { key: "decide", stages: ["DECIDED", "AWAITING_APPROVAL"] },
  { key: "dispatch", stages: ["DISPATCHED", "AWAITING_ACK", "AWAITING_CONFIRM"] },
  { key: "verify", stages: ["VERIFYING", "CLOSED"] },
];

export default function LoopStepper() {
  const { state, lang } = useDrishti();
  const engine = state?.engine;
  const zone = state?.zones?.["entry_staircase"];
  const t = UI_TEXT[lang];

  if (!engine) return null;

  const currentStage = engine.stage;
  const isEscalated = currentStage === "ESCALATED" || engine.red_alert;
  const isClosed = currentStage === "CLOSED";

  const activeIndex = (() => {
    if (currentStage === "IDLE") return -1;
    if (currentStage === "DETECTED") return 0;
    if (currentStage === "DECIDED" || currentStage === "AWAITING_APPROVAL") return 1;
    if (currentStage === "DISPATCHED" || currentStage === "AWAITING_ACK" || currentStage === "AWAITING_CONFIRM") return 2;
    if (currentStage === "VERIFYING" || currentStage === "CLOSED") return 3;
    return 1;
  })();

  const timers = engine.timers || {};
  const activeTimer =
    timers.approval ?? timers.ack ?? timers.confirm ?? timers.density_recheck ?? null;
  const activeTimerLabel =
    timers.approval !== null && timers.approval !== undefined
      ? "Approval SLA"
      : timers.ack !== null && timers.ack !== undefined
      ? "ACK SLA"
      : timers.confirm !== null && timers.confirm !== undefined
      ? "Confirm SLA"
      : timers.density_recheck !== null && timers.density_recheck !== undefined
      ? "Verify Watch"
      : null;

  const spark = zone?.occupancy_history?.slice(-12) || [];

  return (
    <div className={`ops-card p-4 ${isEscalated ? "border-alert" : ""}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <Activity className={`w-4 h-4 ${isEscalated ? "text-alert" : "text-terracotta"}`} />
          <h2 className="font-serif text-xl text-ink">Closed-Loop Control Engine</h2>
          <span
            className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
              isEscalated
                ? "bg-alert text-white"
                : isClosed
                ? "bg-sage text-white"
                : currentStage === "IDLE"
                ? "bg-sand text-ink"
                : "bg-marigold text-ink"
            }`}
          >
            {currentStage}
          </span>
        </div>

        <div className="flex items-center gap-3">
          {activeTimerLabel && activeTimer !== null && (
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-[10px] text-xs font-semibold tabular-nums border ${
                activeTimer <= 3 || isEscalated
                  ? "bg-alert text-white border-alert"
                  : "bg-marigold text-ink border-[#E09F00]"
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              {activeTimerLabel}: {activeTimer.toFixed(1)}s
            </div>
          )}

          {spark.length > 1 && (
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-stone">
              <span>Ghat 3 Load:</span>
              <div className="flex items-end gap-0.5 h-5">
                {spark.map((val, idx) => (
                  <div
                    key={idx}
                    style={{ height: `${Math.max(15, Math.min(100, val))}%` }}
                    className={`w-1.5 rounded-t ${
                      val >= 85 ? "bg-alert" : val >= 70 ? "bg-marigold" : "bg-sage"
                    }`}
                    title={`${val}%`}
                  />
                ))}
              </div>
              <span className="font-semibold text-ink tabular-nums">{zone?.load_pct.toFixed(0)}%</span>
            </div>
          )}
        </div>
      </div>

      {/* 4-Stage Stepper */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {STEP_MAP.map((step, idx) => {
          const done = isClosed || idx < activeIndex;
          const active = !isClosed && idx === activeIndex;
          return (
            <div
              key={step.key}
              className={`rounded-[10px] px-3 py-2.5 border transition-colors ${
                isEscalated && active
                  ? "bg-alert text-white border-alert"
                  : done
                  ? "bg-sage text-white border-sage"
                  : active
                  ? "bg-terracotta text-white border-terracotta"
                  : "bg-paper border-sand text-stone"
              }`}
            >
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>
                  {idx + 1}. {t[step.key]}
                </span>
                {done ? (
                  <CheckCircle2 className="w-4 h-4 text-white" />
                ) : isEscalated && active ? (
                  <AlertOctagon className="w-4 h-4 text-white" />
                ) : null}
              </div>
              <div className="text-[11px] mt-0.5 opacity-90">
                {active ? currentStage : done ? "Completed" : "Standby"}
              </div>
            </div>
          );
        })}
      </div>

      {isEscalated && (
        <div className="mt-3 px-3.5 py-2.5 rounded-[10px] bg-alert text-white text-xs flex items-center gap-2">
          <AlertOctagon className="w-4 h-4 shrink-0" />
          <span>
            <strong>Escalated Alert:</strong> Escalated to{" "}
            <span className="uppercase font-bold underline">{engine.escalation_target || "zone_inspector"}</span>.
            Physical control never auto-executes without human approval.
          </span>
        </div>
      )}

      {/* Stage History */}
      {engine.history.length > 0 && (
        <div className="mt-3 pt-2.5 border-t border-sand max-h-28 ops-scroll space-y-1">
          {engine.history
            .slice()
            .reverse()
            .map((h, i) => (
              <div key={i} className="flex items-start justify-between gap-2 text-xs text-ink">
                <span>
                  <span className="font-semibold text-terracotta">{h.stage}</span> · {h.note}
                </span>
                <span className="text-stone tabular-nums shrink-0">
                  {new Date(h.timestamp).toLocaleTimeString()}
                </span>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}
