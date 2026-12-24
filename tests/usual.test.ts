// "My usual": worked out from past orders by code, not guessed by the model
import { beforeAll, expect, it, vi } from "vitest";

vi.mock("@/db", () => import("./db"));

import { db } from "@/db";
import { dishes, restaurants } from "@/db/schema";
import { addToCart } from "@/lib/services/cart";
import { cancelOrder, listOrders, placeOrder, previewOrder, usualOrders } from "@/lib/services/orders";
import { createUser } from "@/lib/services/users";
import { TOOL_OUTPUTS } from "@/lib/tool-outputs";
import { runTool, TOOLS } from "@/lib/tools";
import { DISHES, RESTAURANTS } from "./dataset";

const kitchen = RESTAURANTS.find((r) => r.city === "Bengaluru" && r.isOpen && menuOf(r.id).length > 1)!;
const [favourite, other] = menuOf(kitchen.id);

function menuOf(restaurantId: string) {
  return DISHES.filter((d) => d.restaurantId === restaurantId && d.vegType === "veg");
}

let user: Awaited<ReturnType<typeof createUser>>;

async function order(dishId: string, quantity: number) {
  await addToCart(user, dishId, quantity);
  const { confirmationId } = await previewOrder(user);
  return placeOrder(user, confirmationId, true);
}

beforeAll(async () => {
  await db.insert(restaurants).values(RESTAURANTS);
  for (let i = 0; i < DISHES.length; i += 500) await db.insert(dishes).values(DISHES.slice(i, i + 500));
  user = await createUser({ email: "u@test.dev", passwordHash: "x", name: "Test", city: "Bengaluru", address: "12 MG Road", diet: "veg", allergens: [], budget: 500 });
}, 60_000);

it("is empty for someone who never ordered", async () => {
  expect(usualOrders(await listOrders(user))).toEqual([]);
});

it("is the meal ordered most often, with its dishes, not the newest one", async () => {
  await order(favourite.id, 2);
  await order(favourite.id, 2);
  await order(other.id, 1);
  await cancelOrder(user, (await order(other.id, 1)).orderId); // a cancelled order does not count

  const past = await listOrders(user);
  expect(past.every((o) => o.items.length === 1)).toBe(true);
  expect(usualOrders(past).map((u) => [u.items[0].dishId, u.items[0].quantity, u.timesOrdered])).toEqual([
    [favourite.id, 2, 2],
    [other.id, 1, 1],
  ]);
});

it("reaches Genie and MCP clients in the promised shape", async () => {
  const output = await runTool(TOOLS.find((t) => t.name === "list_orders")!, user, {});
  expect(TOOL_OUTPUTS.list_orders.safeParse(JSON.parse(JSON.stringify(output))).error).toBeUndefined();
  expect(output.usual).toHaveLength(2);
});