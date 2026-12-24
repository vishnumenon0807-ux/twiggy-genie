// The ordering rules, against a real Postgres with our own migrations
import type { UIMessage } from "ai";
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/db", () => import("./db"));

import { db } from "@/db";
import { dishes, orderPreviews, restaurants } from "@/db/schema";
import { genieTools } from "@/lib/agent/tools";
import type { User } from "@/lib/auth";
import { addToCart, clearCart, getCart, setQuantity } from "@/lib/services/cart";
import { cancelOrder, placeOrder, previewOrder, trackOrder } from "@/lib/services/orders";
import { createUser } from "@/lib/services/users";
import { DISHES, RESTAURANTS } from "./dataset";

const kitchen = RESTAURANTS.find((r) => r.city === "Bengaluru" && r.isOpen && safeDishes(r.id).length > 0)!;
const other = RESTAURANTS.find((r) => r.city === "Bengaluru" && r.isOpen && r.id !== kitchen.id && safeDishes(r.id).length > 0)!;
const food = safeDishes(kitchen.id)[0];

function safeDishes(restaurantId: string) {
  return DISHES.filter((d) => d.restaurantId === restaurantId && d.vegType === "veg" && !d.allergens.includes("peanut"));
}

const newUser = (email: string) =>
  createUser({ email, passwordHash: "x", name: "Test", city: "Bengaluru", address: "12 MG Road", diet: "veg", allergens: ["peanut"], budget: 500 });

const refused = (code: string) => expect.objectContaining({ code });

let user: User;
let stranger: User;

beforeAll(async () => {
  await db.insert(restaurants).values(RESTAURANTS);
  for (let i = 0; i < DISHES.length; i += 500) await db.insert(dishes).values(DISHES.slice(i, i + 500));
  user = await newUser("a@test.dev");
  stranger = await newUser("b@test.dev");
}, 60_000);

beforeEach(() => clearCart(user));

describe("cart", () => {
  it("refuses a dish with the user's allergen", async () => {
    const peanut = DISHES.find((d) => d.allergens.includes("peanut") && RESTAURANTS.find((r) => r.id === d.restaurantId)!.city === "Bengaluru")!;
    await expect(addToCart(user, peanut.id, 1)).rejects.toEqual(refused("dish_not_allowed"));
    expect((await getCart(user)).itemCount).toBe(0);
  });

  it("holds one restaurant at a time", async () => {
    await addToCart(user, food.id, 1);
    await expect(addToCart(user, safeDishes(other.id)[0].id, 1)).rejects.toEqual(refused("cart_has_other_restaurant"));
  });
});

describe("confirming an order", () => {
  it("previews, then places once, to the address in the profile", async () => {
    await addToCart(user, food.id, 2);
    const preview = await previewOrder(user);
    expect(preview.total).toBe(food.price * 2);

    const order = await placeOrder(user, preview.confirmationId, false);
    expect(order).toMatchObject({ total: food.price * 2, deliveryAddress: "12 MG Road", status: "PLACED" });
    expect((await getCart(user)).itemCount).toBe(0);
    await expect(placeOrder(user, preview.confirmationId, false)).rejects.toEqual(refused("confirmation_used"));
  });

  it("says in words when the bill is over the usual budget", async () => {
    await addToCart(user, food.id, 1);
    expect((await previewOrder({ ...user, defaultBudget: 5000 })).nextStep).not.toContain("budget");
    expect((await previewOrder({ ...user, defaultBudget: 10 })).nextStep).toContain(`\u20b9${food.price - 10} over their usual budget of \u20b910`);
  });

  it("refuses an id that was made up, or that belongs to someone else", async () => {
    await addToCart(user, food.id, 1);
    const { confirmationId } = await previewOrder(user);
    await expect(placeOrder(user, "cf_made_up", false)).rejects.toEqual(refused("invalid_confirmation"));
    await expect(placeOrder(stranger, confirmationId, false)).rejects.toEqual(refused("invalid_confirmation"));
  });

  it("refuses if the cart changed after the preview", async () => {
    await addToCart(user, food.id, 1);
    const { confirmationId } = await previewOrder(user);
    await setQuantity(user, food.id, 2);
    await expect(placeOrder(user, confirmationId, false)).rejects.toEqual(refused("cart_changed"));
  });

  it("refuses an old preview", async () => {
    await addToCart(user, food.id, 1);
    const { confirmationId } = await previewOrder(user);
    await db.update(orderPreviews).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(orderPreviews.id, confirmationId));
    await expect(placeOrder(user, confirmationId, false)).rejects.toEqual(refused("confirmation_expired"));
  });

  it("needs a second yes above ₹2,000", async () => {
    await addToCart(user, food.id, Math.ceil(2001 / food.price));
    const { confirmationId } = await previewOrder(user);
    await expect(placeOrder(user, confirmationId, false)).rejects.toEqual(refused("high_value_needs_confirmation"));
    expect(await placeOrder(user, confirmationId, true)).toHaveProperty("orderId");
  });
});

