// Only a clear yes places an order
import type { UIMessage } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";

const placeOrder = vi.hoisted(() => vi.fn(async () => ({ orderId: "1" })));
vi.mock("@/db", () => ({ db: {} }));
vi.mock("@/lib/services/orders", async (original) => ({ ...(await original<object>()), placeOrder }));

import { isYes } from "@/lib/agent/confirm";
import { genieTools } from "@/lib/agent/tools";
import type { User } from "@/lib/auth";

const preview = { type: "tool-preview_order", toolCallId: "1", state: "output-available", input: {}, output: { confirmationId: "cf_1" } };

function placeAfter(text: string) {
  const history = [
    { id: "1", role: "user", parts: [{ type: "text", text: "a dosa" }] },
    { id: "2", role: "assistant", parts: [preview] },
    { id: "3", role: "user", parts: [{ type: "text", text }] },
  ] as UIMessage[];
  const options = { toolCallId: "2", messages: [], context: {} } as never;
  return genieTools({} as User, history).place_order.execute!({}, options);
}

beforeEach(() => placeOrder.mockClear());

describe("a clear yes", () => {
  it.each(["Yes", "Yes, I am sure.", "ok", "go ahead", "place the order", "haan kar do", "हाँ", "ठीक है", "👍"])("%s", (text) => {
    expect(isYes(text)).toBe(true);
  });
});

describe("not a yes", () => {
  it.each([
    "Checkout",
    "Review my order",
    "show me the total",
    "how long will it take?",
    "ok, but add a coke",
    "yes but change it to two",
    "no",
    "don't place it",
    "nahi",
    "make it two",
    "You choose whichever fits best",
  ])("%s", (text) => {
    expect(isYes(text)).toBe(false);
  });
});

it("Review order never places an order, even if the model tries", async () => {
  expect(await placeAfter("Checkout")).toMatchObject({ error: "user_has_not_confirmed" });
  expect(placeOrder).not.toHaveBeenCalled();
});

it("a yes still does", async () => {
  await placeAfter("Yes");
  expect(placeOrder).toHaveBeenCalledOnce();
});