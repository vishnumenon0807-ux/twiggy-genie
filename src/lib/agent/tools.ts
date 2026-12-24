import { tool, type ToolSet, type UIMessage } from "ai";
import { z } from "zod";
import { isYes } from "@/lib/agent/confirm";
import { priceLimit } from "@/lib/agent/price-limit";
import type { User } from "@/lib/auth";
import { TOOLS, runTool, type ToolResult } from "@/lib/tools";

// The preview the user is answering: the newest one from an EARLIER turn,
// and whether they were already told that its total needs a second yes.
export function pendingPreview(history: UIMessage[]): { id: string; askedTwice: boolean } | null {
  let pending: { id: string; askedTwice: boolean } | null = null;
  for (const part of history.flatMap((m) => m.parts)) {
    if (!("output" in part)) continue;
    const output = part.output as ToolResult | undefined;
    if (part.type === "tool-preview_order" && typeof output?.confirmationId === "string") {
      pending = { id: output.confirmationId, askedTwice: false };
    }
    if (part.type === "tool-place_order" && output?.error === "high_value_needs_confirmation" && pending) {
      pending.askedTwice = true;
    }
  }
  return pending;
}

// Genie's versions of the two ordering tools. MCP clients pass the
// confirmation id themselves. Genie never handles it: in an eval run the
// model copied one letter wrong and the order failed after two yeses.
const FOR_GENIE: Record<string, { description: string; input?: z.ZodObject }> = {
  preview_order: {
    description:
      "Price the current cart. Nothing is ordered yet. The app shows the bill to the user as a card. Tell them the total in one sentence, ask them to confirm, and stop.",
  },
  place_order: {
    description:
      "Place the order in the preview the user has just said yes to. Call it on every yes, whatever the total. Above 2000 rupees it refuses the first time: then ask the user once more, and call it again when they say yes.",
    input: z.object({}),
  },
};

// The same tools the MCP server exposes, wrapped for the AI SDK, plus four
// rules only our own agent can enforce because it knows what a "turn" is:
//  1. A preview made in this turn cannot be placed in this turn. The user
//     has to answer it first, and the answer has to be a clear yes.
//  2. The second yes above ₹2,000 counts only if an earlier turn asked for it.
//  3. A spoken yes does not count: the mic can mishear, and anyone in the
//     room can say it. The user taps the button or types instead.
//  4. An order above a price limit the user typed ("under 150") gets no
//     preview until they accept the higher price.
export function genieTools(user: User, history: UIMessage[]): ToolSet {
  const pending = pendingPreview(history);
  const latest = history.findLast((m) => m.role === "user");
  const spoken = (latest?.metadata as { spoken?: boolean } | undefined)?.spoken === true;
  const saidYes = isYes(latest?.parts.map((p) => (p.type === "text" ? p.text : "")).join(" ") ?? "");
  let previewedThisTurn = false;

  async function run(name: string, args: Record<string, unknown>): Promise<ToolResult> {
    const t = TOOLS.find((x) => x.name === name)!;

    if (name === "preview_order") {
      const result = await runTool(t, user, args);
      if (result.error) return result;

      const limit = priceLimit(history);
      if (limit !== null && Number(result.total) > limit) {
        return {
          error: "over_price_limit",
          total: result.total,
          limit,
          message: `The total is ₹${result.total}, but the user asked to stay under ₹${limit}. Do not show this as an order. Find something within ₹${limit}, or tell them the price of ₹${result.total} and ask if that is ok.`,
        };
      }
      previewedThisTurn = true;
      return { ...result, nextStep: "The app is showing this bill as a card, so do not list it again. Say the total and delivery time in one sentence and ask them to confirm. When they say yes, call place_order." };
    }

    if (name === "place_order") {
      if (previewedThisTurn) {
        return {
          error: "user_has_not_confirmed",
          message: "The user has not seen this preview yet. Show it to them and wait for their reply.",
        };
      }
      if (!pending) return { error: "no_preview", message: "There is no preview to confirm. Call preview_order first." };

      if (!saidYes) {
        return {
          error: "user_has_not_confirmed",
          message:
            "Not ordered. The user's last message is not a clear yes. If they want to see the order, call preview_order and show it. Otherwise answer them, then ask them to confirm.",
        };
      }

      if (spoken) {
        return {
          error: "spoken_yes_not_enough",
          message: "Not ordered yet. For safety a spoken yes cannot place an order. Ask the user to tap the confirm button.",
        };
      }

      const result = await runTool(t, user, { confirmationId: pending.id, confirmHighValue: pending.askedTwice });
      if (result.error === "high_value_needs_confirmation") {
        return { ...result, message: `Not ordered yet. Tell the user the total is ₹${result.total} and ask them to confirm once more.` };
      }
      return result;
    }

    const result = await runTool(t, user, args);
    if (name === "search_restaurants" && Array.isArray(result.results)) {
      // Each restaurant also carries its fastest time and its lowest price.
      // Genie read those out for other dishes, so it only gets each dish's own.
      const results = (result.results as Record<string, unknown>[]).map((r) => {
        const copy = { ...r };
        delete copy.etaMinutes;
        delete copy.cheapestPrice;
        return copy;
      });
      return { ...result, results };
    }
    return result;
  }

  return Object.fromEntries(
    TOOLS.map((t) => [
      t.name,
      tool({
        description: FOR_GENIE[t.name]?.description ?? t.description,
        inputSchema: FOR_GENIE[t.name]?.input ?? t.input,
        execute: (args) => run(t.name, args as Record<string, unknown>),
      }),
    ])
  );
}