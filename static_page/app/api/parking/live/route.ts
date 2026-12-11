import { NextResponse } from "next/server";
import { getEBuses, getParkingLots, getSituationSummary } from "@/lib/iccc/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const parking = getParkingLots();
  const buses = getEBuses();
  const summary = getSituationSummary();

  // Suggest least-crowded GREEN parking lot if any major lot is ORANGE/RED
  const recommendedLot =
    [...parking].sort((a, b) => a.occupancy_pct - b.occupancy_pct)[0] ?? null;

  return NextResponse.json({
    parking_lots: parking,
    recommended_lot: recommendedLot,
    ebuses_total: buses.length,
    ebuses: buses.slice(0, 40), // Fleet sample for map pins + live ETA table
    last_synced_at: summary.last_synced_at,
  });
}
