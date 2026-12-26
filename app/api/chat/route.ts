import { z } from "zod";
import { getUser } from "@/lib/auth";
import { type Emit, runTurn } from "@/lib/genie";
import type { Message } from "@/lib/llm";

export const maxDuration = 60;

const schema = z.object({
  message: z.string().trim().min(1).max(1000),
  // loose objects keep the tool call fields; a "system" role is rejected
  history: z.array(z.looseObject({ role: z.enum(["user", "assistant", "tool"]) })).max(60).default([]),
  pending: z.object({ confirmationId: z.string(), highValue: z.boolean(), askedTwice: z.boolean() }).nullable().default(null),
});

export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Not logged in" }, { status: 401 });
  const body = schema.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Bad request" }, { status: 400 });

  // the same token the user came with is used to call our MCP server
  const token =
    req.headers.get("authorization")?.replace(/^Bearer /i, "") ??
    req.headers.get("cookie")!.match(/(?:^|;\s*)session=([^;]+)/)![1];

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit: Emit = (event) => controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      try {
        await runTurn({
          user, token, emit, mcpUrl: new URL("/mcp", req.url),
          message: body.data.message,
          history: body.data.history as unknown as Message[],
          pending: body.data.pending,
        });
      } catch (e) {
        console.error(e);
        emit({ type: "error", message: "Genie had a problem. Please try again." });
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson" } });
}
