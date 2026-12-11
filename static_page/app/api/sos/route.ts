import { NextRequest, NextResponse } from "next/server";
import { dispatchSOSAlert, getStore } from "@/lib/iccc/store";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ alerts: getStore().sosAlerts.slice(0, 10) });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      user_phone?: string;
      lat?: number;
      lng?: number;
    };

    const alert = dispatchSOSAlert({
      user_phone: body.user_phone || "+91-PILGRIM-SOS",
      lat: Number(body.lat ?? 17.0021),
      lng: Number(body.lng ?? 81.7712),
    });

    return NextResponse.json({ ok: true, alert }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Unable to dispatch SOS" },
      { status: 400 }
    );
  }
}
