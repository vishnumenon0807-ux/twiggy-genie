import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { cartItems, dishes, restaurants, orderPreviews, orders, orderItems, type OrderLine } from "@/db/schema";
import { distanceKm, etaMinutes } from "@/lib/eta";
import { dishBlockReason } from "@/lib/guardrails";
import { ServiceError } from "@/lib/errors";
import { isUniqueViolation } from "@/lib/db-errors";
import { orderTimeline, statusAt, canCancel } from "@/lib/order-status";
import type { Shopper } from "@/lib/services/restaurants";

export const PREVIEW_TTL_MINUTES = 10;
export const HIGH_VALUE_THRESHOLD = 2000; // rupees: above this, ask again

type OrderUser = Shopper & { id: string; address: string; defaultBudget: number };

async function loadCartRows(userId: string) {
  return db
    .select({ item: cartItems, dish: dishes, restaurant: restaurants })
    .from(cartItems)
    .innerJoin(dishes, eq(cartItems.dishId, dishes.id))
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(eq(cartItems.userId, userId))
    .orderBy(cartItems.dishId);
}

// Fingerprint of the cart: any change in dishes, quantities or prices
// gives a different hash, so an old confirmation stops working.
function hashCart(rows: Awaited<ReturnType<typeof loadCartRows>>): string {
  const lines = rows.map(({ item, dish }) => `${dish.id}:${item.quantity}:${dish.price}`).sort();
  return createHash("sha256").update(lines.join("|")).digest("hex");
}

// Step 1 of ordering: check everything, price it, and hand back a
// confirmation id. Nothing is ordered yet.
export async function previewOrder(user: OrderUser) {
  const rows = await loadCartRows(user.id);
  if (rows.length === 0) throw new ServiceError("cart_empty", "Your cart is empty", 409);

  const restaurant = rows[0].restaurant;
  if (!restaurant.isOpen) {
    throw new ServiceError("restaurant_closed", `${restaurant.name} is closed and cannot take orders`, 409);
  }

  // Re-check every dish against the CURRENT profile (it may have changed
  // since the dish was added).
  for (const { dish } of rows) {
    const blocked = dishBlockReason(user, dish);
    if (blocked) throw new ServiceError("dish_not_allowed", `${dish.name}: ${blocked}`, 409, { dishId: dish.id });
  }

  const items: OrderLine[] = rows.map(({ item, dish }) => ({
    dishId: dish.id,
    name: dish.name,
    price: dish.price,
    quantity: item.quantity,
    lineTotal: dish.price * item.quantity,
  }));
  const total = items.reduce((sum, i) => sum + i.lineTotal, 0);
  const prep = Math.max(...rows.map(({ dish }) => dish.prepMinutes));
  const eta = etaMinutes(prep, distanceKm(user, restaurant));
  const needsHighValueConfirm = total > HIGH_VALUE_THRESHOLD;
  // An MCP client may not look at overBudget, so say it in words too
  const overBudgetNote = total > user.defaultBudget ? `Tell the user this is \u20b9${total - user.defaultBudget} over their usual budget of \u20b9${user.defaultBudget}. ` : "";

  const confirmationId = `cf_${randomBytes(9).toString("base64url")}`;
  const expiresAt = new Date(Date.now() + PREVIEW_TTL_MINUTES * 60_000);

  await db.insert(orderPreviews).values({
    id: confirmationId,
    userId: user.id,
    restaurantId: restaurant.id,
    cartHash: hashCart(rows),
    items,
    total,
    etaMinutes: eta,
    deliveryAddress: user.address, // only ever from the profile
    needsHighValueConfirm,
    expiresAt,
  });

  return {
    confirmationId,
    expiresAt,
    restaurant: { id: restaurant.id, name: restaurant.name },
    items,
    total,
    etaMinutes: eta,
    deliveryAddress: user.address,
    budget: user.defaultBudget,
    overBudget: total > user.defaultBudget,
    needsHighValueConfirm,
    nextStep: overBudgetNote + (needsHighValueConfirm
      ? `Total is above ₹${HIGH_VALUE_THRESHOLD}. Show this to the user and get an explicit second yes, then call place_order with confirmHighValue true.`
      : "Show this to the user. Only after they say yes, call place_order with this confirmationId."),
  };
}

