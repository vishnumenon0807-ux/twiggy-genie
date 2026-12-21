import type { Diet } from "@/lib/validation";

// Hard safety rules, checked in code. Every path that shows or orders food
// (REST API, MCP tools, Genie) goes through these functions, so no prompt
// or restaurant text can switch them off.

type DishFacts = {
  vegType: "veg" | "egg" | "nonveg";
  jainFriendly: boolean;
  allergens: string[];
};

type Profile = {
  diet: Diet;
  allergens: string[];
};

// Why a dish breaks the user's diet, or null if it doesn't
export function dietViolation(diet: Diet, dish: DishFacts): string | null {
  switch (diet) {
    case "nonveg":
      return null;
    case "eggetarian":
      return dish.vegType === "nonveg" ? "non-veg dish, you are eggetarian" : null;
    case "veg":
      if (dish.vegType === "egg") return "contains egg, you are vegetarian";
      if (dish.vegType === "nonveg") return "non-veg dish, you are vegetarian";
      return null;
    case "jain":
      return dish.jainFriendly ? null : "not Jain-friendly";
  }
}

// Allergens the dish shares with the user
export function allergenClashes(userAllergens: string[], dish: DishFacts): string[] {
  return dish.allergens.filter((a) => userAllergens.includes(a));
}

// Why this user must not get this dish, or null if it is safe.
// Allergens are checked first because they are a health risk.
export function dishBlockReason(user: Profile, dish: DishFacts): string | null {
  const clashes = allergenClashes(user.allergens, dish);
  if (clashes.length > 0) return `contains ${clashes.join(", ")}, which you are allergic to`;
  return dietViolation(user.diet, dish);
}