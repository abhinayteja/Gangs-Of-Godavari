import { getSituationSummary, subscribeStore } from "@/lib/iccc/store";

export const dynamic = "force-dynamic";

/**
 * Realtime Server-Sent Events stream for instant <1s Central Command broadcasts
 * across all connected VIP Portal clients (mirrors Supabase Realtime channel).
 */
export async function GET() {
  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream({
    start(controller) {
      const sendUpdate = () => {
        try {
          const summary = getSituationSummary();
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ type: "ICCC_PULSE", summary })}\n\n`)
          );
        } catch {
          // stream closed
        }
      };

      sendUpdate();
      unsubscribe = subscribeStore(sendUpdate);
      heartbeat = setInterval(sendUpdate, 10_000);
    },
    cancel() {
      if (unsubscribe) unsubscribe();
      if (heartbeat) clearInterval(heartbeat);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
