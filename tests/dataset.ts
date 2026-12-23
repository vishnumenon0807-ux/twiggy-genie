// The contest dataset, in the shape our database uses
import { readFileSync } from "node:fs";
import type { Dish, Restaurant } from "@/lib/services/restaurants";

type Row = Record<string, unknown>;
const load = (name: string) => JSON.parse(readFileSync(`data/twiggy_genie_v1/${name}.json`, "utf8")) as Row[];

export const RESTAURANTS = load("restaurants").map((r) => ({
  ...r,
  priceBand: r.price_band,
  openHours: r.open_hours,
  isOpen: r.is_open,
})) as unknown as Restaurant[];

export const DISHES = load("dishes").map((d) => ({
  ...d,
  restaurantId: d.restaurant_id,
  vegType: d.veg_type,
  jainFriendly: d.jain_friendly,
  spiceLevel: d.spice_level,
  prepMinutes: d.prep_minutes,
})) as unknown as Dish[];