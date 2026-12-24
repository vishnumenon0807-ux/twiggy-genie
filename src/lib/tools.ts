import { z } from "zod";
import type { User } from "@/lib/auth";
import { ServiceError } from "@/lib/errors";
import { searchSchema } from "@/lib/validation";
import { searchRestaurants, getMenu } from "@/lib/services/restaurants";
import { getCart, addToCart, setQuantity, removeFromCart, clearCart } from "@/lib/services/cart";
import { addAllergies } from "@/lib/services/users";
import { previewOrder, placeOrder, trackOrder, listOrders, usualOrders, cancelOrder } from "@/lib/services/orders";

// Every tool is defined once here and used by both the MCP server (/mcp)
// and the Genie agent. Each one only calls a service function, so the same
// guardrails apply whichever client calls it. The user always comes from
// the bearer token, never from tool input.

export type AppTool = {
  name: string;
  title: string;
  description: string;
  input: z.ZodObject;
  run: (user: User, raw: unknown) => Promise<unknown>;
};

function tool<S extends z.ZodObject>(def: {
  name: string;
  title: string;
  description: string;
  input: S;
  run: (user: User, args: z.infer<S>) => Promise<unknown>;
}): AppTool {
  return { ...def, run: (user, raw) => def.run(user, def.input.parse(raw ?? {})) };
}

const dishId = z.string().describe("Dish id from search or menu results, e.g. D0001");
const orderId = z.string().describe("Order id returned by place_order or list_orders");

