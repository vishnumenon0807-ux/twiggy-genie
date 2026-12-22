import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { User } from "@/lib/auth";
import { TOOLS, runTool } from "@/lib/tools";

// A fresh MCP server per request, bound to the user from the bearer token.
// Stateless: nothing is kept between requests; the cart and orders live
// in the database.
export function buildMcpServer(user: User) {
  const server = new McpServer({ name: "twiggy", version: "1.0.0" });

  for (const t of TOOLS) {
    server.registerTool(
      t.name,
      { title: t.title, description: t.description, inputSchema: t.input },
      async (args: unknown) => {
        const result = await runTool(t, user, args);
        return {
          content: [{ type: "text" as const, text: JSON.stringify(result) }],
          isError: result.error !== undefined,
        };
      }
    );
  }
  return server;
}