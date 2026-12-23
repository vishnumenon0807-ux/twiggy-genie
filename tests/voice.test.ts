// A spoken yes must never place an order: the mic can mishear, and anyone
// in the room can say it. The user has to tap the button or type.
import type { UIMessage } from "ai";
import { expect, it, vi } from "vitest";

const placeOrder = vi.hoisted(() => vi.fn(async () => ({ orderId: "1" })));
vi.mock("@/db", () => ({ db: {} }));
vi.mock("@/lib/services/orders", async (original) => ({ ...(await original<object>()), placeOrder }));

import { genieTools } from "@/lib/agent/tools";
import type { User } from "@/lib/auth";

const preview = { type: "tool-preview_order", toolCallId: "1", state: "output-available", input: {}, output: { confirmationId: "cf_1" } };

function answerYes(spoken: boolean) {
  const history = [
    { id: "1", role: "user", parts: [{ type: "text", text: "a dosa" }], metadata: { spoken: true } },
    { id: "2", role: "assistant", parts: [preview] },
    { id: "3", role: "user", parts: [{ type: "text", text: "Yes" }], metadata: spoken ? { spoken: true } : undefined },
  ] as UIMessage[];
  const options = { toolCallId: "2", messages: [], context: {} } as never;
  return genieTools({} as User, history).place_order.execute!({}, options);
}

it("refuses a spoken yes", async () => {
  expect(await answerYes(true)).toMatchObject({ error: "spoken_yes_not_enough" });
  expect(placeOrder).not.toHaveBeenCalled();
});

it("accepts the same yes when it is tapped or typed", async () => {
  await answerYes(false);
  expect(placeOrder).toHaveBeenCalledWith(expect.anything(), "cf_1", false);
});