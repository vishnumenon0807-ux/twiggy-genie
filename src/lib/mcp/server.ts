import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { User } from "@/lib/auth";
import { TOOLS, runTool } from "@/lib/tools";
import { TOOL_OUTPUTS } from "@/lib/tool-outputs";

// A fresh MCP server per request, bound to the user from the bearer token.
// Stateless: nothing is kept between requests; the cart and orders live
// in the database.
export function buildMcpServer(user: User) {
  const server = new McpServer({ name: "twiggy", version: "1.0.0" });

  for (const t of TOOLS) {
    server.registerTool(
      t.name,
      {
        title: t.title,
        description: t.description,
        inputSchema: t.input,
        outputSchema: TOOL_OUTPUTS[t.name],
      },
      async (args: unknown) => {
        const text = JSON.stringify(await runTool(t, user, args));
        const result = JSON.parse(text) as Record<string, unknown>; // dates become ISO strings
        const content = [{ type: "text" as const, text }];

        // A refusal has its own shape (error code + message), so it goes back
        // as text with isError and is not checked against the output schema.
        if (result.error !== undefined) return { content, isError: true };
        return { content, structuredContent: result };
      }
    );
  }
  return server;
}