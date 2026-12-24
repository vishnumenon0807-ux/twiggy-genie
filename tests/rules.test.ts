// Rules that need no database: diet, allergies, search, delivery time, status
import { describe, expect, it } from "vitest";
import { normaliseAllergens } from "@/lib/allergens";
import { distanceKm, etaMinutes, travelMinutes } from "@/lib/eta";
import { dishBlockReason } from "@/lib/guardrails";
import { canCancel, orderTimeline, statusAt } from "@/lib/order-status";
import { rankRestaurants, type Shopper } from "@/lib/services/restaurants";
import { searchSchema } from "@/lib/validation";
import { DISHES, RESTAURANTS } from "./dataset";

const dish = { vegType: "veg" as const, jainFriendly: true, allergens: [] as string[] };

describe("diet and allergies", () => {
  it("blocks a shared allergen, even for someone who eats everything", () => {
    expect(dishBlockReason({ diet: "nonveg", allergens: ["peanut"] }, { ...dish, allergens: ["peanut", "dairy"] })).toContain("peanut");
  });

  it.each([
    ["veg", "egg", false],
    ["veg", "nonveg", false],
    ["eggetarian", "egg", true],
    ["eggetarian", "nonveg", false],
    ["nonveg", "nonveg", true],
  ] as const)("%s user, %s dish: allowed is %s", (diet, vegType, allowed) => {
    expect(dishBlockReason({ diet, allergens: [] }, { ...dish, vegType }) === null).toBe(allowed);
  });

  it("gives Jain users only Jain-friendly dishes", () => {
    expect(dishBlockReason({ diet: "jain", allergens: [] }, dish)).toBeNull();
    expect(dishBlockReason({ diet: "jain", allergens: [] }, { ...dish, jainFriendly: false })).not.toBeNull();
  });

  it("understands other words for an allergen and never drops one it does not know", () => {
    expect(normaliseAllergens(["Nuts"])).toEqual(["peanut", "tree_nut"]);
    expect(normaliseAllergens([" Milk ", "prawns"])).toEqual(["dairy", "shellfish"]);
    expect(normaliseAllergens(["Sesame"])).toEqual(["sesame"]);
  });
});

describe("search on the contest dataset", () => {
  const user: Shopper = { city: "Bengaluru", lat: 12.9716, lng: 77.5946, diet: "veg", allergens: ["peanut"] };
  const search = (filters: object, shopper = user) => rankRestaurants(shopper, RESTAURANTS, DISHES, searchSchema.parse({ limit: 50, ...filters }));

  it("never shows a dish the user must not eat, for any diet or allergen", () => {
    const byId = new Map(DISHES.map((d) => [d.id, d]));
    for (const diet of ["veg", "eggetarian", "jain", "nonveg"] as const) {
      for (const allergen of ["peanut", "tree_nut", "dairy", "gluten", "egg", "soy", "shellfish"]) {
        const shopper = { ...user, diet, allergens: [allergen] };
        for (const shown of search({}, shopper).flatMap((r) => r.sampleDishes)) {
          expect(dishBlockReason(shopper, byId.get(shown.id)!)).toBeNull();
        }
      }
    }
  });

  it("applies price, spice and time together", () => {
    const results = search({ maxPrice: 300, minSpice: 3, maxEtaMinutes: 30 });
    expect(results.length).toBeGreaterThan(0);
    for (const d of results.flatMap((r) => r.sampleDishes)) {
      expect(d.price).toBeLessThanOrEqual(300);
      expect(d.spiceLevel).toBeGreaterThanOrEqual(3);
      expect(d.etaMinutes).toBeLessThanOrEqual(30);
    }
  });

  it("hides closed restaurants and sorts as asked", () => {
    const results = search({ sort: "eta" });
    expect(results.every((r) => r.isOpen)).toBe(true);
    const etas = results.map((r) => r.etaMinutes);
    expect(etas).toEqual([...etas].sort((a, b) => a - b));
  });

  it("shows the cheapest dishes when sorting by price", () => {
    for (const r of search({ sort: "price" })) expect(r.sampleDishes[0].price).toBe(r.cheapestPrice);
  });
});

describe("delivery time", () => {
  it("adds cooking, travel at 20 km/h and 5 minutes for handover", () => {
    expect(travelMinutes(4)).toBe(17); // 12 minutes of travel + 5
    expect(etaMinutes(20, 4)).toBe(37);
  });

  it("measures distance on the globe", () => {
    // Bengaluru to Chennai is about 290 km in a straight line
    const km = distanceKm({ lat: 12.9716, lng: 77.5946 }, { lat: 13.0827, lng: 80.2707 });
    expect(km).toBeGreaterThan(280);
    expect(km).toBeLessThan(300);
  });
});

describe("order status", () => {
  const placed = new Date("2026-12-23T12:00:00Z");
  const timeline = orderTimeline(placed, 20, 37, 1);
  const after = (minutes: number) => new Date(placed.getTime() + minutes * 60_000);

  it.each([
    [0, "PLACED"],
    [1, "ACCEPTED"],
    [2, "PREPARING"],
    [22, "OUT_FOR_DELIVERY"],
    [39, "DELIVERED"],
  ])("after %i minutes it is %s", (minutes, status) => {
    expect(statusAt(timeline, after(minutes), null)).toBe(status);
  });

  it("can be cancelled only before cooking starts", () => {
    expect(canCancel("ACCEPTED")).toBe(true);
    expect(canCancel("PREPARING")).toBe(false);
    expect(statusAt(timeline, after(30), after(1))).toBe("CANCELLED");
  });
});