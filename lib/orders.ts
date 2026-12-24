import { and, asc, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db";
import { cartItems, dishes, orders, previews, restaurants } from "@/db/schema";
import type { User } from "@/lib/catalogue";
import { OrderError } from "@/lib/errors";
import { dishProblem, HIGH_VALUE, isOpenNow, orderStatus, travelMinutes } from "@/lib/rules";

const PREVIEW_MINUTES = 10;
const STEP_SECONDS = Number(process.env.ORDER_STEP_SECONDS ?? 60);
const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

const cartRows = (userId: string) =>
  db.select().from(cartItems)
    .innerJoin(dishes, eq(cartItems.dishId, dishes.id))
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(eq(cartItems.userId, userId))
    .orderBy(asc(dishes.id));

export async function viewCart(user: User) {
  const rows = await cartRows(user.id);
  const items = rows.map((r) => ({
    dishId: r.dishes.id, name: r.dishes.name, price: r.dishes.price, quantity: r.cart_items.quantity,
  }));
  return {
    restaurant: rows[0] ? { id: rows[0].restaurants.id, name: rows[0].restaurants.name } : null,
    items,
    total: items.reduce((sum, i) => sum + i.price * i.quantity, 0),
  };
}

/** mode "add" increases the quantity; "set" replaces it, and 0 removes the dish. */
export async function changeCart(user: User, dishId: string, quantity: number, mode: "add" | "set" = "add") {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 50 || (mode === "add" && quantity === 0)) {
    throw new OrderError("Quantity must be a whole number from 1 to 50 (0 with mode set removes)");
  }
  const mine = and(eq(cartItems.userId, user.id), eq(cartItems.dishId, dishId));
  if (quantity === 0) {
    await db.delete(cartItems).where(mine);
    return viewCart(user);
  }

  const [row] = await db.select().from(dishes)
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(eq(dishes.id, dishId));
  if (!row || row.restaurants.city !== user.city) throw new OrderError("Dish not found in your city");
  if (!isOpenNow(row.restaurants)) throw new OrderError(`${row.restaurants.name} is closed`);
  const problem = dishProblem(row.dishes, user);
  if (problem) throw new OrderError(problem);

  const cart = await viewCart(user);
  if (cart.restaurant && cart.restaurant.id !== row.restaurants.id) {
    throw new OrderError(`Your cart has items from ${cart.restaurant.name}. Remove them first.`);
  }
  const existing = cart.items.find((i) => i.dishId === dishId)?.quantity ?? 0;
  const next = mode === "add" ? existing + quantity : quantity;
  if (next > 50) throw new OrderError("At most 50 of one dish");

  await db.insert(cartItems).values({ userId: user.id, dishId, quantity: next })
    .onConflictDoUpdate({ target: [cartItems.userId, cartItems.dishId], set: { quantity: next } });
  return viewCart(user);
}

/** Re-checks every rule and returns what would be ordered right now. */
async function checkCart(user: User) {
  const rows = await cartRows(user.id);
  if (!rows.length) throw new OrderError("Your cart is empty");
  for (const r of rows) {
    if (r.restaurants.city !== user.city) throw new OrderError("This restaurant does not deliver to your city");
    if (!isOpenNow(r.restaurants)) throw new OrderError(`${r.restaurants.name} is closed`);
    const problem = dishProblem(r.dishes, user);
    if (problem) throw new OrderError(problem);
  }
  const cart = await viewCart(user);
  const restaurant = rows[0].restaurants;
  const etaMinutes = Math.max(...rows.map((r) => r.dishes.prepMinutes)) + travelMinutes(restaurant, user);
  return { ...cart, restaurantId: restaurant.id, etaMinutes };
}

export async function previewOrder(user: User) {
  const { items, total, restaurantId, restaurant, etaMinutes } = await checkCart(user);
  const expiresAt = new Date(Date.now() + PREVIEW_MINUTES * 60_000);
  const [p] = await db.insert(previews)
    .values({ userId: user.id, restaurantId, items, total, etaMinutes, expiresAt })
    .returning({ id: previews.id });

  return {
    confirmationId: p.id, restaurant: restaurant!.name, items, total, etaMinutes,
    deliveryAddress: user.address, expiresAt: expiresAt.toISOString(),
    overBudget: total > user.budget,
    needsHighValueConfirmation: total > HIGH_VALUE,
  };
}

export async function placeOrder(user: User, confirmationId: string, confirmHighValue = false) {
  if (!isUuid(confirmationId)) throw new OrderError("Invalid confirmation id. Call preview_order first.");

  const [p] = await db.select().from(previews).where(and(
    eq(previews.id, confirmationId), eq(previews.userId, user.id),
    isNull(previews.usedAt), gt(previews.expiresAt, new Date()),
  ));
  if (!p) throw new OrderError("Confirmation id is unknown, used or expired. Preview again.");

  const now = await checkCart(user);
  const fingerprint = (items: { dishId: string; quantity: number; price: number }[]) =>
    items.map((i) => `${i.dishId}:${i.quantity}:${i.price}`).join();
  if (fingerprint(now.items) !== fingerprint(p.items)) {
    throw new OrderError("Cart changed after the preview. Preview again.");
  }
  if (p.total > HIGH_VALUE && !confirmHighValue) {
    throw new OrderError(`Total is Rs ${p.total}, above Rs ${HIGH_VALUE}. Ask the user again, then set confirmHighValue.`);
  }

  // all or nothing: use the id once, create the order, empty the cart
  return db.transaction(async (tx) => {
    const claimed = await tx.update(previews).set({ usedAt: new Date() })
      .where(and(eq(previews.id, p.id), isNull(previews.usedAt)))
      .returning({ id: previews.id });
    if (!claimed.length) throw new OrderError("Confirmation id already used");

    const [order] = await tx.insert(orders)
      .values({ userId: user.id, restaurantId: p.restaurantId, items: p.items, total: p.total, etaMinutes: p.etaMinutes })
      .returning();
    await tx.delete(cartItems).where(eq(cartItems.userId, user.id));
    return { orderId: order.id, status: "PLACED" as const, total: order.total, etaMinutes: order.etaMinutes };
  });
}

async function ownOrder(user: User, orderId: string) {
  const [o] = isUuid(orderId)
    ? await db.select().from(orders).where(and(eq(orders.id, orderId), eq(orders.userId, user.id)))
    : [];
  if (!o) throw new OrderError("Order not found");
  return o;
}

export async function trackOrder(user: User, orderId: string) {
  const o = await ownOrder(user, orderId);
  return { orderId: o.id, status: orderStatus(o, STEP_SECONDS), items: o.items, total: o.total, etaMinutes: o.etaMinutes };
}

export async function cancelOrder(user: User, orderId: string) {
  const o = await ownOrder(user, orderId);
  const status = orderStatus(o, STEP_SECONDS);
  if (status !== "PLACED" && status !== "ACCEPTED") throw new OrderError(`Cannot cancel: order is ${status}`);
  await db.update(orders).set({ cancelledAt: new Date() }).where(eq(orders.id, o.id));
  return { orderId: o.id, status: "CANCELLED" as const };
}
