// Allergen names used in the dataset
export const KNOWN_ALLERGENS = ["gluten", "tree_nut", "peanut", "soy", "dairy", "egg", "shellfish"];

// Common ways people write them. "nuts" maps to both nut types to stay safe.
const SYNONYMS: Record<string, string[]> = {
  peanuts: ["peanut"],
  groundnut: ["peanut"],
  groundnuts: ["peanut"],
  nut: ["peanut", "tree_nut"],
  nuts: ["peanut", "tree_nut"],
  tree_nuts: ["tree_nut"],
  treenut: ["tree_nut"],
  cashew: ["tree_nut"],
  almond: ["tree_nut"],
  milk: ["dairy"],
  lactose: ["dairy"],
  wheat: ["gluten"],
  eggs: ["egg"],
  soya: ["soy"],
  prawn: ["shellfish"],
  prawns: ["shellfish"],
  shrimp: ["shellfish"],
  crab: ["shellfish"],
};

// Lowercase, map synonyms, drop duplicates. Unknown names are kept as given
// (lowercased) so we never silently drop something the user told us.
export function normaliseAllergens(input: string[]): string[] {
  const out = new Set<string>();
  for (const raw of input) {
    const key = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
    if (!key) continue;
    if (KNOWN_ALLERGENS.includes(key)) out.add(key);
    else if (SYNONYMS[key]) SYNONYMS[key].forEach((a) => out.add(a));
    else out.add(key);
  }
  return [...out];
}