// Genie's loop with a pretend model: no Gemini, no network
import { StreamProviderError, simulateReadableStream, type UIMessage } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { expect, it, vi } from "vitest";

vi.mock("@/db", () => import("./db"));

import { runGenie } from "@/lib/agent/genie";
import { createUser, findUserByEmail } from "@/lib/services/users";

type Chunk = Awaited<ReturnType<MockLanguageModelV4["doStream"]>>["stream"] extends ReadableStream<infer T> ? T : never;

const usage = { inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 1, text: 1, reasoning: 0 } };
const end = (unified: "stop" | "tool-calls"): Chunk => ({ type: "finish", finishReason: { unified, raw: undefined }, usage });
const says = (delta: string): Chunk[] => [{ type: "text-start", id: "1" }, { type: "text-delta", id: "1", delta }, { type: "text-end", id: "1" }, end("stop")];
const calls = (toolName: string, input: object): Chunk[] => [{ type: "tool-call", toolCallId: "c1", toolName, input: JSON.stringify(input) }, end("tool-calls")];
// What Gemini did in the 25 December eval run: it started to answer, then stopped
const overloaded: Chunk[] = [
  { type: "reasoning-start", id: "r" },
  { type: "reasoning-delta", id: "r", delta: "Hmm" },
  { type: "error", error: new StreamProviderError({ message: "This model is currently experiencing high demand.", statusCode: 503, isRetryable: true }) },
];

// Each item is what the model streams on its next call
async function chat(email: string, ...answers: Chunk[][]) {
  const user = await createUser({ email, passwordHash: "x", name: "Test", city: "Bengaluru", diet: "veg", allergens: [], budget: 500 });
  const model = new MockLanguageModelV4({
    doStream: async () => ({ stream: simulateReadableStream({ chunks: [{ type: "stream-start", warnings: [] } as Chunk, ...answers.shift()!] }) }),
  });
  const messages: UIMessage[] = [{ id: "1", role: "user", parts: [{ type: "text", text: "I am allergic to soy" }] }];
  const result = await runGenie(user, messages, model);
  const errors: unknown[] = [];
  const tools: string[] = [];
  for await (const part of result.stream) {
    if (part.type === "error" || part.type === "tool-error") errors.push(part.error);
    if (part.type === "tool-result") tools.push(part.toolName);
  }
  return { errors, tools, text: await result.text, modelCalls: model.doStreamCalls.length, saved: (await findUserByEmail(email))!.allergens };
}

it("tries again when Gemini stops in the middle of a reply, without repeating finished tools", async () => {
  const run = await chat("busy@test.dev", calls("add_allergy", { allergens: ["soy"] }), overloaded, says("Saved."));
  expect(run).toEqual({ errors: [], tools: ["add_allergy"], text: "Saved.", modelCalls: 3, saved: ["soy"] });
}, 20_000);

it.each(["add_allergies", "add_allergens"])("saves the allergy when the model calls %s", async (name) => {
  const run = await chat(`${name}@test.dev`, calls(name, { allergens: ["soy"] }), says("Saved."));
  expect(run).toEqual({ errors: [], tools: ["add_allergy"], text: "Saved.", modelCalls: 2, saved: ["soy"] });
});