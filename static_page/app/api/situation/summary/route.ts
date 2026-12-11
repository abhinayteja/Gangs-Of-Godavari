import { NextResponse } from "next/server";
import { getSituationSummary } from "@/lib/iccc/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const summary = getSituationSummary();
  return NextResponse.json(summary, {
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
