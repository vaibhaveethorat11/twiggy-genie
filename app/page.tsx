"use client";
import { useEffect, useRef, useState } from "react";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const DIETS = ["veg", "jain", "eggetarian", "nonveg"];
const ALLERGENS = ["dairy", "gluten", "soy", "peanut", "tree_nut", "egg", "shellfish"];
const field = "rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-stone-900 outline-none focus:border-rose-600 focus:ring-2 focus:ring-rose-600/30 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100";
const button = "rounded-xl bg-rose-700 px-5 py-2.5 font-semibold text-white hover:bg-rose-800 disabled:opacity-50";
const page = "min-h-screen bg-amber-50 text-stone-900 dark:bg-stone-950 dark:text-stone-100";
const panel = "rounded-2xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900";
const display = { fontFamily: "'Baloo 2', system-ui, sans-serif" };
const FONT = "https://fonts.googleapis.com/css2?family=Baloo+2:wght@700;800&display=swap";
const IDEAS = ["Something spicy under ₹300", "A light veg lunch", "Dessert under ₹150"];

type Line = { kind: "user" | "genie" | "tool" | "preview"; text: string };

const post = (url: string, body?: unknown, method = "POST") =>
  fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });

export default function Home() {
  const [profile, setProfile] = useState<any>(undefined); // undefined = loading, null = logged out
  const [editing, setEditing] = useState(false);

  const load = async () => {
    const r = await fetch("/api/profile");
    setProfile(r.ok ? await r.json() : null);
    setEditing(false);
  };
  useEffect(() => { load(); }, []);

  if (profile === undefined) return <p className="p-6">Loading…</p>;
  if (!profile || editing) return <ProfileForm profile={profile} onDone={load} />;

  return (
    <main className={page}>
      <link rel="stylesheet" href={FONT} precedence="default" />
      <header className="bg-rose-700 text-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-4 py-3">
          <h1 className="text-2xl font-extrabold" style={display}>Twiggy <span className="text-amber-300">Genie</span></h1>
          <button className="ml-auto rounded-lg px-3 py-1 hover:bg-white/15" onClick={() => setEditing(true)}>Profile</button>
          <button className="rounded-lg px-3 py-1 hover:bg-white/15" onClick={async () => { await post("/api/auth/logout"); location.reload(); }}>Log out</button>
          <div className="flex w-full flex-wrap gap-2 text-sm">
            {[profile.city, profile.diet, `avoids ${profile.allergens.join(", ") || "nothing"}`, `budget ₹${profile.budget}`].map((t) => (
              <span key={t} className="rounded-full bg-white/15 px-3 py-0.5">{t}</span>
            ))}
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-5xl p-4"><Chat /></div>
    </main>
  );
}

