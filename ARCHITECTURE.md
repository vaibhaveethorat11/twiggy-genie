# Architecture

One Next.js app on Vercel with Neon Postgres.

```
Web app -> /api/chat (Genie) --\
                                >-- /mcp --> lib/orders, lib/catalogue --> lib/rules --> Postgres
Claude, Cursor, Inspector -----/
Commerce REST API (/api/...) ----------------^
```

## Key files
- lib/rules.ts: diet, allergen, hours, ETA and order status rules (pure functions)
- lib/catalogue.ts, lib/orders.ts: search, menu, cart, preview, place, track, cancel
- lib/mcp.ts: MCP tools with Zod input and output schemas
- lib/genie.ts, lib/llm.ts: agent loop and LLM client
- lib/auth.ts: scrypt passwords, random tokens stored as SHA-256 hashes

## Decisions
- **Rules in code.** Dishes are checked when added, at preview and again at placement.
- **Confirmation id.** Tied to user, cart, price and a 10 minute expiry; claimed once inside a transaction.
- **Genie cannot call place_order.** The tool is removed from the model's list; code calls it after a clear yes.
- **Prompt injection.** Restaurant descriptions are stored but never returned by any tool.
- **Per-user isolation.** The user comes from the token. No tool or route accepts a user id.
- **Simulator.** Status is derived from the time since placement, so no background worker is needed.
