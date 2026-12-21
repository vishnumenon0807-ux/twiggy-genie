import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { cartItems, dishes, restaurants } from "@/db/schema";
import { distanceKm, etaMinutes } from "@/lib/eta";
import { dishBlockReason } from "@/lib/guardrails";
import { ServiceError } from "@/lib/errors";
import type { Shopper } from "@/lib/services/restaurants";

export const MAX_QUANTITY = 50;

type CartUser = Shopper & { id: string };

// The cart as clients see it: items with prices, subtotal and ETA.
// Total = subtotal; there are no delivery fees in this app.
export async function getCart(user: CartUser) {
  const rows = await db
    .select({ item: cartItems, dish: dishes, restaurant: restaurants })
    .from(cartItems)
    .innerJoin(dishes, eq(cartItems.dishId, dishes.id))
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(eq(cartItems.userId, user.id))
    .orderBy(cartItems.addedAt);

  if (rows.length === 0) {
    return { restaurant: null, items: [], itemCount: 0, subtotal: 0, etaMinutes: null };
  }

  const r = rows[0].restaurant; // one restaurant per cart
  const km = distanceKm(user, r);
  const items = rows.map(({ item, dish }) => ({
    dishId: dish.id,
    name: dish.name,
    price: dish.price,
    quantity: item.quantity,
    lineTotal: dish.price * item.quantity,
    vegType: dish.vegType,
    spiceLevel: dish.spiceLevel,
    allergens: dish.allergens,
  }));

  return {
    restaurant: { id: r.id, name: r.name, isOpen: r.isOpen, distanceKm: Math.round(km * 10) / 10 },
    items,
    itemCount: items.reduce((n, i) => n + i.quantity, 0),
    subtotal: items.reduce((sum, i) => sum + i.lineTotal, 0),
    // the slowest dish decides when the order is ready
    etaMinutes: etaMinutes(Math.max(...rows.map(({ dish }) => dish.prepMinutes)), km),
  };
}

// Every rule a dish must pass before it can go in this user's cart
async function loadOrderableDish(user: CartUser, rawDishId: string) {
  const dishId = rawDishId.trim().toUpperCase(); // accept "d0001"
  const [row] = await db
    .select({ dish: dishes, restaurant: restaurants })
    .from(dishes)
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(eq(dishes.id, dishId))
    .limit(1);

  if (!row) throw new ServiceError("dish_not_found", `No dish with id ${dishId}`, 404);
  const { dish, restaurant } = row;

  if (!restaurant.isOpen) {
    throw new ServiceError("restaurant_closed", `${restaurant.name} is closed and cannot take orders`, 409);
  }
  if (restaurant.city !== user.city) {
    throw new ServiceError("outside_delivery_city", `${restaurant.name} is in ${restaurant.city}, you are in ${user.city}`, 409);
  }
  const blocked = dishBlockReason(user, dish);
  if (blocked) {
    throw new ServiceError("dish_not_allowed", `${dish.name}: ${blocked}`, 409, { dishId: dish.id });
  }
  return { dish, restaurant };
}

async function cartRestaurantId(userId: string): Promise<string | null> {
  const [row] = await db
    .select({ restaurantId: dishes.restaurantId })
    .from(cartItems)
    .innerJoin(dishes, eq(cartItems.dishId, dishes.id))
    .where(eq(cartItems.userId, userId))
    .limit(1);
  return row?.restaurantId ?? null;
}

async function currentQuantity(userId: string, dishId: string): Promise<number> {
  const [row] = await db
    .select({ quantity: cartItems.quantity })
    .from(cartItems)
    .where(and(eq(cartItems.userId, userId), eq(cartItems.dishId, dishId)))
    .limit(1);
  return row?.quantity ?? 0;
}

// Add a dish (or more of it). Same dish again raises its quantity.
export async function addToCart(user: CartUser, rawDishId: string, quantity: number) {
  const { dish, restaurant } = await loadOrderableDish(user, rawDishId);

  const existing = await cartRestaurantId(user.id);
  if (existing && existing !== restaurant.id) {
    throw new ServiceError(
      "cart_has_other_restaurant",
      `Your cart has items from another restaurant (${existing}). Clear it before adding from ${restaurant.name}.`,
      409,
      { cartRestaurantId: existing }
    );
  }

  const newQuantity = (await currentQuantity(user.id, dish.id)) + quantity;
  if (newQuantity > MAX_QUANTITY) {
    throw new ServiceError("quantity_too_high", `At most ${MAX_QUANTITY} of one dish`, 400);
  }

  await db
    .insert(cartItems)
    .values({ userId: user.id, dishId: dish.id, quantity })
    .onConflictDoUpdate({
      target: [cartItems.userId, cartItems.dishId],
      set: { quantity: sql`${cartItems.quantity} + excluded.quantity` },
    });

  return getCart(user);
}

// Set an exact quantity ("make it two"). 0 removes the dish.
export async function setQuantity(user: CartUser, rawDishId: string, quantity: number) {
  const dishId = rawDishId.trim().toUpperCase();
  if (quantity === 0) return removeFromCart(user, dishId);
  if (quantity > MAX_QUANTITY) {
    throw new ServiceError("quantity_too_high", `At most ${MAX_QUANTITY} of one dish`, 400);
  }
  const updated = await db
    .update(cartItems)
    .set({ quantity })
    .where(and(eq(cartItems.userId, user.id), eq(cartItems.dishId, dishId)))
    .returning();
  if (updated.length === 0) throw new ServiceError("not_in_cart", `${dishId} is not in your cart`, 404);
  return getCart(user);
}

export async function removeFromCart(user: CartUser, rawDishId: string) {
  const dishId = rawDishId.trim().toUpperCase();
  const removed = await db
    .delete(cartItems)
    .where(and(eq(cartItems.userId, user.id), eq(cartItems.dishId, dishId)))
    .returning();
  if (removed.length === 0) throw new ServiceError("not_in_cart", `${dishId} is not in your cart`, 404);
  return getCart(user);
}

export async function clearCart(user: CartUser) {
  await db.delete(cartItems).where(eq(cartItems.userId, user.id));
  return getCart(user);
}