function ProfileForm({ profile, onDone }: { profile: any; onDone: () => void }) {
  const [signup, setSignup] = useState(false);
  const [error, setError] = useState("");
  const full = signup || !!profile;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const account = { email: f.get("email"), password: f.get("password") };
    const details = {
      diet: f.get("diet"), city: f.get("city"), budget: Number(f.get("budget")),
      allergens: f.getAll("allergens"), address: f.get("address") || undefined,
    };
    const r = profile
      ? await post("/api/profile", details, "PUT")
      : await post(signup ? "/api/auth/signup" : "/api/auth/login", signup ? { ...account, ...details } : account);
    if (r.ok) onDone();
    else {
      const body = await r.json();
      setError(typeof body.error === "string" ? body.error : "Please check the details.");
    }
  }

  return (
    <div className={`${page} flex items-center justify-center p-4`}>
    <link rel="stylesheet" href={FONT} precedence="default" />
    <form onSubmit={submit} className={`${panel} flex w-full max-w-sm flex-col gap-3 p-6 shadow-xl`}>
      <p className="text-4xl font-extrabold text-rose-700 dark:text-rose-400" style={display}>Twiggy Genie</p>
      <p className="opacity-70">Say what you feel like eating. Genie keeps it within your diet.</p>
      <h1 className="text-lg font-bold">{profile ? "Your profile" : signup ? "Create account" : "Log in to Twiggy"}</h1>
      {!profile && (
        <>
          <input className={field} name="email" type="email" placeholder="Email" required />
          <input className={field} name="password" type="password" placeholder="Password (8+ characters)" minLength={8} required />
        </>
      )}
      {full && (
        <>
          <input className={field} name="address" placeholder="Address" defaultValue={profile?.address} />
          <select className={field} name="city" defaultValue={profile?.city}>
            {CITIES.map((c) => <option key={c} className="text-black">{c}</option>)}
          </select>
          <select className={field} name="diet" defaultValue={profile?.diet}>
            {DIETS.map((d) => <option key={d} className="text-black">{d}</option>)}
          </select>
          <input className={field} name="budget" type="number" min={1} defaultValue={profile?.budget ?? 500} />
          <fieldset className="flex flex-wrap gap-3">
            <legend>Allergies</legend>
            {ALLERGENS.map((a) => (
              <label key={a}>
                <input type="checkbox" name="allergens" value={a} defaultChecked={profile?.allergens.includes(a)} /> {a}
              </label>
            ))}
          </fieldset>
        </>
      )}
      {error && <p className="text-red-600">{error}</p>}
      <button className={button}>{profile ? "Save" : signup ? "Sign up" : "Log in"}</button>
      {!profile && (
        <button type="button" className="underline" onClick={() => setSignup(!signup)}>
          {signup ? "I have an account" : "Create an account"}
        </button>
      )}
    </form>
    </div>
  );
}

