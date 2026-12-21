import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { CITY_CENTRES, type City } from "@/lib/cities";
import { normaliseAllergens } from "@/lib/allergens";
import type { Diet } from "@/lib/validation";

export type NewUserInput = {
  email: string;
  passwordHash: string;
  name: string;
  city: City;
  address?: string;
  diet: Diet;
  allergens: string[];
  budget: number;
};

export async function findUserByEmail(email: string) {
  const rows = await db.select().from(users).where(eq(users.email, email.toLowerCase())).limit(1);
  return rows[0] ?? null;
}

export async function createUser(input: NewUserInput) {
  const centre = CITY_CENTRES[input.city];
  const [user] = await db
    .insert(users)
    .values({
      email: input.email.toLowerCase(),
      passwordHash: input.passwordHash,
      name: input.name,
      city: input.city,
      address: input.address ?? `${input.city} city centre`,
      lat: centre.lat,
      lng: centre.lng,
      diet: input.diet,
      allergens: normaliseAllergens(input.allergens),
      defaultBudget: input.budget,
    })
    .returning();
  return user;
}