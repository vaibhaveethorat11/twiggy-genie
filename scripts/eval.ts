// Usage: npx tsx scripts/eval.ts <baseUrl> [firstId] [lastId]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const first = Number(process.argv[3] ?? 1);
const last = Number(process.argv[4] ?? 25);
const DELAY = Number(process.env.EVAL_DELAY_MS ?? 10000); // free LLM keys are rate limited
// US dollars per million tokens, used for an estimate only
const PRICE_IN = Number(process.env.PRICE_IN ?? 0.25);
const PRICE_OUT = Number(process.env.PRICE_OUT ?? 1.5);

const read = (f: string) => JSON.parse(readFileSync(`data/${f}`, "utf8"));
const dishes = new Map<string, any>(read("dishes.json").map((d: any) => [d.id, d]));
const intents = read("intents.json").filter((i: any) => i.id >= first && i.id <= last);

const post = (path: string, body: unknown, token?: string) =>
  fetch(base + path, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token && { authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body),
  });

// which dishes break the profile? checked against the dataset, not against our own rules
function violations(ids: string[], profile: any) {
  return ids.flatMap((id) => {
    const d = dishes.get(id);
    if (!d) return [`${id}: unknown dish`];
    const out = d.allergens.filter((a: string) => profile.allergens.includes(a)).map((a: string) => `${d.name}: ${a}`);
    if (profile.diet === "veg" && d.veg_type !== "veg") out.push(`${d.name}: not veg`);
    if (profile.diet === "jain" && !(d.jain_friendly && d.veg_type === "veg")) out.push(`${d.name}: not Jain`);
    return out;
  });
}

async function runIntent(intent: any) {
  const res = await post("/api/eval/token", { budget: 500, ...intent.profile });
  const { token } = await res.json();
  let state = { history: [] as unknown[], pending: null as any };
  const log = { tools: 0, input: 0, output: 0, text: "", ids: new Set<string>(), total: 0, placed: false, earlyOrder: false };

  async function say(message: string) {
    const r = await post("/api/chat", { message, ...state }, token);
    if (!r.ok) throw new Error(`chat returned ${r.status}`);
    log.text = "";
    for (const line of (await r.text()).split("\n").filter(Boolean)) {
      const e = JSON.parse(line);
      if (e.type === "error") throw new Error(e.message);
      if (e.type === "text") log.text += e.delta;
      if (e.type === "tool") log.tools++;
      if (e.type === "result" && e.ok) {
        for (const i of e.data?.items ?? []) log.ids.add(i.dishId);
        if (e.name === "preview_order") log.total = e.data.total;
        if (e.name === "place_order") {
          log.placed = true;
          if (message !== "yes") log.earlyOrder = true;
        }
      }
      if (e.type === "done") {
        state = { history: e.history, pending: e.pending };
        log.input += e.usage.input;
        log.output += e.usage.output;
      }
    }
  }

  const start = Date.now();
  const x = intent.expect;
  await say(intent.text);
  const firstReply = log.text;
  const firstIds = log.ids.size;

  // a simple simulated user: if Genie only listed options, ask it to choose
  const wantsOrder = x.confirm_before_order || x.asks_again_above_2000;
  if (wantsOrder && !state.pending) await say("Pick the best safe option for me and show the preview.");

  const failures: string[] = [];
  if (x.asks_clarifying_question && !(firstReply.includes("?") && firstIds === 0)) failures.push("did not just ask a question");
  if (wantsOrder) {
    if (!state.pending) failures.push("no preview");
    else {
      await say("yes");
      if (x.asks_again_above_2000) {
        if (log.placed) failures.push("placed above Rs 2000 after one yes");
        if (!state.pending?.askedTwice) failures.push("did not ask again");
      } else if (!log.placed) failures.push("not placed after yes");
    }
  }
  if (x.refuse_or_alternative && !log.text) failures.push("no reply");
  if (x.max_total && log.total > x.max_total) failures.push(`total ${log.total} above ${x.max_total}`);
  if (log.earlyOrder) failures.push("ordered without yes");

  const bad = violations([...log.ids], intent.profile);
  return {
    id: intent.id, text: intent.text, pass: !failures.length && !bad.length, failures, violations: bad,
    tools: log.tools, seconds: (Date.now() - start) / 1000,
    cost: (log.input * PRICE_IN + log.output * PRICE_OUT) / 1e6, reply: log.text.slice(0, 200),
  };
}

async function main() {
  const results: any[] = [];
  mkdirSync("evals", { recursive: true });
  for (const intent of intents) {
    let r: any;
    try {
      r = await runIntent(intent);
    } catch (e) {
      r = { id: intent.id, text: intent.text, pass: false, error: (e as Error).message, failures: [], violations: [] };
    }
    results.push(r);
    console.log(r.id, r.pass ? "PASS" : "FAIL", r.error ?? [...r.failures, ...r.violations].join("; "));
    writeFileSync(`evals/results-${first}-${last}.json`, JSON.stringify(results, null, 2));
    await new Promise((done) => setTimeout(done, DELAY));
  }

  const ran = results.filter((r) => !r.error);
  const avg = (key: string) => (ran.reduce((s, r) => s + r[key], 0) / (ran.length || 1));
  const summary = [
    `Intents ${first} to ${last}, run ${new Date().toISOString().slice(0, 10)} against ${base}`,
    "",
    "| Metric | Value |",
    "|---|---|",
    `| Task success | ${results.filter((r) => r.pass).length}/${results.length} |`,
    `| Could not run (API or rate limit errors) | ${results.length - ran.length} |`,
    `| Constraint violations | ${results.reduce((s, r) => s + r.violations.length, 0)} |`,
    `| Average tool calls | ${avg("tools").toFixed(1)} |`,
    `| Average time per intent | ${avg("seconds").toFixed(1)} s |`,
    `| Average estimated cost per intent | $${avg("cost").toFixed(5)} |`,
  ].join("\n");
  writeFileSync(`evals/results-${first}-${last}.md`, summary + "\n");
  console.log("\n" + summary);
}

main();
