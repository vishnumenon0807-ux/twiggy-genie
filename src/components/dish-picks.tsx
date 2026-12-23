import { DietMark, Spice, type VegType } from "@/components/dish-marks";
import { rupees } from "@/lib/agent/trace";

type Dish = { id: string; name: string; price: number; vegType: VegType; spiceLevel: number; etaMinutes: number };
type Restaurant = { name: string; sampleDishes: Dish[] };
export type Pick = Dish & { restaurant: string };

// The dishes Genie names in its reply, with their real details from the
// search results. Names in the reply that no search returned get no card.
export function namedDishes(reply: string, searches: Record<string, unknown>[]): Pick[] {
  const picks = new Map<string, Pick>();
  for (const { name, sampleDishes } of searches.flatMap((s) => (s.results ?? []) as Restaurant[])) {
    for (const dish of sampleDishes) {
      if (!reply.includes(dish.name)) continue;
      // The same dish at two restaurants: prefer the restaurant Genie named
      const known = picks.get(dish.name);
      if (!known || (!reply.includes(known.restaurant) && reply.includes(name))) picks.set(dish.name, { ...dish, restaurant: name });
    }
  }
  return [...picks.values()].sort((a, b) => reply.indexOf(a.name) - reply.indexOf(b.name)).slice(0, 3);
}

export function DishPicks({ picks, onPick }: { picks: Pick[]; onPick?: (pick: Pick) => void }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-3">
      {picks.map((p) => (
        <li key={p.id} className="flex flex-col rounded-2xl border border-line bg-milk p-4">
          <div className="flex items-start gap-2">
            <DietMark type={p.vegType} />
            <span className="leading-snug font-semibold">{p.name}</span>
          </div>
          <p className="mt-1 text-sm text-muted">{p.restaurant}</p>
          <div className="mt-2 mb-2 flex items-baseline gap-2 sm:mt-3 sm:block">
            <p className="font-display text-2xl font-bold tabular-nums">{rupees(p.price)}</p>
            <p className="text-sm text-muted">in about {p.etaMinutes} min</p>
          </div>
          <Spice level={p.spiceLevel} />
          {onPick && (
            <div className="mt-auto pt-4">
              <button
                onClick={() => onPick(p)}
                aria-label={`Choose ${p.name} from ${p.restaurant}`}
                className="w-full rounded-xl bg-mustard px-4 py-2 font-semibold hover:bg-mustard-pale"
              >
                Choose
              </button>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}