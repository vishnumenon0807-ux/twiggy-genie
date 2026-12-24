import { z } from "zod";

// Output schemas for the MCP tools: what each tool returns when it works.
// Clients see these in tools/list, and the MCP SDK checks every result
// against them before sending it. Refusals (isError) are not checked.

const vegType = z.enum(["veg", "egg", "nonveg"]);
const timestamp = z.string().describe("ISO 8601 time");
const rupees = z.number().int();
const minutes = z.number().int();

const search = z.object({
  city: z.string(),
  count: z.number().int(),
  results: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      cuisine: z.string(),
      rating: z.number(),
      priceBand: z.number().int(),
      isOpen: z.boolean(),
      openHours: z.string(),
      distanceKm: z.number(),
      etaMinutes: minutes.describe("Fastest matching dish"),
      cheapestPrice: rupees.describe("Cheapest matching dish"),
      matchingDishCount: z.number().int(),
      sampleDishes: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
          price: rupees,
          vegType,
          spiceLevel: z.number().int(),
          etaMinutes: minutes,
        })
      ),
    })
  ),
});

const menu = z.object({
  restaurant: z.object({
    id: z.string(),
    name: z.string(),
    city: z.string(),
    cuisine: z.string(),
    rating: z.number(),
    priceBand: z.number().int(),
    isOpen: z.boolean(),
    openHours: z.string(),
    distanceKm: z.number(),
    deliversToYou: z.boolean(),
  }),
  dishes: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      price: rupees,
      vegType,
      jainFriendly: z.boolean(),
      spiceLevel: z.number().int(),
      allergens: z.array(z.string()),
      rating: z.number(),
      etaMinutes: minutes,
      allowed: z.boolean(),
      blockedReason: z.string().nullable(),
    })
  ),
});

const cart = z.object({
  restaurant: z
    .object({ id: z.string(), name: z.string(), isOpen: z.boolean(), distanceKm: z.number() })
    .nullable()
    .describe("null when the cart is empty"),
  items: z.array(
    z.object({
      dishId: z.string(),
      name: z.string(),
      price: rupees,
      quantity: z.number().int(),
      lineTotal: rupees,
      vegType,
      spiceLevel: z.number().int(),
      allergens: z.array(z.string()),
    })
  ),
  itemCount: z.number().int(),
  subtotal: rupees,
  etaMinutes: minutes.nullable(),
});

const restaurantRef = z.object({ id: z.string(), name: z.string() });

const preview = z.object({
  confirmationId: z.string(),
  expiresAt: timestamp,
  restaurant: restaurantRef,
  items: z.array(
    z.object({ dishId: z.string(), name: z.string(), price: rupees, quantity: z.number().int(), lineTotal: rupees })
  ),
  total: rupees,
  etaMinutes: minutes,
  deliveryAddress: z.string(),
  budget: rupees,
  overBudget: z.boolean(),
  needsHighValueConfirm: z.boolean(),
  nextStep: z.string(),
});

const orderSummary = z.object({
  orderId: z.string(),
  status: z.enum(["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"]),
  canCancel: z.boolean(),
  restaurant: restaurantRef,
  total: rupees,
  deliveryAddress: z.string(),
  placedAt: timestamp,
  expectedDeliveryAt: timestamp,
  cancelledAt: timestamp.nullable(),
  timeline: z.array(z.object({ status: z.string(), at: timestamp, done: z.boolean() })),
});

const order = orderSummary.extend({
  items: z.array(z.object({ dishId: z.string(), name: z.string(), price: rupees, quantity: z.number().int() })),
});

export const TOOL_OUTPUTS: Record<string, z.ZodObject> = {
  search_restaurants: search,
  get_menu: menu,
  add_allergy: z.object({ allergens: z.array(z.string()), notLabelledOnMenus: z.array(z.string()) }),
  add_to_cart: cart,
  update_cart_item: cart,
  remove_from_cart: cart,
  clear_cart: cart,
  view_cart: cart,
  preview_order: preview,
  place_order: order,
  track_order: order,
  list_orders: z.object({
    usual: z.array(z.object({ restaurant: restaurantRef, timesOrdered: z.number().int(), items: order.shape.items })),
    orders: z.array(order),
  }),
  cancel_order: order,
};