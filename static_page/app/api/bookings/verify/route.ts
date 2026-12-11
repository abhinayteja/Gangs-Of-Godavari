import { NextRequest, NextResponse } from "next/server";
import { verifyQRToken } from "@/lib/security/crypto";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { qr_code?: string };
    if (!body.qr_code) {
      return NextResponse.json(
        { valid: false, reason: "QR token is required" },
        { status: 400 }
      );
    }
    const result = verifyQRToken(body.qr_code);
    return NextResponse.json(result, { status: result.valid ? 200 : 422 });
  } catch {
    return NextResponse.json(
      { valid: false, reason: "Invalid request payload" },
      { status: 400 }
    );
  }
}
