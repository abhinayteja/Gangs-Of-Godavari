import { NextRequest, NextResponse } from "next/server";
import { getSituationSummary, getTrafficUpdates } from "@/lib/iccc/store";

export const dynamic = "force-dynamic";

const TOW_WATCHLIST = new Map<string, { zone: string; reason: string; fine_inr: number }>([
  [
    "AP39GH1234",
    {
      zone: "Kotilingala Buffer Zone (No-Parking)",
      reason: "Crane tow dispatched from ICCC Traffic Grid — move within 10 mins",
      fine_inr: 1000,
    },
  ],
  [
    "TS09AB4321",
    {
      zone: "Pushkar Ghat VIP Corridor",
      reason: "Blocking E-Bus Loop-1 lane — warning issued by Traffic Police API",
      fine_inr: 500,
    },
  ],
]);

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const plateRaw = searchParams.get("plate");
  const traffic = getTrafficUpdates();
  const summary = getSituationSummary();

  let vehicleStatus: {
    plate: string;
    tow_warning: boolean;
    message: string;
    zone?: string;
  } | null = null;

  if (plateRaw) {
    const plate = plateRaw.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
    const match = TOW_WATCHLIST.get(plate);
    if (match) {
      vehicleStatus = {
        plate,
        tow_warning: true,
        zone: match.zone,
        message: `${match.reason} (Spot fine ₹${match.fine_inr})`,
      };
    } else if (plate.endsWith("99")) {
      vehicleStatus = {
        plate,
        tow_warning: true,
        zone: "Godavari Bridge Approach",
        message: "Temporary no-halt zone alert — proceed to Kambala Cheruvu Lot.",
      };
    } else {
      vehicleStatus = {
        plate,
        tow_warning: false,
        message: "Clear — No tow warning or violation logged by ICCC Traffic Cameras.",
      };
    }
  }

  return NextResponse.json({
    traffic_updates: traffic,
    vehicle_status: vehicleStatus,
    last_synced_at: summary.last_synced_at,
  });
}
