import { NextRequest, NextResponse } from "next/server";
import { adminUpdateGhat } from "@/lib/iccc/store";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      pin?: string;
      ghat_id?: number;
      is_closed?: boolean;
      occupancy_pct?: number;
      vip_capacity?: number;
    };

    const expectedPin = process.env.ADMIN_COMMAND_PIN || "1947";
    if (body.pin !== expectedPin) {
      return NextResponse.json(
        { error: "Invalid Central Command PIN" },
        { status: 401 }
      );
    }

    const updated = adminUpdateGhat({
      ghat_id: Number(body.ghat_id),
      is_closed: body.is_closed,
      occupancy_pct: body.occupancy_pct,
      vip_capacity: body.vip_capacity,
    });

    if (!updated) {
      return NextResponse.json({ error: "Ghat not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, ghat: updated });
  } catch {
    return NextResponse.json(
      { error: "Failed to apply ICCC override" },
      { status: 400 }
    );
  }
}
