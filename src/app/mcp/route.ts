import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { getUserFromRequest } from "@/lib/auth";
import { buildMcpServer } from "@/lib/mcp/server";

// MCP endpoint: POST /mcp with "Authorization: Bearer <token>".
// Streamable HTTP in stateless mode with plain JSON responses.
export async function POST(req: Request): Promise<Response> {
  const user = await getUserFromRequest(req);
  if (!user) {
    return Response.json(
      {
        jsonrpc: "2.0",
        error: { code: -32001, message: "Unauthorized: send Authorization: Bearer <token> (get one from POST /api/eval/token)" },
        id: null,
      },
      { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="twiggy"' } }
    );
  }

  const server = buildMcpServer(user);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless: no session ids
    enableJsonResponse: true, // reply with JSON instead of an SSE stream
  });
  await server.connect(transport);
  return transport.handleRequest(req);
}

// Stateless server: there is no event stream to open (GET) and no session to
// end (DELETE). The MCP spec says to answer 405, and clients then use POST only.
// Without this, a GET would hold a Vercel function open doing nothing.
function methodNotAllowed() {
  return Response.json(
    { jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed. Use POST." }, id: null },
    { status: 405, headers: { Allow: "POST" } }
  );
}

export { methodNotAllowed as GET, methodNotAllowed as DELETE };