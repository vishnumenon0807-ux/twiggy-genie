import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { CITY_CENTRES, type City } from "@/lib/cities";
import { KNOWN_ALLERGENS, normaliseAllergens } from "@/lib/allergens";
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

// Add allergies to the saved profile. Only ever adds: removing one is not
// possible here, so nobody can talk the agent out of an allergy. The merge
// happens inside one SQL statement, so parallel calls cannot lose an entry.
export async function addAllergies(user: { id: string; allergens: string[] }, input: string[]) {
  const added = normaliseAllergens(input);
  const [row] = await db
    .update(users)
    .set({
      allergens: sql`array(select distinct unnest(${users.allergens} || ${sql.param(added, users.allergens)}::text[]))`,
    })
    .where(eq(users.id, user.id))
    .returning({ allergens: users.allergens });

  // The user was loaded at the start of the request; update that copy too so
  // later tools in the same request already enforce the new allergy.
  user.allergens = row.allergens;

  return {
    allergens: row.allergens,
    // Menus only label the known allergens, so we cannot check the others
    notLabelledOnMenus: added.filter((a) => !KNOWN_ALLERGENS.includes(a)),
  };
}