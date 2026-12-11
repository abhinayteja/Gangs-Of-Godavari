"use client";

import React from "react";
import { Bus, Megaphone, Send, ShieldCheck } from "lucide-react";
import { useDrishti } from "./AppContext";

export default function OrderCards() {
  const { state, lang } = useDrishti();
  const orders = state?.engine?.orders || [];

  const iconFor = (kind: string) => {
    if (kind === "officer") return <ShieldCheck className="w-4 h-4 text-sage" />;
    if (kind === "pa_signboard") return <Megaphone className="w-4 h-4 text-terracotta" />;
    return <Bus className="w-4 h-4 text-marigold" />;
  };

  return (
    <div className="ops-card p-4">
      <div className="flex items-center gap-2 mb-3">
        <Send className="w-4 h-4 text-terracotta" />
        <h3 className="font-serif text-xl text-ink">Parallel Dispatch Orders (3 Channels)</h3>
      </div>

      {orders.length === 0 ? (
        <div className="text-xs text-stone py-3">
          No active orders dispatched yet. Orders appear after human approval.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {orders.map((ord) => {
            const text =
              lang === "te" && ord.instruction_te
                ? ord.instruction_te
                : lang === "hi" && ord.instruction_hi
                ? ord.instruction_hi
                : ord.instruction;
            return (
              <div key={ord.order_id} className="ops-subcard p-3 flex flex-col justify-between gap-2.5">
                <div>
                  <div className="flex items-center justify-between gap-1 text-[11px] uppercase font-semibold text-terracotta">
                    <span className="inline-flex items-center gap-1.5">
                      {iconFor(ord.kind)} {ord.kind.replace("_", " + ")}
                    </span>
                    <span className="text-[10px] text-stone">{ord.target}</span>
                  </div>
                  <p className="text-xs text-ink mt-1.5 font-medium leading-relaxed">{text}</p>
                </div>

                <div className="flex flex-wrap gap-1 pt-2 border-t border-sand text-[10px] font-semibold">
                  <span className={`px-2 py-0.5 rounded-full ${ord.sent ? "bg-sage text-white" : "bg-sand text-stone"}`}>
                    SENT
                  </span>
                  <span className={`px-2 py-0.5 rounded-full ${ord.delivered ? "bg-sage text-white" : "bg-sand text-stone"}`}>
                    DELIVERED
                  </span>
                  {ord.kind === "officer" && (
                    <>
                      <span className={`px-2 py-0.5 rounded-full ${ord.acked ? "bg-sage text-white" : "bg-marigold text-ink"}`}>
                        {ord.acked ? "ACKED" : "AWAIT ACK"}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full ${ord.confirmed ? "bg-sage text-white" : "bg-sand text-stone"}`}>
                        {ord.confirmed ? "CONFIRMED" : "PENDING"}
                      </span>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