describe("after ordering", () => {
  it("lets only the owner track and cancel", async () => {
    await addToCart(user, food.id, 1);
    const { confirmationId } = await previewOrder(user);
    const { orderId } = await placeOrder(user, confirmationId, false);

    await expect(trackOrder(stranger, orderId)).rejects.toEqual(refused("order_not_found"));
    await expect(cancelOrder(stranger, orderId)).rejects.toEqual(refused("order_not_found"));
    expect((await cancelOrder(user, orderId)).status).toBe("CANCELLED");
  });
});

// Genie's own rules: what counts as a yes depends on the conversation
describe("Genie's ordering tools", () => {
  type Output = Record<string, unknown>;

  // One turn: the user says yes, then Genie calls these tools in order.
  // Returns their outputs and adds the turn to the history, as the browser would.
  async function turn(history: UIMessage[], ...names: string[]): Promise<Output[]> {
    history.push({ id: `${history.length}`, role: "user", parts: [{ type: "text", text: "Yes" }] });
    const tools = genieTools(user, history);
    const outputs: Output[] = [];
    for (const name of names) {
      const options = { toolCallId: name, messages: [], context: {} } as never;
      outputs.push((await tools[name].execute!({}, options)) as Output);
    }
    const parts = names.map((name, i) => ({ type: `tool-${name}`, toolCallId: `${i}`, state: "output-available", input: {}, output: outputs[i] }));
    history.push({ id: `${history.length}`, role: "assistant", parts: parts as UIMessage["parts"] });
    return outputs;
  }

  it("cannot order in the same turn as the preview", async () => {
    await addToCart(user, food.id, 1);
    const history: UIMessage[] = [];
    const [, placed] = await turn(history, "preview_order", "place_order");
    expect(placed.error).toBe("user_has_not_confirmed");
    const [afterYes] = await turn(history, "place_order");
    expect(afterYes).toHaveProperty("orderId");
  });

  it("cannot give itself the second yes", async () => {
    await addToCart(user, food.id, Math.ceil(2001 / food.price));
    const history: UIMessage[] = [];
    await turn(history, "preview_order");
    const tries = await turn(history, "place_order", "place_order");
    expect(tries.map((t) => t.error)).toEqual(["high_value_needs_confirmation", "high_value_needs_confirmation"]);
    const [afterSecondYes] = await turn(history, "place_order");
    expect(afterSecondYes).toHaveProperty("orderId");
  });

  it("cannot order without a preview", async () => {
    const [placed] = await turn([], "place_order");
    expect(placed.error).toBe("no_preview");
  });

  it("gives Genie the time and price of each dish, not the restaurant's best", async () => {
    const [found] = await turn([], "search_restaurants");
    const results = found.results as { sampleDishes: { etaMinutes: number }[] }[];
    expect(results.length).toBeGreaterThan(0);
    for (const r of results) {
      expect(r).not.toHaveProperty("etaMinutes");
      expect(r).not.toHaveProperty("cheapestPrice");
      expect(r.sampleDishes[0].etaMinutes).toBeGreaterThan(0);
    }
  });
});
