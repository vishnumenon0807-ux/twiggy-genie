import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { restaurants, dishes } from "@/db/schema";
import { distanceKm, etaMinutes } from "@/lib/eta";
import { dishBlockReason } from "@/lib/guardrails";
import type { Diet, SearchFilters } from "@/lib/validation";

export type Restaurant = typeof restaurants.$inferSelect;
export type Dish = typeof dishes.$inferSelect;

// The parts of a user that search and menus need
export type Shopper = { city: string; lat: number; lng: number; diet: Diet; allergens: string[] };

const round1 = (n: number) => Math.round(n * 10) / 10;

export type SearchResult = {
  id: string;
  name: string;
  cuisine: string;
  rating: number;
  priceBand: number;
  isOpen: boolean;
  openHours: string;
  distanceKm: number;
  etaMinutes: number; // fastest matching dish
  cheapestPrice: number; // cheapest matching dish, rupees
  matchingDishCount: number;
  sampleDishes: { id: string; name: string; price: number; vegType: string; spiceLevel: number; etaMinutes: number }[];
};

// Pure ranking step: no database access, so it can be unit tested with the
// dataset files. A restaurant is returned only if at least one of its dishes
// passes the user's diet and allergen rules AND every filter.
export function rankRestaurants(user: Shopper, rows: Restaurant[], allDishes: Dish[], f: SearchFilters): SearchResult[] {
  const byRestaurant = new Map<string, Dish[]>();
  for (const d of allDishes) {
    const list = byRestaurant.get(d.restaurantId) ?? [];
    list.push(d);
    byRestaurant.set(d.restaurantId, list);
  }

  const q = f.query?.toLowerCase();
  const results: SearchResult[] = [];

  for (const r of rows) {
    if (r.city !== user.city) continue;
    if (!f.includeClosed && !r.isOpen) continue;
    if (f.cuisine && r.cuisine.toLowerCase() !== f.cuisine.toLowerCase()) continue;
    if (f.minRating !== undefined && r.rating < f.minRating) continue;

    const km = distanceKm(user, r);
    const restaurantMatches = !!q && (r.name.toLowerCase().includes(q) || r.cuisine.toLowerCase().includes(q));

    const matching = (byRestaurant.get(r.id) ?? []).filter((d) => {
      if (dishBlockReason(user, d) !== null) return false; // guardrail, always on
      if (f.vegOnly && d.vegType !== "veg") return false;
      if (f.maxPrice !== undefined && d.price > f.maxPrice) return false;
      if (f.minSpice !== undefined && d.spiceLevel < f.minSpice) return false;
      if (f.maxSpice !== undefined && d.spiceLevel > f.maxSpice) return false;
      if (f.maxEtaMinutes !== undefined && etaMinutes(d.prepMinutes, km) > f.maxEtaMinutes) return false;
      if (q && !restaurantMatches && !d.name.toLowerCase().includes(q)) return false;
      return true;
    });
    if (matching.length === 0) continue;

    // Show the dishes that fit the chosen order: the cheapest ones when sorting
    // by price, the quickest when sorting by time, otherwise the best rated
    const byChoice = {
      rating: (a: Dish, b: Dish) => b.rating - a.rating,
      eta: (a: Dish, b: Dish) => a.prepMinutes - b.prepMinutes,
      price: (a: Dish, b: Dish) => a.price - b.price,
    }[f.sort];
    const best = [...matching].sort(byChoice).slice(0, 3);
    results.push({
      id: r.id,
      name: r.name,
      cuisine: r.cuisine,
      rating: r.rating,
      priceBand: r.priceBand,
      isOpen: r.isOpen,
      openHours: r.openHours,
      distanceKm: round1(km),
      etaMinutes: Math.min(...matching.map((d) => etaMinutes(d.prepMinutes, km))),
      cheapestPrice: Math.min(...matching.map((d) => d.price)),
      matchingDishCount: matching.length,
      sampleDishes: best.map((d) => ({
        id: d.id,
        name: d.name,
        price: d.price,
        vegType: d.vegType,
        spiceLevel: d.spiceLevel,
        etaMinutes: etaMinutes(d.prepMinutes, km),
      })),
    });
  }

  const order = {
    rating: (a: SearchResult, b: SearchResult) => b.rating - a.rating,
    eta: (a: SearchResult, b: SearchResult) => a.etaMinutes - b.etaMinutes,
    price: (a: SearchResult, b: SearchResult) => a.cheapestPrice - b.cheapestPrice,
  }[f.sort];

  return results.sort(order).slice(0, f.limit);
}

// Search only the user's city. Descriptions are left out on purpose: some
// contain prompt injections, and search results go straight to the LLM.
export async function searchRestaurants(user: Shopper, f: SearchFilters) {
  const rows = await db.select().from(restaurants).where(eq(restaurants.city, user.city));
  if (rows.length === 0) return [];
  const dishRows = await db.select().from(dishes).where(inArray(dishes.restaurantId, rows.map((r) => r.id)));
  return rankRestaurants(user, rows, dishRows, f);
}

// Full menu with a safety verdict per dish, so a client can explain WHY a
// dish is unavailable instead of silently hiding it. The description is
// left out here too, for the same reason as in search.
export function buildMenu(user: Shopper, r: Restaurant, menuDishes: Dish[]) {
  const km = distanceKm(user, r);
  return {
    restaurant: {
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      rating: r.rating,
      priceBand: r.priceBand,
      isOpen: r.isOpen,
      openHours: r.openHours,
      distanceKm: round1(km),
      deliversToYou: r.city === user.city,
    },
    dishes: menuDishes.map((d) => {
      const blockedReason = dishBlockReason(user, d);
      return {
        id: d.id,
        name: d.name,
        price: d.price,
        vegType: d.vegType,
        jainFriendly: d.jainFriendly,
        spiceLevel: d.spiceLevel,
        allergens: d.allergens,
        rating: d.rating,
        etaMinutes: etaMinutes(d.prepMinutes, km),
        allowed: blockedReason === null,
        blockedReason,
      };
    }),
  };
}

export async function getMenu(user: Shopper, restaurantId: string) {
  const id = restaurantId.trim().toUpperCase(); // accept "r001"
  const [r] = await db.select().from(restaurants).where(eq(restaurants.id, id)).limit(1);
  if (!r) return null;
  const menuDishes = await db.select().from(dishes).where(eq(dishes.restaurantId, id)).orderBy(dishes.id);
  return buildMenu(user, r, menuDishes);
}