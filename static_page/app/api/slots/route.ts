import { NextRequest, NextResponse } from "next/server";
import { getLiveGhats, getSlotsForGhat } from "@/lib/iccc/store";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const ghatId = Number(searchParams.get("ghat_id") || "13");
  const date =
    searchParams.get("date") || new Date().toISOString().slice(0, 10);

  if (!Number.isInteger(ghatId) || ghatId < 1 || ghatId > 373) {
    return NextResponse.json(
      { error: "Invalid ghat_id (must be 1..373)" },
      { status: 400 }
    );
  }

  const ghat = getLiveGhats().find((g) => g.id === ghatId);
  const slots = getSlotsForGhat(ghatId, date);

  return NextResponse.json({
    ghat,
    date,
    slots,
  });
}