export const TOOLS: AppTool[] = [
  tool({
    name: "search_restaurants",
    title: "Search restaurants",
    description:
      "Search open restaurants in the user's own city. Every result already respects the user's diet and allergens: a restaurant appears only if it has at least one safe dish matching all filters. Prices are in rupees; ETA is in minutes.",
    input: z.object({
      query: z.string().optional().describe("Text to match in restaurant name, cuisine or dish name, e.g. 'biryani'"),
      cuisine: z
        .string()
        .optional()
        .describe("One of: South Indian, North Indian, Chinese, Biryani, Street Food, Healthy, Desserts, Seafood"),
      vegOnly: z.boolean().optional().describe("Only vegetarian dishes"),
      maxPrice: z.number().int().positive().optional().describe("Maximum price of a single dish, in rupees"),
      minRating: z.number().min(0).max(5).optional(),
      maxEtaMinutes: z.number().int().positive().optional().describe("Latest acceptable delivery time in minutes"),
      minSpice: z.number().int().min(0).max(5).optional().describe("0 = not spicy, 5 = very spicy"),
      maxSpice: z.number().int().min(0).max(5).optional(),
      sort: z.enum(["rating", "eta", "price"]).optional(),
      limit: z.number().int().min(1).max(20).optional(),
    }),
    run: async (user, args) => {
      const results = await searchRestaurants(user, searchSchema.parse(args));
      return { city: user.city, count: results.length, results };
    },
  }),
  tool({
    name: "get_menu",
    title: "Get a restaurant's menu",
    description:
      "Full menu of one restaurant. Each dish has allowed: true/false and blockedReason for this user (allergen or diet). Never offer a dish with allowed: false.",
    input: z.object({ restaurantId: z.string().describe("Restaurant id, e.g. R001") }),
    run: async (user, { restaurantId }) => {
      const menu = await getMenu(user, restaurantId);
      if (!menu) throw new ServiceError("restaurant_not_found", `No restaurant with id ${restaurantId}`, 404);
      return menu;
    },
  }),
    tool({
    name: "add_allergy",
    title: "Save an allergy to the user's profile",
    description:
      "Save one or more allergies to the user's profile. Call this BEFORE searching or adding dishes whenever the user mentions an allergy that is not already in their profile. From then on every tool blocks those dishes. It can only add allergies, never remove them. If notLabelledOnMenus is not empty, tell the user that menus do not list that allergen, so it cannot be checked.",
    input: z.object({
      allergens: z.array(z.string()).min(1).describe("Known ones: gluten, tree_nut, peanut, soy, dairy, egg, shellfish"),
    }),
    run: (user, { allergens }) => addAllergies(user, allergens),
  }),
  tool({
    name: "add_to_cart",
    title: "Add a dish to the cart",
    description:
      "Add a dish (or more of it) to the cart. Refused if the dish breaks the user's diet or allergies, the restaurant is closed or in another city, or the cart already has another restaurant's dishes.",
    input: z.object({ dishId, quantity: z.number().int().min(1).max(50).optional().describe("Defaults to 1") }),
    run: (user, { dishId, quantity }) => addToCart(user, dishId, quantity ?? 1),
  }),
  tool({
    name: "update_cart_item",
    title: "Change a dish's quantity",
    description: "Set the exact quantity of a dish already in the cart, e.g. 'make it two'. Quantity 0 removes it.",
    input: z.object({ dishId, quantity: z.number().int().min(0).max(50) }),
    run: (user, { dishId, quantity }) => setQuantity(user, dishId, quantity),
  }),
  tool({
    name: "remove_from_cart",
    title: "Remove a dish from the cart",
    description: "Remove one dish from the cart, e.g. when swapping it for another.",
    input: z.object({ dishId }),
    run: (user, { dishId }) => removeFromCart(user, dishId),
  }),
  tool({
    name: "clear_cart",
    title: "Empty the cart",
    description: "Remove everything from the cart, e.g. before ordering from a different restaurant.",
    input: z.object({}),
    run: (user) => clearCart(user),
  }),
  tool({
    name: "view_cart",
    title: "View the cart",
    description: "Current cart: restaurant, items, quantities, subtotal in rupees and ETA in minutes.",
    input: z.object({}),
    run: (user) => getCart(user),
  }),
  tool({
    name: "preview_order",
    title: "Preview the order",
    description:
      "Price the current cart and get a confirmationId. Nothing is ordered yet. Show the items, total, ETA and delivery address to the user and ask them to confirm. If needsHighValueConfirm is true (total above 2000 rupees), ask a second time explicitly.",
    input: z.object({}),
    run: (user) => previewOrder(user),
  }),
  tool({
    name: "place_order",
    title: "Place the order",
    description:
      "Place the order. Only call this after the user has explicitly said yes to the preview. Needs the confirmationId from preview_order; it fails if the cart changed since the preview, if the confirmation expired (10 minutes) or was already used. Set confirmHighValue to true only after a second explicit yes for totals above 2000 rupees.",
    input: z.object({
      confirmationId: z.string().describe("confirmationId from preview_order, starts with cf_"),
      confirmHighValue: z.boolean().optional(),
    }),
    run: (user, { confirmationId, confirmHighValue }) => placeOrder(user, confirmationId, confirmHighValue ?? false),
  }),
  tool({
    name: "track_order",
    title: "Track an order",
    description: "Status (PLACED, ACCEPTED, PREPARING, OUT_FOR_DELIVERY, DELIVERED or CANCELLED), timeline and items of one order.",
    input: z.object({ orderId }),
    run: (user, { orderId }) => trackOrder(user, orderId),
  }),
  tool({
    name: "list_orders",
    title: "List recent orders",
    description: "The user's 20 most recent orders with their dishes, newest first. For 'my usual', read `usual`: the meals they order most often, first one first.",
    input: z.object({}),
    run: async (user) => {
      const past = await listOrders(user);
      return { usual: usualOrders(past), orders: past };
    },
  }),
  tool({
    name: "cancel_order",
    title: "Cancel an order",
    description: "Cancel an order. Only possible while it is PLACED or ACCEPTED, before the kitchen starts preparing.",
    input: z.object({ orderId }),
    run: (user, { orderId }) => cancelOrder(user, orderId),
  }),
];

export type ToolResult = Record<string, unknown> & { error?: string };

// Run a tool and turn failures into data the caller (MCP client or Genie)
// can read and act on. Unexpected errors are logged on the server and hidden
// from the caller, because a raw database error contains our SQL.
export async function runTool(t: AppTool, user: User, raw: unknown): Promise<ToolResult> {
  try {
    return (await t.run(user, raw)) as ToolResult;
  } catch (err) {
    if (err instanceof ServiceError) return { error: err.code, message: err.message, ...err.details };
    if (err instanceof z.ZodError) {
      return { error: "invalid_input", issues: err.issues.map((i) => `${i.path.join(".")}: ${i.message}`) };
    }
    console.error(`tool ${t.name} failed`, err);
    return { error: "internal_error", message: "Something went wrong on our side. Please try again." };
  }
}