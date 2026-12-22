import { NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth";
import { errorResponse } from "@/lib/errors";
import { isFinished } from "@/lib/order-status";
import { trackOrder } from "@/lib/services/orders";

export const maxDuration = 60; // seconds

const CHECK_EVERY_MS = 3000;
const STREAM_FOR_MS = 50_000; // end before Vercel cuts us off; the browser reconnects by itself

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// GET /api/orders/<order id>/events: server-sent events. Sends the order
// once at the start, then again each time its status changes.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await params;

  let order: Awaited<ReturnType<typeof trackOrder>>;
  try {
    order = await trackOrder(user, id); // only the user's own order, else 404
  } catch (err) {
    return errorResponse(err);
  }

  const encoder = new TextEncoder();
  let closed = false;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (text: string) => controller.enqueue(encoder.encode(text));
      const endAt = Date.now() + STREAM_FOR_MS;
      let lastStatus = "";
      try {
        send("retry: 1000\n\n"); // reconnect one second after the stream ends
        while (!closed) {
          if (order.status !== lastStatus) {
            send(`data: ${JSON.stringify(order)}\n\n`);
            lastStatus = order.status;
          } else {
            send(": no change\n\n"); // a comment, keeps the connection open
          }
          if (isFinished(order.status) || Date.now() > endAt) break;
          await wait(CHECK_EVERY_MS);
          if (!closed) order = await trackOrder(user, id);
        }
      } catch (err) {
        if (!closed) console.error("order events failed", err);
      }
      if (!closed) controller.close();
    },
    cancel() {
      closed = true; // the browser left
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform" },
  });
}