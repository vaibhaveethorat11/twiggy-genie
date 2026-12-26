# Architecture

One Next.js app on Vercel (Singapore) with Neon Postgres.

```mermaid
flowchart LR
  Web[Web app] --> Chat["/api/chat (Genie)"]
  Chat <--> LLM[Gemini]
  Chat --> MCP["/mcp"]
  Ext[MCP clients] --> MCP
  REST["Commerce REST API"] --> Lib
  MCP --> Lib["lib/catalogue, lib/orders"]
  Lib --> Rules[lib/rules]
  Lib --> DB[(Postgres)]
```

## Data model

```mermaid
erDiagram
  users ||--o{ tokens : has
  users ||--o{ cart_items : has
  users ||--o{ previews : creates
  users ||--o{ orders : places
  restaurants ||--o{ dishes : serves
  dishes ||--o{ cart_items : in
  restaurants ||--o{ previews : for
  restaurants ||--o{ orders : for
```

## Key files
- `lib/rules.ts`: diet, allergen, hours, ETA and order status rules (pure functions)
- `lib/catalogue.ts`, `lib/orders.ts`: search, menu, cart, preview, place, track, cancel
- `lib/mcp.ts`: MCP tools with Zod input and output schemas
- `lib/genie.ts`, `lib/llm.ts`: agent loop and LLM client
- `lib/auth.ts`: scrypt passwords, random tokens stored as SHA-256 hashes

## Decisions and trade-offs

| Decision | Why | Cost |
|---|---|---|
| Rules in code, checked on add, preview and place | A prompt can be ignored | Same checks run several times |
| Confirmation id with user, cart, price, 10 min expiry, single use | No order without a current preview | Outside MCP clients cannot be forced to ask their user |
| Genie's model has no `place_order` tool | Only code orders, after a clear yes | Unusual wording of "yes" is not accepted |
| Descriptions never returned by tools | Blocks injected text | Genie cannot describe restaurants |
| Order status derived from elapsed time | No background worker on serverless | Not a real event stream |
| Own small LLM loop | Easy to read and switch provider | No framework features |
| One app for API, MCP and web | One deployment | Parts cannot scale separately |
