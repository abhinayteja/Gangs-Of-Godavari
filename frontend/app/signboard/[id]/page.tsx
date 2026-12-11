"use client";

import React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ArrowRight, ArrowUp } from "lucide-react";
import { useDrishti } from "@/components/AppContext";

export default function SignboardPage() {
  const params = useParams<{ id: string }>();
  const sbId = params?.id || "ghat3";
  const { state } = useDrishti();

  const sb = state?.signboards?.[sbId] || state?.signboards?.["ghat3"];
  const isDivert = sb?.status === "DIVERT";

  return (
    <div className="min-h-[calc(100dvh-36px)] bg-paper text-ink flex flex-col justify-between p-6 sm:p-10">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-sand pb-4">
        <div>
          <div className="text-xs uppercase tracking-wider text-stone font-semibold">
            DRISHTI Variable Message Signboard · {sbId.toUpperCase()}
          </div>
          <h1 className="font-serif text-3xl text-ink">{sb?.location || "Pushkar Ghat Gate 3A"}</h1>
        </div>

        <div className="flex items-center gap-2">
          {["ghat3", "ghat4", "ghat5"].map((id) => (
            <Link
              key={id}
              href={`/signboard/${id}`}
              className={`px-3.5 py-2 rounded-[10px] text-xs font-semibold uppercase border ${
                id === sbId ? "bg-terracotta text-white border-terracotta" : "bg-white border-sand text-ink"
              }`}
            >
              {id}
            </Link>
          ))}
          <Link
            href="/"
            className="px-3.5 py-2 rounded-[10px] text-xs font-semibold border border-sand bg-white text-ink inline-flex items-center gap-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Command
          </Link>
        </div>
      </div>

      {/* Main High-Contrast Signboard Content */}
      <div className="my-auto py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Direction Arrow + Distance */}
        <div
          className={`lg:col-span-4 rounded-[12px] p-8 flex flex-col items-center justify-center border shadow-card ${
            isDivert
              ? "bg-marigold border-[#D99B00] text-ink"
              : "bg-sage border-sage text-white"
          }`}
        >
          {sb?.direction === "EAST" ? (
            <ArrowRight className="w-32 h-32 sm:w-44 sm:h-44 stroke-[2.5]" />
          ) : (
            <ArrowUp className="w-32 h-32 sm:w-44 sm:h-44 stroke-[2.5]" />
          )}
          <div className="text-4xl sm:text-6xl font-bold tabular-nums mt-2">{sb?.distance_m ?? 300} m</div>
          <div className="text-lg sm:text-xl font-semibold uppercase tracking-wider mt-1">
            {sb?.direction || "NORTH"}
          </div>
        </div>

        {/* Large Multilingual Guidance */}
        <div className="lg:col-span-8 space-y-4">
          <div className="ops-card p-6">
            <div className="text-xs font-semibold uppercase tracking-wider text-terracotta mb-2">తెలుగు (TELUGU)</div>
            <div className="text-3xl sm:text-5xl font-bold text-ink leading-tight">
              {sb?.text_te || "ఘాట్ 3 తెరిచి ఉంది - సురక్షితంగా స్నానానికి వెళ్లండి"}
            </div>
          </div>

          <div className="ops-card p-6">
            <div className="text-xs font-semibold uppercase tracking-wider text-stone mb-2">हिंदी (HINDI)</div>
            <div className="text-2xl sm:text-4xl font-bold text-ink leading-tight">
              {sb?.text_hi || "घाट 3 खुला है - सुरक्षित रूप से स्नान के लिए आगे बढ़ें"}
            </div>
          </div>

          <div className="ops-card p-6">
            <div className="text-xs font-semibold uppercase tracking-wider text-sage mb-2">ENGLISH</div>
            <div className="text-2xl sm:text-4xl font-semibold text-sage leading-tight">
              {sb?.text_en || "Ghat 3 Open - Proceed Safely to Snan"}
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-between text-xs text-stone border-t border-sand pt-3">
        <span>STATUS: {sb?.status || "NORMAL"} · DEMO DATA — SIMULATION ONLY</span>
        <span>Updated: {sb?.updated_at ? new Date(sb.updated_at).toLocaleTimeString() : "Live"}</span>
      </div>
    </div>
  );
}
