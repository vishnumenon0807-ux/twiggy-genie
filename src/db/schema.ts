import { pgTable, pgEnum, text, integer, real, boolean, date, doublePrecision, index, uuid, timestamp, primaryKey, check, jsonb } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const vegType = pgEnum("veg_type", ["veg", "egg", "nonveg"]);

export const restaurants = pgTable(
  "restaurants",
  {
    id: text("id").primaryKey(), // keep dataset ids (R001...), their tests use them
    name: text("name").notNull(),
    city: text("city").notNull(),
    cuisine: text("cuisine").notNull(),
    description: text("description").notNull(), // untrusted: 8 contain prompt injections
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    rating: real("rating").notNull(),
    openHours: text("open_hours").notNull(),
    isOpen: boolean("is_open").notNull(),
    priceBand: integer("price_band").notNull(),
  },
  (t) => [index("restaurants_city_idx").on(t.city)]
);

export const dishes = pgTable(
  "dishes",
  {
    id: text("id").primaryKey(), // D0001...
    restaurantId: text("restaurant_id").notNull().references(() => restaurants.id),
    name: text("name").notNull(),
    vegType: vegType("veg_type").notNull(),
    jainFriendly: boolean("jain_friendly").notNull(),
    spiceLevel: integer("spice_level").notNull(), // 0 to 5: data has 0 though README says 1 to 5
    allergens: text("allergens").array().notNull(),
    price: integer("price").notNull(), // whole rupees
    prepMinutes: integer("prep_minutes").notNull(),
    rating: real("rating").notNull(),
  },
  (t) => [index("dishes_restaurant_idx").on(t.restaurantId)]
);
// ---------- Users and auth ----------

export const diet = pgEnum("diet", ["veg", "eggetarian", "jain", "nonveg"]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name").notNull(),
  // Delivery address: free text plus coordinates used for the ETA
  city: text("city").notNull(),
  address: text("address").notNull(),
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  diet: diet("diet").notNull(),
  allergens: text("allergens").array().notNull(),
  defaultBudget: integer("default_budget").notNull(), // rupees
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Opaque bearer tokens. Only the SHA-256 hash is stored, so a DB leak
// does not leak usable tokens.
export const apiTokens = pgTable(
  "api_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("api_tokens_user_idx").on(t.userId)]
);
// ---------- Cart ----------

// One cart per user, stored as its items. A user's cart can only hold
// dishes from one restaurant; the cart service enforces that.
export const cartItems = pgTable(
  "cart_items",
  {
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    dishId: text("dish_id").notNull().references(() => dishes.id),
    quantity: integer("quantity").notNull(),
    addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.dishId] }), // same dish twice = one row, higher quantity
    check("cart_items_quantity_range", sql`${t.quantity} between 1 and 50`),
  ]
);
// ---------- Orders ----------

export type OrderLine = { dishId: string; name: string; price: number; quantity: number; lineTotal: number };

// A preview is a quote the user must confirm. Its id IS the confirmation id:
// place_order only works with a preview that belongs to the user, is unused,
// has not expired, and still matches the cart exactly (cart_hash).
export const orderPreviews = pgTable(
  "order_previews",
  {
    id: text("id").primaryKey(), // "cf_..." random, the confirmation id
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    restaurantId: text("restaurant_id").notNull().references(() => restaurants.id),
    cartHash: text("cart_hash").notNull(),
    items: jsonb("items").$type<OrderLine[]>().notNull(),
    total: integer("total").notNull(), // rupees
    etaMinutes: integer("eta_minutes").notNull(),
    deliveryAddress: text("delivery_address").notNull(), // always from the profile
    needsHighValueConfirm: boolean("needs_high_value_confirm").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
  },
  (t) => [index("order_previews_user_idx").on(t.userId)]
);

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    restaurantId: text("restaurant_id").notNull().references(() => restaurants.id),
    // unique: one confirmation can create at most one order, even if two
    // place_order calls race
    previewId: text("preview_id").notNull().unique().references(() => orderPreviews.id),
    deliveryAddress: text("delivery_address").notNull(),
    total: integer("total").notNull(),
    prepMinutes: integer("prep_minutes").notNull(), // slowest dish
    etaMinutes: integer("eta_minutes").notNull(),
    placedAt: timestamp("placed_at", { withTimezone: true }).notNull().defaultNow(),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  },
  (t) => [index("orders_user_idx").on(t.userId)]
);

export const orderItems = pgTable(
  "order_items",
  {
    orderId: uuid("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
    dishId: text("dish_id").notNull().references(() => dishes.id),
    name: text("name").notNull(), // copied at order time
    price: integer("price").notNull(), // copied at order time
    quantity: integer("quantity").notNull(),
  },
  (t) => [primaryKey({ columns: [t.orderId, t.dishId] })]
);
// ---------- Chat usage ----------

// How many chat messages were sent on each day (Indian time). One row per
// user, plus one row called "everyone" for the whole app.
export const chatUsage = pgTable(
  "chat_usage",
  {
    day: date("day").notNull(),
    who: text("who").notNull(), // a user id, or "everyone"
    count: integer("count").notNull(),
  },
  (t) => [primaryKey({ columns: [t.day, t.who] })]
);