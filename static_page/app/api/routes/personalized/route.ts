import { NextRequest, NextResponse } from "next/server";
import { computePersonalizedRoutes, getParkingLots } from "@/lib/iccc/store";
import type { RouteNeed } from "@/lib/iccc/types";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      from_lat?: number;
      from_lng?: number;
      from_parking_id?: number;
      from_label?: string;
      to_ghat_id?: number;
      need?: RouteNeed;
    };

    const parkingLots = getParkingLots();
    const lot = body.from_parking_id
      ? parkingLots.find((p) => p.id === Number(body.from_parking_id))
      : null;

    const fromLat = lot?.lat ?? Number(body.from_lat ?? 17.0112);
    const fromLng = lot?.lng ?? Number(body.from_lng ?? 81.7345);
    const fromLabel =
      lot?.name ?? body.from_label ?? "Kovvuru Bridge West Parking";

    const toGhatId = Number(body.to_ghat_id ?? 13);
    const need: RouteNeed = body.need ?? "normal";

    const result = computePersonalizedRoutes({
      fromLat,
      fromLng,
      fromLabel,
      toGhatId,
      need,
    });

    return NextResponse.json({
      ok: true,
      from: { lat: fromLat, lng: fromLng, label: fromLabel },
      ...result,
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to calculate personalized routes" },
      { status: 400 }
    );
  }
}
