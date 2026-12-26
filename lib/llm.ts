// A small client for any OpenAI-compatible chat API (Gemini, Groq, OpenRouter).

export type ToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
  extra_content?: unknown; // Gemini needs this sent back unchanged
};

export type Message =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

export type Tool = { type: "function"; function: { name: string; description?: string; parameters: unknown } };

const BASE_URL = process.env.LLM_BASE_URL ?? "https://generativelanguage.googleapis.com/v1beta/openai";
const MODEL = process.env.LLM_MODEL ?? "gemini-3.1-flash-lite";
const FALLBACK = process.env.LLM_FALLBACK_MODEL ?? "gemini-3.5-flash-lite";

export async function streamChat(messages: Message[], tools: Tool[], onText: (delta: string) => void) {
  const request = (model:string) =>
    fetch(`${BASE_URL}/chat/completions`, {
      method: "POST",
      signal: AbortSignal.timeout(20000), // give up on a stuck call after 20 s
      headers: { "content-type": "application/json", authorization: `Bearer ${process.env.LLM_API_KEY}` },
      body: JSON.stringify({
        model: model, messages, tools, temperature: 0.2,
        stream: true, stream_options: { include_usage: true },
      }),
    });

  let res = await request(MODEL).catch(() => null); // null = timed out or network error
  if (!res || res.status === 429 || res.status >= 500) {
    await new Promise((r) => setTimeout(r, 2000)); // one retry
    res = await request(FALLBACK);
  }
  if (!res.ok || !res.body) throw new Error(`LLM error ${res.status}: ${(await res.text()).slice(0, 300)}`);

  let content = "";
  let buffer = "";
  const calls: ToolCall[] = [];
  const usage = { input: 0, output: 0 };

  // the reply arrives as lines of the form  data: {...}
  const decoder = new TextDecoder();
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop()!; // the last line may be incomplete

    for (const line of lines) {
      const data = line.trim().replace(/^data:\s*/, "");
      if (!line.startsWith("data:") || data === "[DONE]") continue;
      const json = JSON.parse(data);
      if (json.usage) {
        usage.input = json.usage.prompt_tokens ?? 0;
        usage.output = json.usage.completion_tokens ?? 0;
      }
      const delta = json.choices?.[0]?.delta;
      if (delta?.content) {
        content += delta.content;
        onText(delta.content);
      }
      // tool calls arrive in pieces, so we join them
      for (const part of delta?.tool_calls ?? []) {
        const i = part.index ?? (part.id ? calls.length : calls.length - 1);
        calls[i] ??= { id: part.id ?? `call_${i}`, type: "function", function: { name: "", arguments: "" } };
        if (part.function?.name) calls[i].function.name = part.function.name;
        calls[i].function.arguments += part.function?.arguments ?? "";
        if (part.extra_content) calls[i].extra_content = part.extra_content;
      }
    }
  }

  const message: Message = { role: "assistant", content: content || null, ...(calls.length && { tool_calls: calls }) };
  return { message, calls, usage };
}
