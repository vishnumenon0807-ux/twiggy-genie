import { google } from "@ai-sdk/google";
import { convertToModelMessages, isStepCount, streamText, type LanguageModel, type UIMessage } from "ai";
import type { User } from "@/lib/auth";
import { replyLanguage } from "@/lib/agent/language";
import { genieInstructions } from "@/lib/agent/prompt";
import { genieTools } from "@/lib/agent/tools";

// Change the model without touching code: set GENIE_MODEL in the environment
export const GENIE_MODEL = process.env.GENIE_MODEL ?? "gemini-3.5-flash-lite";

const MAX_STEPS = 12; // model calls per user message, so a loop cannot run forever
export const MAX_HISTORY = 30; // messages sent to the model

export async function runGenie(user: User, messages: UIMessage[], model: LanguageModel = google(GENIE_MODEL)) {
  // Keep the latest messages, starting at a user message: Gemini rejects a
  // conversation that opens with a tool call.
  const recent = messages.slice(-MAX_HISTORY);
  const history = recent.slice(Math.max(0, recent.findIndex((m) => m.role === "user")));
  return streamText({
    model,
    instructions: genieInstructions(user, replyLanguage(history)),
    messages: await convertToModelMessages(history),
    tools: genieTools(user, history),
    stopWhen: isStepCount(MAX_STEPS),
    // Gemini sometimes stops halfway because it is overloaded. Ask again from
    // that step only: finished tools are not run twice.
    streamRetries: 2,
    // It also calls add_allergy by a name that does not exist, and then the
    // allergy would not be saved. Any other wrong name stays an error.
    repairToolCall: async ({ toolCall }) =>
      ["add_allergies", "add_allergens"].includes(toolCall.toolName) ? { ...toolCall, toolName: "add_allergy" } : null,
  });
}