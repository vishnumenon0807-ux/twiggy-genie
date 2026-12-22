import { tool, type ToolSet, type UIMessage } from "ai";
import type { User } from "@/lib/auth";
import { TOOLS, runTool, type ToolResult } from "@/lib/tools";

// Did an EARLIER turn already try this confirmation and get told that the
// total needs a second yes?
export function askedForSecondYes(history: UIMessage[], confirmationId: string): boolean {
  return history.some((m) =>
    m.parts.some((p) => {
      if (p.type !== "tool-place_order" || !("output" in p)) return false;
      const input = p.input as { confirmationId?: string } | undefined;
      const output = p.output as ToolResult | undefined;
      return input?.confirmationId === confirmationId && output?.error === "high_value_needs_confirmation";
    })
  );
}

// The same tools the MCP server exposes, wrapped for the AI SDK, plus two
// rules only our own agent can enforce because it knows what a "turn" is:
//  1. A preview made in this turn cannot be placed in this turn. The user
//     has to send a message in between.
//  2. confirmHighValue counts only if an earlier turn asked for it.
export function genieTools(user: User, history: UIMessage[]): ToolSet {
  const previewedThisTurn = new Set<string>();

  async function run(name: string, args: Record<string, unknown>): Promise<ToolResult> {
    const t = TOOLS.find((x) => x.name === name)!;

    if (name === "place_order") {
      const id = String(args.confirmationId);
      if (previewedThisTurn.has(id)) {
        return {
          error: "user_has_not_confirmed",
          message: "The user has not seen this preview yet. Show it to them and wait for their reply.",
        };
      }
      return runTool(t, user, { ...args, confirmHighValue: args.confirmHighValue === true && askedForSecondYes(history, id) });
    }

    const result = await runTool(t, user, args);
    if (name === "preview_order" && typeof result.confirmationId === "string") {
      previewedThisTurn.add(result.confirmationId);
    }
    return result;
  }

  return Object.fromEntries(
    TOOLS.map((t) => [
      t.name,
      tool({
        description: t.description,
        inputSchema: t.input,
        execute: (args) => run(t.name, args as Record<string, unknown>),
      }),
    ])
  );
}