// Step 2: place the order, only with a valid confirmation for the
// unchanged cart.
export async function placeOrder(user: OrderUser, confirmationId: string, confirmHighValue: boolean) {
  const [preview] = await db
    .select()
    .from(orderPreviews)
    .where(and(eq(orderPreviews.id, confirmationId), eq(orderPreviews.userId, user.id)))
    .limit(1);

  if (!preview) {
    throw new ServiceError("invalid_confirmation", "No such confirmation for you. Call preview_order first.", 404);
  }
  if (preview.usedAt) throw new ServiceError("confirmation_used", "This confirmation was already used", 409);
  if (preview.expiresAt < new Date()) {
    throw new ServiceError("confirmation_expired", "This confirmation expired. Call preview_order again.", 409);
  }

  const rows = await loadCartRows(user.id);
  if (rows.length === 0 || hashCart(rows) !== preview.cartHash) {
    throw new ServiceError("cart_changed", "The cart changed after the preview. Call preview_order again.", 409);
  }
  if (!rows[0].restaurant.isOpen) {
    throw new ServiceError("restaurant_closed", `${rows[0].restaurant.name} is closed and cannot take orders`, 409);
  }
  if (preview.needsHighValueConfirm && !confirmHighValue) {
    throw new ServiceError(
      "high_value_needs_confirmation",
      `Total ₹${preview.total} is above ₹${HIGH_VALUE_THRESHOLD}. Ask the user to confirm again, then retry with confirmHighValue true.`,
      409,
      { total: preview.total }
    );
  }

  const orderId = randomUUID();
  const prep = Math.max(...rows.map(({ dish }) => dish.prepMinutes));

  try {
    // One transaction: mark the confirmation used, create the order and
    // its items, empty the cart. All or nothing.
    await db.batch([
      db
        .update(orderPreviews)
        .set({ usedAt: new Date() })
        .where(and(eq(orderPreviews.id, preview.id), isNull(orderPreviews.usedAt))),
      db.insert(orders).values({
        id: orderId,
        userId: user.id,
        restaurantId: preview.restaurantId,
        previewId: preview.id,
        deliveryAddress: preview.deliveryAddress,
        total: preview.total,
        prepMinutes: prep,
        etaMinutes: preview.etaMinutes,
      }),
      db.insert(orderItems).values(
        preview.items.map((i) => ({ orderId, dishId: i.dishId, name: i.name, price: i.price, quantity: i.quantity }))
      ),
      db.delete(cartItems).where(eq(cartItems.userId, user.id)),
    ]);
  } catch (err) {
    // orders.preview_id is unique: a second place_order with the same
    // confirmation fails here even if both passed the checks above
    if (isUniqueViolation(err)) throw new ServiceError("confirmation_used", "This confirmation was already used", 409);
    throw err;
  }

  return trackOrder(user, orderId);
}

type OrderRow = typeof orders.$inferSelect;

function describe(order: OrderRow, restaurantName: string, now = new Date()) {
  const timeline = orderTimeline(order.placedAt, order.prepMinutes, order.etaMinutes);
  const status = statusAt(timeline, now, order.cancelledAt);
  return {
    orderId: order.id,
    status,
    canCancel: canCancel(status),
    restaurant: { id: order.restaurantId, name: restaurantName },
    total: order.total,
    deliveryAddress: order.deliveryAddress,
    placedAt: order.placedAt,
    expectedDeliveryAt: timeline[timeline.length - 1].at,
    cancelledAt: order.cancelledAt,
    timeline: timeline.map((s) => ({ ...s, done: status !== "CANCELLED" && s.at <= now })),
  };
}

export async function trackOrder(user: { id: string }, orderId: string) {
    // Postgres throws on a malformed uuid; treat it as an unknown order
  if (!z.uuid().safeParse(orderId).success) throw new ServiceError("order_not_found", "No such order for you", 404);
  const [row] = await db
    .select({ order: orders, restaurantName: restaurants.name })
    .from(orders)
    .innerJoin(restaurants, eq(orders.restaurantId, restaurants.id))
    .where(and(eq(orders.id, orderId), eq(orders.userId, user.id))) // only your own orders
    .limit(1);
  if (!row) throw new ServiceError("order_not_found", "No such order for you", 404);

  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, orderId));
  return {
    ...describe(row.order, row.restaurantName),
    items: items.map((i) => ({ dishId: i.dishId, name: i.name, price: i.price, quantity: i.quantity })),
  };
}

export async function listOrders(user: { id: string }) {
  const rows = await db
    .select({ order: orders, restaurantName: restaurants.name })
    .from(orders)
    .innerJoin(restaurants, eq(orders.restaurantId, restaurants.id))
    .where(eq(orders.userId, user.id))
    .orderBy(desc(orders.placedAt))
    .limit(20);
  if (rows.length === 0) return [];

  const items = await db.select().from(orderItems).where(inArray(orderItems.orderId, rows.map((r) => r.order.id)));
  return rows.map((r) => ({
    ...describe(r.order, r.restaurantName),
    items: items
      .filter((i) => i.orderId === r.order.id)
      .map((i) => ({ dishId: i.dishId, name: i.name, price: i.price, quantity: i.quantity })),
  }));
}

type PastOrder = Awaited<ReturnType<typeof listOrders>>[number];

// What "my usual" means: the same dishes in the same quantities, ordered most
// often. On a tie the newest wins, because past orders come newest first.
// Code counts, so Genie never has to guess from a restaurant and a total.
export function usualOrders(past: PastOrder[]) {
  const meals = new Map<string, { restaurant: PastOrder["restaurant"]; timesOrdered: number; items: PastOrder["items"] }>();
  for (const { status, restaurant, items } of past) {
    if (status === "CANCELLED") continue;
    const key = items.map((i) => `${i.dishId} x${i.quantity}`).sort().join(", ");
    const meal = meals.get(key) ?? { restaurant, timesOrdered: 0, items };
    meals.set(key, { ...meal, timesOrdered: meal.timesOrdered + 1 });
  }
  return [...meals.values()].sort((a, b) => b.timesOrdered - a.timesOrdered);
}

export async function cancelOrder(user: { id: string }, orderId: string) {
  const current = await trackOrder(user, orderId);
  if (!current.canCancel) {
    throw new ServiceError("cannot_cancel", `Order is ${current.status}; it can only be cancelled before preparing starts`, 409);
  }
  await db
    .update(orders)
    .set({ cancelledAt: new Date() })
    .where(and(eq(orders.id, orderId), eq(orders.userId, user.id), isNull(orders.cancelledAt)));
  return trackOrder(user, orderId);
}