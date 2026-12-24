import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { getMenu, searchRestaurants, searchSchema, type User } from "@/lib/catalogue";
import { OrderError } from "@/lib/errors";
import { cancelOrder, changeCart, placeOrder, previewOrder, trackOrder, viewCart } from "@/lib/orders";

// ---- output shapes ----
const dish = z.object({
  dishId: z.string(), name: z.string(), price: z.number(), vegType: z.string(),
  spiceLevel: z.number(), allergens: z.array(z.string()), rating: z.number(), etaMinutes: z.number(),
});
const item = z.object({ dishId: z.string(), name: z.string(), price: z.number(), quantity: z.number() });
const cart = z.object({
  restaurant: z.object({ id: z.string(), name: z.string() }).nullable(),
  items: z.array(item),
  total: z.number(),
});

/** Runs a tool. A refused rule becomes a tool error the model can read and explain. */
async function run(action: () => Promise<Record<string, unknown>>) {
  try {
    const data = await action();
    return { content: [{ type: "text" as const, text: JSON.stringify(data) }], structuredContent: data };
  } catch (e) {
    if (!(e instanceof OrderError)) console.error(e);
    const text = e instanceof OrderError ? e.message : "Something went wrong";
    return { content: [{ type: "text" as const, text }], isError: true };
  }
}

/** One server per request, bound to the logged-in user. No tool accepts a user id. */
export function buildServer(user: User) {
  const server = new McpServer({ name: "twiggy", version: "1.0.0" });

  server.registerTool(
    "search_restaurants",
    {
      description: "Find open restaurants and dishes that are safe for this user's diet and allergies.",
      inputSchema: searchSchema,
      outputSchema: z.object({
        restaurants: z.array(z.object({
          restaurantId: z.string(), name: z.string(), cuisine: z.string(), rating: z.number(), dishes: z.array(dish),
        })),
      }),
    },
    (args) => run(() => searchRestaurants(user, args)),
  );

  server.registerTool(
    "get_menu",
    {
      description: "Menu of one restaurant. Dishes unsafe for this user are hidden.",
      inputSchema: z.object({ restaurant_id: z.string() }),
      outputSchema: z.object({
        restaurantId: z.string(), name: z.string(), cuisine: z.string(), isOpen: z.boolean(),
        dishes: z.array(dish), hiddenForYourProfile: z.number(),
      }),
    },
    ({ restaurant_id }) => run(() => getMenu(user, restaurant_id)),
  );

  server.registerTool(
    "add_to_cart",
    {
      description: "Add a dish to the cart. mode 'set' replaces the quantity; quantity 0 with mode 'set' removes it.",
      inputSchema: z.object({
        dish_id: z.string(),
        quantity: z.number().int().min(0).max(50).default(1),
        mode: z.enum(["add", "set"]).default("add"),
      }),
      outputSchema: cart,
    },
    ({ dish_id, quantity, mode }) => run(() => changeCart(user, dish_id, quantity, mode)),
  );

  server.registerTool(
    "view_cart",
    { description: "Show the current cart.", inputSchema: z.object({}), outputSchema: cart },
    () => run(() => viewCart(user)),
  );

  server.registerTool(
    "preview_order",
    {
      description:
        "Price the cart and get a confirmation_id. Show the preview to the user and wait for a clear yes before place_order.",
      inputSchema: z.object({}),
      outputSchema: z.object({
        confirmationId: z.string(), restaurant: z.string(), items: z.array(item), total: z.number(),
        etaMinutes: z.number(), deliveryAddress: z.string(), expiresAt: z.string(),
        overBudget: z.boolean(), needsHighValueConfirmation: z.boolean(),
      }),
    },
    () => run(() => previewOrder(user)),
  );

  server.registerTool(
    "place_order",
    {
      description:
        "Place the previewed order, only after the user said yes. For totals above Rs 2000, ask a second time, then set confirm_high_value.",
      inputSchema: z.object({ confirmation_id: z.string(), confirm_high_value: z.boolean().default(false) }),
      outputSchema: z.object({ orderId: z.string(), status: z.string(), total: z.number(), etaMinutes: z.number() }),
    },
    ({ confirmation_id, confirm_high_value }) => run(() => placeOrder(user, confirmation_id, confirm_high_value)),
  );

  server.registerTool(
    "track_order",
    {
      description: "Current status of one of the user's orders.",
      inputSchema: z.object({ order_id: z.string() }),
      outputSchema: z.object({
        orderId: z.string(), status: z.string(), items: z.array(item), total: z.number(), etaMinutes: z.number(),
      }),
    },
    ({ order_id }) => run(() => trackOrder(user, order_id)),
  );

  server.registerTool(
    "cancel_order",
    {
      description: "Cancel an order. Only possible before preparation starts.",
      inputSchema: z.object({ order_id: z.string() }),
      outputSchema: z.object({ orderId: z.string(), status: z.string() }),
    },
    ({ order_id }) => run(() => cancelOrder(user, order_id)),
  );

  return server;
}
