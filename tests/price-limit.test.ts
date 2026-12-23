// A price limit typed in the chat is enforced in code
import type { UIMessage } from "ai";
import { describe, expect, it, vi } from "vitest";

const previewOrder = vi.hoisted(() => vi.fn(async () => ({ confirmationId: "cf_1", total: 184 })));
vi.mock("@/db", () => ({ db: {} }));
vi.mock("@/lib/services/orders", async (original) => ({ ...(await original<object>()), previewOrder }));

import { priceLimit } from "@/lib/agent/price-limit";
import { genieTools } from "@/lib/agent/tools";
import type { User } from "@/lib/auth";

// Messages take turns: user, Genie, user, ...
const chat = (...texts: string[]) =>
  texts.map((text, i) => ({ id: `${i}`, role: i % 2 ? "assistant" : "user", parts: [{ type: "text", text }] })) as UIMessage[];

describe("reading the limit", () => {
  it.each([
    ["a dessert under 150", 150],
    ["dinner for two below ₹1,200 please", 1200],
    ["something for less than Rs. 200", 200],
    ["kuch meetha 150 se kam", 150],
    ["300 रुपये से कम में कुछ", 300],
    ["order something spicy under 300 that arrives in 30 minutes", 300],
    ["biryani within 40 minutes", null],
    ["two dosas under 200 each", null],
    ["order 10 paneer biryanis", null],
  ])("%s", (text, limit) => {
    expect(priceLimit(chat(text))).toBe(limit);
  });

  it("stays until the user changes it", () => {
    expect(priceLimit(chat("a dessert under 150", "Nothing fits.", "You choose whichever fits best"))).toBe(150);
    expect(priceLimit(chat("a dessert under 150", "Nothing fits.", "ok, up to 250"))).toBe(250);
    expect(priceLimit(chat("a dessert under 150", "Nothing fits.", "price doesn't matter"))).toBeNull();
  });

  it("goes up only to a price the user was shown and said yes to", () => {
    expect(priceLimit(chat("a dessert under 150", "The cheapest is ₹184. Is that ok?", "Yes"))).toBe(184);
    expect(priceLimit(chat("a dessert under 150", "The cheapest is ₹184. Is that ok?", "You choose"))).toBe(150);
  });

  it("is forgotten once an order is placed", () => {
    const history = chat("a dessert under 150", "Done", "now a biryani");
    history[1].parts.push({ type: "tool-place_order", toolCallId: "1", state: "output-available", input: {}, output: { orderId: "1" } } as never);
    expect(priceLimit(history)).toBeNull();
  });
});

describe("previewing over the limit", () => {
  const preview = (history: UIMessage[]) => {
    const options = { toolCallId: "1", messages: [], context: {} } as never;
    return genieTools({} as User, history).preview_order.execute!({}, options);
  };

  it("gives no confirmation id, so it cannot be ordered", async () => {
    const result = await preview(chat("a dessert under 150", "Nothing fits.", "You choose"));
    expect(result).toMatchObject({ error: "over_price_limit", total: 184, limit: 150 });
    expect(result).not.toHaveProperty("confirmationId");
  });

  it("works once the user accepts the price", async () => {
    expect(await preview(chat("a dessert under 150", "It is ₹184, over your limit. Ok?", "Yes"))).toHaveProperty("confirmationId");
  });
});