"use client";
import { useEffect, useRef, useState } from "react";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const DIETS = ["veg", "jain", "eggetarian", "nonveg"];
const ALLERGENS = ["dairy", "gluten", "soy", "peanut", "tree_nut", "egg", "shellfish"];
const field = "rounded border border-gray-400 bg-transparent px-3 py-2";
const button = "rounded bg-orange-600 px-4 py-2 text-white disabled:opacity-50";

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
    <main className="mx-auto max-w-5xl p-4">
      <header className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold">Twiggy Genie</h1>
        <span className="text-sm opacity-70">
          {profile.city} · {profile.diet} · avoids {profile.allergens.join(", ") || "nothing"} · ₹{profile.budget}
        </span>
        <button className="ml-auto underline" onClick={() => setEditing(true)}>Profile</button>
        <button className="underline" onClick={async () => { await post("/api/auth/logout"); location.reload(); }}>Log out</button>
      </header>
      <Chat />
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
    <form onSubmit={submit} className="mx-auto flex max-w-sm flex-col gap-3 p-6">
      <h1 className="text-xl font-bold">{profile ? "Your profile" : signup ? "Create account" : "Log in to Twiggy"}</h1>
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

  const style = {
    user: "self-end rounded-lg bg-orange-600 px-3 py-2 text-white",
    genie: "self-start rounded-lg bg-gray-500/20 px-3 py-2",
    tool: "self-start break-all font-mono text-xs opacity-60",
    preview: "self-start rounded-lg border border-orange-600 px-3 py-2",
  };

  return (
    <div className="grid gap-4 md:grid-cols-[2fr_1fr]">
      <section className="flex flex-col gap-3">
        <div className="flex h-[65vh] flex-col gap-2 overflow-y-auto">
          {!lines.length && <p className="opacity-60">Try: “something spicy under ₹300”</p>}
          {lines.map((l, i) => <div key={i} className={`whitespace-pre-wrap ${style[l.kind]}`}>{l.text}</div>)}
          {busy && <p className="opacity-60">Genie is working…</p>}
        </div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); send(input); }}>
          <input className={`${field} flex-1`} value={input} onChange={(e) => setInput(e.target.value)} placeholder="What would you like to eat?" />
          <button className={button} disabled={busy}>Send</button>
        </form>
      </section>
      <aside className="h-fit rounded-lg border border-gray-400 p-3">
        <h2 className="font-bold">Cart</h2>
        {cart?.items?.length ? (
          <>
            <p className="text-sm opacity-70">{cart.restaurant.name}</p>
            {cart.items.map((i: any) => <p key={i.dishId}>{i.quantity} × {i.name} · ₹{i.price * i.quantity}</p>)}
            <p className="mt-2 font-bold">Total ₹{cart.total}</p>
          </>
        ) : <p className="opacity-60">Empty</p>}
        {order && <p className="mt-3">Order: {order.status}</p>}
      </aside>
    </div>
  );
}
