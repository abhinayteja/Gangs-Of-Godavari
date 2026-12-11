import React from "react";
import { STATUS_COLORS } from "@/lib/iccc/constants";
import type { CrowdStatus } from "@/lib/iccc/types";

interface StatusBadgeProps {
  status: CrowdStatus;
  pct?: number;
  closed?: boolean;
}

export function StatusBadge({ status, pct, closed }: StatusBadgeProps) {
  if (closed) {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded border px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide"
        style={{
          backgroundColor: "#F2E3E3",
          borderColor: "#8B3A3A",
          color: "#642424",
        }}
      >
        <span
          aria-hidden="true"
          className="h-2 w-2 rounded-full"
          style={{ backgroundColor: "#8B3A3A" }}
        />
        CLOSED BY ICCC
      </span>
    );
  }

  const palette = STATUS_COLORS[status];
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded border px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide"
      style={{
        backgroundColor: palette.bg,
        borderColor: palette.border,
        color: palette.text,
      }}
    >
      <span
        aria-hidden="true"
        className="h-2 w-2 rounded-full"
        style={{ backgroundColor: palette.hex }}
      />
      <span>{status}</span>
      {typeof pct === "number" && <span>• {pct}%</span>}
    </span>
  );
}
