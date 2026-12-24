import { createMcpHandler } from "@modelcontextprotocol/server";
import { getUser } from "@/lib/auth";
import { buildServer } from "@/lib/mcp";

async function handle(req: Request) {
  const user = await getUser(req);
  if (!user) {
    return Response.json({ error: "Missing or invalid token" }, { status: 401, headers: { "WWW-Authenticate": "Bearer" } });
  }
  // MCP accepts the Bearer header only, never the website cookie
  if (!req.headers.get("authorization")) {
    return Response.json({ error: "Bearer token required" }, { status: 401 });
  }
  return createMcpHandler(() => buildServer(user)).fetch(req);
}

export { handle as GET, handle as POST, handle as DELETE };
