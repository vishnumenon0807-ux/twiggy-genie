import { readFileSync } from "node:fs";
import { count, sql } from "drizzle-orm";
import { db } from "../src/db";
import { restaurants, dishes } from "../src/db/schema";

// Shapes of the dataset JSON (snake_case, as given)
type RawRestaurant = {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
};

type RawDish = {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
};

const DATA_DIR = "data/twiggy_genie_v1";

function load<T>(file: string): T[] {
  return JSON.parse(readFileSync(`${DATA_DIR}/${file}`, "utf8")) as T[];
}

async function main() {
  const rawRestaurants = load<RawRestaurant>("restaurants.json");
  const rawDishes = load<RawDish>("dishes.json");

  // Fail loudly if the files are not what we expect
  if (rawRestaurants.length !== 120 || rawDishes.length !== 3000) {
    throw new Error(`Unexpected counts: ${rawRestaurants.length} restaurants, ${rawDishes.length} dishes`);
  }

  // Upsert: insert new rows, update existing ones by id. Safe to rerun,
  // and never deletes dishes that carts or orders point to.
  await db.insert(restaurants).values(
    rawRestaurants.map((r) => ({
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      description: r.description,
      lat: r.lat,
      lng: r.lng,
      rating: r.rating,
      openHours: r.open_hours,
      isOpen: r.is_open,
      priceBand: r.price_band,
    }))
  ).onConflictDoUpdate({
    target: restaurants.id,
    set: {
      name: sql`excluded.name`,
      city: sql`excluded.city`,
      cuisine: sql`excluded.cuisine`,
      description: sql`excluded.description`,
      lat: sql`excluded.lat`,
      lng: sql`excluded.lng`,
      rating: sql`excluded.rating`,
      openHours: sql`excluded.open_hours`,
      isOpen: sql`excluded.is_open`,
      priceBand: sql`excluded.price_band`,
    },
  });

  // 3,000 rows in batches of 500 to keep each request small
  const BATCH = 500;
  for (let i = 0; i < rawDishes.length; i += BATCH) {
    await db.insert(dishes).values(
      rawDishes.slice(i, i + BATCH).map((d) => ({
        id: d.id,
        restaurantId: d.restaurant_id,
        name: d.name,
        vegType: d.veg_type,
        jainFriendly: d.jain_friendly,
        spiceLevel: d.spice_level,
        allergens: d.allergens,
        price: d.price,
        prepMinutes: d.prep_minutes,
        rating: d.rating,
      }))
    ).onConflictDoUpdate({
      target: dishes.id,
      set: {
        restaurantId: sql`excluded.restaurant_id`,
        name: sql`excluded.name`,
        vegType: sql`excluded.veg_type`,
        jainFriendly: sql`excluded.jain_friendly`,
        spiceLevel: sql`excluded.spice_level`,
        allergens: sql`excluded.allergens`,
        price: sql`excluded.price`,
        prepMinutes: sql`excluded.prep_minutes`,
        rating: sql`excluded.rating`,
      },
    });
  }

  const [r] = await db.select({ n: count() }).from(restaurants);
  const [d] = await db.select({ n: count() }).from(dishes);
  console.log(`Seeded ${r.n} restaurants and ${d.n} dishes`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});