function Chat() {
  const [lines, setLines] = useState<Line[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [cart, setCart] = useState<any>(null);
  const [order, setOrder] = useState<{ id: string; status: string } | null>(null);
  const session = useRef<{ history: unknown[]; pending: unknown }>({ history: [], pending: null });

  const add = (line: Line) => setLines((l) => [...l, line]);
  const refreshCart = async () => setCart(await (await fetch("/api/cart")).json());
  useEffect(() => { refreshCart(); }, []);

  // live tracking: ask for the status every 5 seconds until the order ends
  useEffect(() => {
    if (!order || order.status === "DELIVERED" || order.status === "CANCELLED") return;
    const timer = setInterval(async () => {
      const r = await fetch(`/api/orders/${order.id}`);
      if (!r.ok) return;
      const { status } = await r.json();
      if (status !== order.status) {
        add({ kind: "genie", text: `Order update: ${status}` });
        setOrder({ id: order.id, status });
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [order]);

  function handle(e: any) {
    if (e.type === "text") {
      setLines((l) => {
        const last = l[l.length - 1];
        return last?.kind === "genie"
          ? [...l.slice(0, -1), { kind: "genie", text: last.text + e.delta }]
          : [...l, { kind: "genie", text: e.delta }];
      });
    }
    if (e.type === "tool") add({ kind: "tool", text: `→ ${e.name} ${JSON.stringify(e.args)}` });
    if (e.type === "result") {
      if (!e.ok) add({ kind: "tool", text: `✗ ${e.data}` });
      else if (e.name === "preview_order") {
        const p = e.data;
        const items = p.items.map((i: any) => `${i.quantity} × ${i.name} (₹${i.price})`).join("\n");
        add({
          kind: "preview",
          text: `${p.restaurant}\n${items}\nTotal ₹${p.total} · about ${p.etaMinutes} min\nTo: ${p.deliveryAddress}` +
            (p.overBudget ? "\nThis is above your usual budget." : "") + "\nReply “yes” to order.",
        });
      }
      if (e.ok && e.name === "place_order") setOrder({ id: e.data.orderId, status: e.data.status });
    }
    if (e.type === "done") session.current = { history: e.history, pending: e.pending };
    if (e.type === "error") add({ kind: "genie", text: e.message });
  }

  async function send(message: string) {
    if (!message.trim() || busy) return;
    setBusy(true);
    setInput("");
    add({ kind: "user", text: message });
    try {
      const r = await post("/api/chat", { message, ...session.current });
      if (!r.ok) throw new Error();
      const reader = r.body!.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const parts = buffer.split("\n");
        buffer = parts.pop()!;
        parts.filter(Boolean).forEach((p) => handle(JSON.parse(p)));
      }
    } catch {
      add({ kind: "genie", text: "Something went wrong. Please try again." });
    }
    await refreshCart();
    setBusy(false);
  }

  const lastPreview = lines.map((l) => l.kind).lastIndexOf("preview");
  const canConfirm = !busy && !lines.slice(lastPreview + 1).some((l) => l.kind === "user");

  const style = {
    user: "max-w-[85%] self-end rounded-2xl rounded-br-sm bg-rose-700 px-4 py-2 text-white",
    genie: "max-w-[85%] self-start rounded-2xl rounded-bl-sm bg-stone-100 px-4 py-2 dark:bg-stone-800",
    tool: "max-w-full self-start break-all rounded-full bg-emerald-600/10 px-3 py-1 text-xs text-emerald-800 dark:text-emerald-300",
    preview: "w-full max-w-sm shrink-0 self-start rounded-xl border-2 border-dashed border-amber-500 bg-amber-50 px-4 py-3 dark:bg-stone-950",
  };

  return (
    <div className="grid gap-4 md:grid-cols-[2fr_1fr]">
      <section className={`${panel} flex flex-col gap-3 p-3`}>
        <div className="flex h-[60vh] flex-col gap-2 overflow-y-auto" ref={(el) => { el?.scrollTo({ top: el.scrollHeight }); }}>
          {!lines.length && (
            <div className="m-auto text-center">
              <p className="mb-4 text-3xl font-extrabold" style={display}>What are you craving?</p>
              <div className="flex flex-wrap justify-center gap-2">
                {IDEAS.map((idea) => (
                  <button key={idea} onClick={() => send(idea)} className="rounded-full border border-rose-700/40 px-4 py-2 hover:bg-rose-700 hover:text-white">{idea}</button>
                ))}
              </div>
            </div>
          )}
          {lines.map((l, i) => (
            <div key={i} className={`whitespace-pre-wrap ${style[l.kind]}`}>
              {l.text}
              {i === lastPreview && canConfirm && (
                <button className={`${button} mt-3 block w-full`} onClick={() => send("yes")}>Yes, place order</button>
              )}
            </div>
          ))}
          {busy && <p className="animate-pulse opacity-60">Genie is working…</p>}
        </div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); send(input); }}>
          <input className={`${field} min-w-0 flex-1`} value={input} onChange={(e) => setInput(e.target.value)} placeholder="What would you like to eat?" />
          <button className={button} disabled={busy}>Send</button>
        </form>
      </section>
      <aside className={`${panel} h-fit p-4`}>
        <h2 className="text-xl font-extrabold" style={display}>Your cart</h2>
        {cart?.items?.length ? (
          <>
            <p className="text-sm opacity-70">{cart.restaurant.name}</p>
            {cart.items.map((i: any) => <p key={i.dishId}>{i.quantity} × {i.name} · ₹{i.price * i.quantity}</p>)}
            <p className="mt-2 font-bold">Total ₹{cart.total}</p>
          </>
        ) : <p className="opacity-60">Nothing here yet. Ask Genie for a dish.</p>}
        {order && (
          <p className="mt-3 rounded-lg bg-emerald-600/10 px-3 py-2 font-semibold text-emerald-800 dark:text-emerald-300">
            Order {order.status.replaceAll("_", " ").toLowerCase()}
          </p>
        )}
      </aside>
    </div>
  );
}
