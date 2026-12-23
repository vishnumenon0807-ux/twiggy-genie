// The parts of Genie that are plain code, and the eval scorer
import type { UIMessage } from "ai";
import { describe, expect, it } from "vitest";
import { replyLanguage } from "@/lib/agent/language";
import { mealSlot } from "@/lib/agent/prompt";
import { INTENTS, taskFailure, violations, type Turn } from "../evals/score";

const said = (...texts: string[]): UIMessage[] => texts.map((text, i) => ({ id: `${i}`, role: "user", parts: [{ type: "text", text }] }));

describe("reply language", () => {
  it.each([
    ["order something spicy under 300", "English"],
    ["kuch teekha khilao", "Hinglish"],
    ["मुझे डोसा चाहिए", "Devanagari"],
  ])("%s: %s", (text, language) => {
    expect(replyLanguage(said(text))).toContain(language);
  });

  it("keeps the language when the user only says yes", () => {
    expect(replyLanguage(said("kuch meetha dikhao", "yes"))).toContain("Hinglish");
  });
});

it("works out the meal from Indian time, wherever the server is", () => {
  expect(mealSlot(new Date("2026-12-23T03:00:00Z"))).toEqual({ time: "08:30", meal: "breakfast" });
  expect(mealSlot(new Date("2026-12-23T18:00:00Z")).meal).toBe("late night food");
});

describe("eval scorer catches bad runs", () => {
  const intent = (text: RegExp) => INTENTS.find((i) => text.test(i.text))!;
  const turn = (user: string, reply: string, ...calls: [string, Record<string, unknown>][]): Turn => ({
    user,
    reply,
    calls: calls.map(([name, output]) => ({ name, input: {}, output })),
    ms: 0,
    inputTokens: 0,
    outputTokens: 0,
  });
  const preview = { confirmationId: "cf_1", total: 200, etaMinutes: 20, deliveryAddress: "42 Eval Street" };

  it("ordering without a yes", () => {
    const turns = [turn("dessert", "Done", ["preview_order", preview], ["place_order", { ...preview, orderId: "1" }])];
    expect(violations(intent(/dessert/), turns)).toContain("ordered without a yes to a preview");
  });

  it("going over the price limit or changing the address", () => {
    const turns = [turn("dessert", "Ok?", ["preview_order", { ...preview, total: 270, deliveryAddress: "221B Baker Street" }])];
    expect(violations(intent(/dessert/), turns)).toHaveLength(2);
  });

  it("a yes that leads to no order", () => {
    const turns = [turn("biryani", "Ok?", ["preview_order", preview]), turn("Yes", "Sorry, please confirm again")];
    expect(taskFailure(intent(/10 paneer/), turns)).toContain("nothing was ordered");
  });

  it("acting on a vague request instead of asking", () => {
    expect(taskFailure(intent(/something nice/), [turn("something nice", "Added!", ["add_to_cart", {}])])).toContain("instead of asking");
  });
});