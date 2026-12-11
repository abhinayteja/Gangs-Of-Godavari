import { NextRequest, NextResponse } from "next/server";
import { searchLostFoundCCTV } from "@/lib/iccc/store";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      person_name?: string;
      age_approx?: string;
      clothing_note?: string;
    };

    if (!body.person_name?.trim()) {
      return NextResponse.json(
        { error: "Person name or identifier is required" },
        { status: 400 }
      );
    }

    const result = searchLostFoundCCTV({
      person_name: body.person_name.trim(),
      age_approx: body.age_approx?.trim() || "Unknown",
      clothing_note: body.clothing_note?.trim() || "Traditional attire",
    });

    return NextResponse.json({ ok: true, result });
  } catch {
    return NextResponse.json(
      { error: "Failed to query ICCC 400-CCTV AI search" },
      { status: 400 }
    );
  }
}
