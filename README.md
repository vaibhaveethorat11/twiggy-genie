# Twiggy Genie

Order food from any MCP-capable assistant, or from Twiggy's own chat.

- Live app: https://twiggy-genie-delta-eight.vercel.app
- MCP endpoint (Streamable HTTP): https://twiggy-genie-delta-eight.vercel.app/mcp

<img width="500" height="800" alt="image" src="https://github.com/user-attachments/assets/f133f436-a2fd-490b-9dca-28e8e9acecd0" />
<img width="400" height="400" alt="image" src="https://github.com/user-attachments/assets/fd3ed71a-311e-48a5-b7da-00a3a39edc8b" />



## Get a test token

```bash
curl -X POST https://twiggy-genie-delta-eight.vercel.app/api/eval/token \
  -H "content-type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Pune","budget":500}'
```

Use the returned token as `Authorization: Bearer <token>`. With MCP Inspector
(`npx @modelcontextprotocol/inspector`) choose Streamable HTTP, enter the endpoint and add that header.

Tools: search_restaurants, get_menu, add_to_cart, view_cart, preview_order, place_order, track_order, cancel_order.

## Run locally

```bash
npm install
# .env.local: DATABASE_URL, LLM_API_KEY (optional: LLM_BASE_URL, LLM_MODEL, ENFORCE_HOURS, ORDER_STEP_SECONDS)
npx drizzle-kit push
npx tsx scripts/seed.ts
npm run dev
```
## System Architecture
For a detailed breakdown of the system design and data flow, see [ARCHITECTURE.md](./ARCHITECTURE.md).

## Tests and evals

```bash
npx vitest run                                  # rule tests
npx tsx scripts/mcp-smoke.ts <baseUrl>          # full MCP order flow
npx tsx scripts/eval.ts <baseUrl> 1 25          # agent evals
```

The eval uses a simple simulated user: if Genie lists options without a preview, it asks Genie to pick one.
Violations are checked against the raw dataset. "Refuse or alternative" is only checked as "replied, with no
unsafe dish in the cart", so read those replies by hand.

## Eval results

| Metric | Value |
|--------|-------|
| Task success | 25/25 |
| Could not run (API or rate limit errors) | 0 |
| Constraint violations | 0 |
| Average tool calls | 2.3 |
| Average time per intent | 16.4 s |
| Average estimated cost per intent | $0.00135 |

Earlier runs scored 24/25 (one empty reply) and 23/25 (two LLM service errors). I added a fallback reply, an LLM timeout and a fallback model. The final run passed 25/25 with no constraint violations. This is a single run of intents 1 to 25, and some checks are simple heuristics.


### A failure and what changed

Intent 19 (egg fried rice, egg allergy) failed: the turn ended with no reply. No unsafe dish was added. I added a fallback in code so the user always gets an answer, then reran that intent.

## Assumptions and limitations

- ETA is prep time plus straight-line distance at 25 km/h, from the city centre (the address text is not geocoded).
- No delivery fees or taxes. One restaurant per cart.
- The live deployment sets ENFORCE_HOURS=false, so only `is_open` closes a restaurant.
- Over budget shows a warning. Above Rs 2000 needs a second confirmation.
- Outside MCP clients: the server requires a preview id, but cannot prove that their user said yes.
- Allergies typed in chat (not saved in the profile) are applied by the model through search filters only.
- Order updates in the web app use polling, not SSE or WebSocket.


## Environment
Copy `.env.example` to `.env.local` and fill it in.

## Test login
- Email: john@gmail.com
- Password: abc123

## Feature status
| Item | Status |
|---|---|
| M1 auth and profile | Done |
| M2 commerce API | Done |
| M3 MCP server | Done, tested with the official MCP client library |
| M4 Genie agent | Done |
| M5 guardrails | Done (see limitations) |
| M6 evals | Done |
| G1 streaming and tool trace | Done |
| G2 preference memory | Not built |
| G3 live tracking | Partial: polling every 5 s, not SSE or WebSocket |


## AI usage log
I used Claude (Anthropic) as a coding assistant. It wrote most of the code and drafts of the docs, step by step.
I set up the project, database and deployment, ran the tests and evals on the live link, reported errors and
applied the fixes (LLM timeout, fallback model, empty-reply handling).
