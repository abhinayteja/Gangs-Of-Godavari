"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, Check, Megaphone, RefreshCw, Send, ShieldCheck, Volume2 } from "lucide-react";
import { useDrishti } from "@/components/AppContext";
import { API_BASE, apiFetch } from "@/lib/api";

interface TemplateItem {
  id: string;
  label: string;
  severity: "normal" | "advisory" | "critical";
  en: string;
  te: string;
  hi: string;
}

const ALARMING_REGEX = /\b(stampede|danger|panic|crush)\b/gi;

export default function AnnouncerPage() {
  const { state, session, switchRole, refreshState, notify } = useDrishti();
  const [templates, setTemplates] = useState<TemplateItem[]>([]);
  const [ghatId, setGhatId] = useState("ghat3");
  const [severity, setSeverity] = useState<"normal" | "advisory" | "critical">("normal");
  const [textEn, setTextEn] = useState("Ghat 3 is full. Go 300 m north to Ghat 4.");
  const [textTe, setTextTe] = useState("ఘాట్ 3 నిండిపోయింది. దయచేసి 300 మీటర్లు ఉత్తరాన ఉన్న ఘాట్ 4 కు వెళ్లండి.");
  const [textHi, setTextHi] = useState("घाट 3 भरा है। कृपया 300 मीटर उत्तर दिशा में घाट 4 पर जाएं।");

  useEffect(() => {
    if (!session || (session.role !== "announcer" && session.role !== "central_command")) {
      switchRole("announcer");
    }
    fetch(`${API_BASE}/api/templates`)
      .then((r) => r.json())
      .then((d) => setTemplates(d?.messages?.templates || []))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const wordCount = textEn.trim().split(/\s+/).filter(Boolean).length;
  const alarmingHits = Array.from(new Set(textEn.match(ALARMING_REGEX) || []));

  const speak = (text: string, voiceLang: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      notify("Browser speechSynthesis unavailable", "warn");
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = voiceLang;
    utter.rate = 0.95;
    window.speechSynthesis.speak(utter);
    notify(`Playing ${voiceLang} voice preview`, "info");
  };

  const applyTemplate = (id: string) => {
    const tpl = templates.find((x) => x.id === id);
    if (!tpl) return;
    setTextEn(tpl.en);
    setTextTe(tpl.te);
    setTextHi(tpl.hi);
    setSeverity(tpl.severity);
  };

  const createDraft = async () => {
    try {
      await apiFetch("/api/pa/drafts", {
        method: "POST",
        body: { ghat_id: ghatId, text_en: textEn, text_te: textTe, text_hi: textHi, severity },
      });
      await refreshState();
      notify("PA Draft created", "success");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Create draft failed", "error");
    }
  };

  const approveDraft = async (draft_id: string) => {
    try {
      await apiFetch("/api/pa/approve", { method: "POST", body: { draft_id } });
      await refreshState();
      notify("Approval recorded", "success");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Approval failed", "error");
    }
  };

  const broadcastDraft = async (draft_id: string) => {
    try {
      await apiFetch("/api/pa/broadcast", {
        method: "POST",
        body: { draft_id, channels: ["pa", "signboard", "public"] },
      });
      await refreshState();
      notify("Broadcast sent to PA, Signboards & Public Portal!", "success");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Broadcast blocked", "error");
    }
  };

  const sendCorrection = async () => {
    try {
      await apiFetch("/api/public/clarify", {
        method: "POST",
        body: {
          title_en: `Correction Notice — ${ghatId.toUpperCase()}`,
          title_te: `సవరించిన ప్రకటన — ${ghatId.toUpperCase()}`,
          title_hi: `संशोधित सूचना — ${ghatId.toUpperCase()}`,
          message_en: textEn,
          message_te: textTe,
          message_hi: textHi,
          severity: severity === "critical" ? "advisory" : severity,
        },
      });
      await refreshState();
      notify("Correction published and replaced prior public alert", "success");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Correction failed", "error");
    }
  };

  const drafts = state?.pa_drafts || [];
  const broadcasts = state?.pa_broadcasts || [];

  return (
    <div className="max-w-6xl mx-auto px-4 py-5 space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Composer */}
        <div className="lg:col-span-6 ops-card p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="font-serif text-2xl text-ink flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-terracotta" /> Multilingual PA & Signboard Console
            </h1>
            <div className="flex items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => switchRole("announcer")}
                className={`px-3 py-1.5 rounded-[10px] font-semibold border ${
                  session?.username === "announcer"
                    ? "bg-terracotta text-white border-terracotta"
                    : "bg-paper border-sand text-ink"
                }`}
              >
                Approver 1
              </button>
              <button
                type="button"
                onClick={() => switchRole("announcer_2")}
                className={`px-3 py-1.5 rounded-[10px] font-semibold border ${
                  session?.username === "announcer_2"
                    ? "bg-terracotta text-white border-terracotta"
                    : "bg-paper border-sand text-ink"
                }`}
              >
                Approver 2
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <label className="text-stone font-medium">
              Template
              <select
                onChange={(e) => applyTemplate(e.target.value)}
                defaultValue=""
                className="mt-1 w-full bg-paper border border-sand rounded-[10px] px-2.5 py-2 text-ink font-medium"
              >
                <option value="" disabled>
                  Load template...
                </option>
                {templates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-stone font-medium">
              Target Ghat
              <select
                value={ghatId}
                onChange={(e) => setGhatId(e.target.value)}
                className="mt-1 w-full bg-paper border border-sand rounded-[10px] px-2.5 py-2 text-ink font-medium"
              >
                <option value="ghat3">Pushkar Ghat (Ghat 3)</option>
                <option value="ghat4">Gouthami Ghat (Ghat 4)</option>
                <option value="ghat5">Markandeya Ghat (Ghat 5)</option>
              </select>
            </label>
            <label className="text-stone font-medium">
              Severity
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as "normal" | "advisory" | "critical")}
                className="mt-1 w-full bg-paper border border-sand rounded-[10px] px-2.5 py-2 text-ink font-medium"
              >
                <option value="normal">Normal (1 approver)</option>
                <option value="advisory">Advisory (1 approver)</option>
                <option value="critical">Critical (2 distinct approvers)</option>
              </select>
            </label>
          </div>

          {(alarmingHits.length > 0 || wordCount > 25) && (
            <div className="rounded-[10px] p-3 bg-[#FFF7DF] border border-marigold text-xs text-ink space-y-1">
              {alarmingHits.length > 0 && (
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="w-4 h-4 text-terracotta" />
                  Avoid alarming words ({alarmingHits.join(", ")}). Use calm guidance.
                </div>
              )}
              {wordCount > 25 && (
                <div>Word count: {wordCount}/25 words. Keep PA broadcasts under 25 words.</div>
              )}
            </div>
          )}

          {/* Editable te/hi/en + Voice Previews */}
          <div className="space-y-3 text-xs">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="font-semibold text-ink">Telugu (తెలుగు)</span>
                <button
                  type="button"
                  onClick={() => speak(textTe, "te-IN")}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-paper border border-sand text-ink font-semibold hover:bg-sand/70"
                >
                  <Volume2 className="w-3.5 h-3.5 text-terracotta" /> Preview te-IN
                </button>
              </div>
              <textarea
                rows={2}
                value={textTe}
                onChange={(e) => setTextTe(e.target.value)}
                className="w-full bg-paper border border-sand rounded-[10px] p-2.5 text-sm text-ink"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="font-semibold text-ink">Hindi (हिंदी)</span>
                <button
                  type="button"
                  onClick={() => speak(textHi, "hi-IN")}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-paper border border-sand text-ink font-semibold hover:bg-sand/70"
                >
                  <Volume2 className="w-3.5 h-3.5 text-terracotta" /> Preview hi-IN
                </button>
              </div>
              <textarea
                rows={2}
                value={textHi}
                onChange={(e) => setTextHi(e.target.value)}
                className="w-full bg-paper border border-sand rounded-[10px] p-2.5 text-sm text-ink"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="font-semibold text-ink">English ({wordCount} words)</span>
                <button
                  type="button"
                  onClick={() => speak(textEn, "en-IN")}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] bg-paper border border-sand text-ink font-semibold hover:bg-sand/70"
                >
                  <Volume2 className="w-3.5 h-3.5 text-terracotta" /> Preview en-IN
                </button>
              </div>
              <textarea
                rows={2}
                value={textEn}
                onChange={(e) => setTextEn(e.target.value)}
                className="w-full bg-paper border border-sand rounded-[10px] p-2.5 text-sm text-ink"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={createDraft}
              className="flex-1 px-4 py-2.5 rounded-[10px] bg-terracotta text-white font-semibold text-sm hover:opacity-95"
            >
              Save Draft for Approval
            </button>
            <button
              type="button"
              onClick={sendCorrection}
              className="px-4 py-2.5 rounded-[10px] border border-marigold bg-marigold text-ink font-semibold text-sm inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-4 h-4" /> Send Correction
            </button>
          </div>
        </div>

        {/* Drafts Approval Queue & Broadcast History */}
        <div className="lg:col-span-6 space-y-4">
          <div className="ops-card p-4">
            <h2 className="font-serif text-xl text-ink mb-3 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-sage" /> Draft Queue & Two-Approver Rule
            </h2>
            <div className="space-y-2.5 max-h-72 ops-scroll">
              {drafts.map((d) => {
                const reqCount = d.severity === "critical" ? 2 : 1;
                const ready = d.approvals.length >= reqCount;
                return (
                  <div key={d.draft_id} className="ops-subcard p-3 text-xs space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-terracotta uppercase">
                        {d.ghat_id} · {d.severity} ({d.approvals.length}/{reqCount} approvals)
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-sand text-ink font-semibold text-[10px]">{d.status}</span>
                    </div>
                    <div className="text-ink font-medium">{d.text_te}</div>
                    <div className="text-stone">{d.text_en}</div>
                    {d.approvals.length > 0 && (
                      <div className="text-[11px] text-sage font-medium">Approved by: {d.approvals.join(", ")}</div>
                    )}
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => approveDraft(d.draft_id)}
                        className="px-3 py-1.5 rounded-[10px] bg-sage text-white font-semibold inline-flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" /> Approve ({session?.username})
                      </button>
                      <button
                        type="button"
                        disabled={!ready}
                        onClick={() => broadcastDraft(d.draft_id)}
                        className={`px-3 py-1.5 rounded-[10px] font-semibold inline-flex items-center gap-1 ${
                          ready ? "bg-terracotta text-white" : "bg-sand text-stone cursor-not-allowed"
                        }`}
                      >
                        <Send className="w-3.5 h-3.5" /> Broadcast
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="ops-card p-4">
            <h2 className="font-serif text-xl text-ink mb-2">Broadcast Log</h2>
            <div className="space-y-2 max-h-48 ops-scroll text-xs">
              {broadcasts.length === 0 ? (
                <div className="text-stone">No PA broadcasts sent yet.</div>
              ) : (
                broadcasts.map((b) => (
                  <div key={b.broadcast_id} className="ops-subcard p-2.5">
                    <div className="flex justify-between text-[11px] text-terracotta font-semibold">
                      <span>{b.ghat_id.toUpperCase()} · {b.channels.join(", ")}</span>
                      <span className="text-stone">{new Date(b.timestamp).toLocaleTimeString()}</span>
                    </div>
                    <div className="text-ink mt-1 font-medium">{b.text_te}</div>
                    <div className="text-stone">{b.text_en}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
