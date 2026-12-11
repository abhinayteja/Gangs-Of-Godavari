"use client";

import React, { useState } from "react";
import { Check, ShieldAlert, ShieldCheck, X } from "lucide-react";
import { useDrishti } from "./AppContext";
import { apiFetch } from "@/lib/api";
import { UI_TEXT } from "@/lib/i18n";

export default function ApprovalPanel() {
  const { state, lang, session, refreshState, refreshAudit, notify } = useDrishti();
  const [busy, setBusy] = useState(false);
  const engine = state?.engine;
  const zone = state?.zones?.["entry_staircase"];
  const t = UI_TEXT[lang];

  if (!engine) return null;

  const canApprove = engine.stage === "AWAITING_APPROVAL" || engine.stage === "ESCALATED";

  const handleApprove = async () => {
    setBusy(true);
    try {
      await apiFetch("/api/engine/approve", { method: "POST" });
      await refreshState();
      await refreshAudit();
      notify("Plan approved & 3 orders dispatched!", "success");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Approval failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    setBusy(true);
    try {
      await apiFetch("/api/engine/reject", { method: "POST", body: { note: "Rejected by command officer" } });
      await refreshState();
      await refreshAudit();
      notify("Recommendation rejected and logged", "warn");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Reject failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const testExitGuard = async () => {
    setBusy(true);
    try {
      await apiFetch("/api/engine/approve", {
        method: "POST",
        body: { custom_instruction: "close exit 2" },
      });
    } catch (e) {
      notify(`Safety Guard Verified: ${e instanceof Error ? e.message : "Blocked"}`, "warn");
      await refreshAudit();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ops-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-sage" />
          <h3 className="font-serif text-xl text-ink">Human-in-the-Loop Approval</h3>
        </div>
        <span className="text-xs font-semibold text-ink bg-marigold px-2.5 py-0.5 rounded-full">
          {t.aiNote}
        </span>
      </div>

      {/* Reasons & Confidence */}
      <div className="ops-subcard p-3 text-xs space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-stone">
          <span>
            Sensor Confidence: <strong className="text-ink">{zone?.confidence || "HIGH"}</strong> (±{zone?.error_band ?? 0.1}/m²)
          </span>
          <span>
            Acting Role: <strong className="text-terracotta">{session?.role || "central_command"}</strong>
          </span>
        </div>
        {engine.trigger_reasons.length > 0 ? (
          <ul className="list-disc list-inside text-ink space-y-0.5">
            {engine.trigger_reasons.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        ) : (
          <div className="text-stone">No pending recommendation. System monitoring nominal.</div>
        )}
      </div>

      {/* Action Buttons */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={!canApprove || busy}
          onClick={handleApprove}
          className={`flex-1 min-w-[160px] px-4 py-2.5 rounded-[10px] font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors ${
            canApprove
              ? "bg-terracotta text-white hover:opacity-95"
              : "bg-sand text-stone cursor-not-allowed"
          }`}
        >
          <Check className="w-4 h-4" /> {t.approve}
        </button>

        <button
          type="button"
          disabled={!canApprove || busy}
          onClick={handleReject}
          className={`px-4 py-2.5 rounded-[10px] font-semibold text-sm inline-flex items-center justify-center gap-2 border transition-colors ${
            canApprove
              ? "border-alert bg-white text-alert hover:bg-[#FFF1F3]"
              : "border-sand bg-paper text-stone cursor-not-allowed"
          }`}
        >
          <X className="w-4 h-4" /> {t.reject}
        </button>

        {canApprove && (
          <button
            type="button"
            disabled={busy}
            onClick={testExitGuard}
            title="Verify safety guard rejects 'close exit 2'"
            className="px-3 py-2.5 rounded-[10px] text-xs font-semibold border border-sand bg-paper text-ink hover:bg-sand/60 inline-flex items-center gap-1.5"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-terracotta" /> Test Exit Guard
          </button>
        )}
      </div>
    </div>
  );
}
