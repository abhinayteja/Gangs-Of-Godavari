import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  applyControlPanelPush,
  syncWithCentralCommand,
  type MainPanelPushPayload,
} from "@/lib/iccc/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const result = await syncWithCentralCommand();
  return NextResponse.json({ ok: true, ...result });
}

export async function POST(request: NextRequest) {
  const raw = await request.text();
  if (raw && raw.trim().startsWith("{")) {
    const sig = request.headers.get("x-signature");
    const secret = process.env.HMAC_SECRET || "godavari-2027-hmac";
    if (sig) {
      const expected = crypto.createHmac("sha256", secret).update(raw).digest("hex");
      const provided = sig.replace(/^sha256=/, "").trim();
      if (
        provided.length !== expected.length ||
        !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(provided))
      ) {
        return NextResponse.json({ error: "Invalid X-Signature" }, { status: 403 });
      }
    }
    const payload = JSON.parse(raw) as MainPanelPushPayload;
    const pushed = applyControlPanelPush(payload);
    return NextResponse.json({ ok: true, mode: "PUSH", ...pushed });
  }

  const result = await syncWithCentralCommand();
  return NextResponse.json({ ok: true, mode: "PULL", ...result });
}
