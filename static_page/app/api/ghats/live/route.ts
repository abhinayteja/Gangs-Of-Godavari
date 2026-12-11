import { NextRequest, NextResponse } from "next/server";
import { getLiveGhats, getSituationSummary, getStore, syncWithCentralCommand } from "@/lib/iccc/store";

export const dynamic = "force-dynamic";

const STATUS_RANK = { GREEN: 0, YELLOW: 1, ORANGE: 2, RED: 3 } as const;

export async function GET(request: NextRequest) {
  if (!getStore().hasControlPanelSync) {
    await syncWithCentralCommand();
  }
  const { searchParams } = new URL(request.url);
  const statusFilter = searchParams.get("status")?.toUpperCase();
  const wheelchairOnly = searchParams.get("wheelchair") === "true";
  const search = searchParams.get("search")?.trim().toLowerCase();
  const sort = searchParams.get("sort") || "green_first";
  const limitParam = Number(searchParams.get("limit") || "373");

  let ghats = [...getLiveGhats()];

  if (statusFilter && ["GREEN", "YELLOW", "ORANGE", "RED"].includes(statusFilter)) {
    ghats = ghats.filter((g) => g.status === statusFilter);
  }
  if (wheelchairOnly) {
    ghats = ghats.filter((g) => g.wheelchair_accessible);
  }
  if (search) {
    ghats = ghats.filter(
      (g) =>
        g.name.toLowerCase().includes(search) ||
        g.sector.toLowerCase().includes(search) ||
        String(g.id) === search
    );
  }

  if (sort === "green_first") {
    ghats.sort((a, b) => {
      if (a.is_closed !== b.is_closed) return a.is_closed ? 1 : -1;
      const rankDiff = STATUS_RANK[a.status] - STATUS_RANK[b.status];
      if (rankDiff !== 0) return rankDiff;
      return a.occupancy_pct - b.occupancy_pct || a.id - b.id;
    });
  } else if (sort === "id") {
    ghats.sort((a, b) => a.id - b.id);
  }

  const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(373, limitParam) : 373;
  const summary = getSituationSummary();

  return NextResponse.json(
    {
      summary,
      count: ghats.length,
      ghats: ghats.slice(0, limit),
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
