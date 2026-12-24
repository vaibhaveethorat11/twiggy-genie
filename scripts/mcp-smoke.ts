// Usage: npx tsx scripts/mcp-smoke.ts https://your-app.vercel.app
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";

async function main() {
  const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
  const res = await fetch(`${base}/api/eval/token`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ diet: "veg", allergens: ["peanut"], city: "Pune", budget: 500 }),
  });
  const { token } = await res.json();

  const client = new Client({ name: "smoke", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  }));

  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const r = await client.callTool({ name, arguments: args });
    console.log(name, r.isError ? "REFUSED" : "OK", JSON.stringify(r.structuredContent ?? r.content).slice(0, 160));
    return r.structuredContent as any;
  };

  console.log((await client.listTools()).tools.map((t) => t.name).join(", "));
  const found = await call("search_restaurants", { maxPrice: 300 });
  const first = found.restaurants[0];
  await call("get_menu", { restaurant_id: first.restaurantId });
  await call("add_to_cart", { dish_id: first.dishes[0].dishId });
  await call("view_cart");
  await call("place_order", { confirmation_id: "made-up" }); // must be REFUSED
  const preview = await call("preview_order");
  const order = await call("place_order", { confirmation_id: preview.confirmationId });
  await call("track_order", { order_id: order.orderId });
  await call("cancel_order", { order_id: order.orderId });
  await client.close();
}

main();
