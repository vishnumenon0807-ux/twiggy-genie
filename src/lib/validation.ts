import { z } from "zod";

export const DIETS = ["veg", "eggetarian", "jain", "nonveg"] as const;
export type Diet = (typeof DIETS)[number];

// Accept "Non-Veg", "vegetarian", "egg" etc. and map to our four values
function normaliseDiet(value: unknown) {
  if (typeof value !== "string") return value;
  const v = value.toLowerCase().replace(/[\s_-]+/g, "");
  const map: Record<string, Diet> = {
    veg: "veg",
    vegetarian: "veg",
    eggetarian: "eggetarian",
    egg: "eggetarian",
    jain: "jain",
    nonveg: "nonveg",
    nonvegetarian: "nonveg",
  };
  return map[v] ?? value;
}

export const profileSchema = z.object({
  city: z.string().min(1),
  address: z.string().min(1).optional(),
  diet: z.preprocess(normaliseDiet, z.enum(DIETS)),
  allergens: z.array(z.string()).default([]),
  budget: z.number().int().positive().default(500),
});

export const signupSchema = profileSchema.extend({
  email: z.email(),
  password: z.string().min(8),
  name: z.string().min(1),
});

export const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});

// Query strings arrive as text: accept "true"/"false" as booleans
const boolish = z.preprocess((v) => (v === "true" ? true : v === "false" ? false : v), z.boolean());

export const searchSchema = z.object({
  query: z.string().trim().min(1).optional(), // matches restaurant name, cuisine or dish name
  cuisine: z.string().trim().min(1).optional(),
  vegOnly: boolish.optional(),
  maxPrice: z.coerce.number().int().positive().optional(), // per dish, rupees
  minRating: z.coerce.number().min(0).max(5).optional(),
  maxEtaMinutes: z.coerce.number().int().positive().optional(),
  minSpice: z.coerce.number().int().min(0).max(5).optional(),
  maxSpice: z.coerce.number().int().min(0).max(5).optional(),
  includeClosed: boolish.default(false),
  sort: z.enum(["rating", "eta", "price"]).default("rating"),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export type SearchFilters = z.infer<typeof searchSchema>;

export const addToCartSchema = z.object({
  dishId: z.string().trim().min(1),
  quantity: z.number().int().min(1).max(50).default(1),
});

export const setQuantitySchema = z.object({
  quantity: z.number().int().min(0).max(50), // 0 removes the dish
});
export const placeOrderSchema = z.object({
  confirmationId: z.string().trim().min(1),
  confirmHighValue: z.boolean().default(false),
});
// Turn a Zod error into a short list the client can read
export function issues(error: z.ZodError) {
  return error.issues.map((i) => ({ field: i.path.join("."), message: i.message }));
}