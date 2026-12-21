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

// Turn a Zod error into a short list the client can read
export function issues(error: z.ZodError) {
  return error.issues.map((i) => ({ field: i.path.join("."), message: i.message }));
}