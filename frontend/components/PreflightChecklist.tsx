"use client";

import React from "react";
import { CheckCircle2, ClipboardCheck, UserCheck, XCircle } from "lucide-react";
import { useDrishti } from "./AppContext";

export default function PreflightChecklist() {
  const { state } = useDrishti();
  const engine = state?.engine;
  if (!engine) return null;

  return (
    <div className="ops-card p-4">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="w-4 h-4 text-sage" />
          <h3 className="font-serif text-xl text-ink">5-Point Pre-Flight Checklist</h3>
        </div>
        {engine.chosen_option && (
          <span className="px-2.5 py-0.5 rounded-full bg-sand text-ink text-xs font-semibold">
            {engine.chosen_option}
          </span>
        )}
      </div>

      {engine.checklist.length === 0 ? (
        <div className="text-xs text-stone py-3">
          Run <strong>Crowd Build</strong> or <strong>Trigger</strong> to execute 5-point safety pre-flight checks.
        </div>
      ) : (
        <div className="space-y-2">
          {engine.checklist.map((chk) => (
            <div
              key={chk.name}
              className={`rounded-[10px] px-3 py-2.5 border text-xs flex items-start gap-2.5 ${
                chk.passed
                  ? "bg-paper border-sage/40"
                  : "bg-[#FFF1F3] border-alert/50"
              }`}
            >
              {chk.passed ? (
                <CheckCircle2 className="w-4 h-4 text-sage shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 text-alert shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <div className="font-semibold text-ink uppercase tracking-wide text-[11px]">{chk.name}</div>
                <div className="text-ink/80 mt-0.5">{chk.reason}</div>
              </div>
            </div>
          ))}

          {engine.selected_officer && (
            <div className="mt-2 rounded-[10px] px-3 py-2.5 bg-paper border border-sand flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 text-ink">
                <UserCheck className="w-4 h-4 text-sage" />
                Selected Officer: <strong>{engine.selected_officer.name}</strong>
              </span>
              <span className="uppercase text-[10px] px-2 py-0.5 rounded-full bg-sand text-ink font-semibold">
                {engine.selected_officer.tier}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
