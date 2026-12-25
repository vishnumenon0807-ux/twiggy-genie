import { createUIMessageStreamResponse, toUIMessageStream, type UIMessage } from "ai";
import { getUserFromRequest } from "@/lib/auth";
import { MAX_HISTORY, runGenie } from "@/lib/agent/genie";
import { chatRefusal } from "@/lib/chat-limit";

export const maxDuration = 60; // seconds; one reply can need several model calls

// POST /api/chat {"messages": UIMessage[]}: streams Genie's reply and tool calls.
// Stateless: the browser sends the conversation, the cart and orders are in the DB.
export async function POST(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { messages?: UIMessage[] } | null;
  const messages = body?.messages;
  if (!Array.isArray(messages) || messages.length === 0 || !messages.every((m) => Array.isArray(m?.parts))) {
    return Response.json({ error: "invalid_request", message: "Send a non-empty messages array" }, { status: 400 });
  }

  // Plain text, because the chat shows this sentence to the user as it is
  const refusal = await chatRefusal(user.id, messages.slice(-MAX_HISTORY));
  if (refusal) return new Response(refusal, { status: 429 });

  const result = await runGenie(user, messages);

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      // Token use for this reply, so the eval script can work out the cost
      messageMetadata: ({ part }) =>
        part.type === "finish"
          ? { inputTokens: part.totalUsage.inputTokens, outputTokens: part.totalUsage.outputTokens }
          : undefined,
      onError: (err) => {
        console.error("genie error", err); // full detail in the Vercel logs only
        const text = err instanceof Error ? err.message : String(err);
        return /quota|rate limit|429|exhausted|high demand|credits/i.test(text)
          ? "Genie is getting too many requests right now. Please try again in a minute."
          : "Something went wrong. Please try again.";
      },
    }),
  });
}