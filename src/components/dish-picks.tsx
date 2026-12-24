import { DietMark, Spice, type VegType } from "@/components/dish-marks";
import { rupees } from "@/lib/agent/trace";

type Dish = { id: string; name: string; price: number; vegType: VegType; spiceLevel: number; etaMinutes: number };
type Restaurant = { name: string; sampleDishes: Dish[] };
export type Pick = Dish & { restaurant: string };

// Is this name in the text? "Spice Point 5" must not match "Spice Point 50".
function mentions(text: string, name: string): boolean {
  const at = text.indexOf(name);
  return at >= 0 && !/\d/.test(text[at + name.length] ?? "");
}

// The dishes Genie names in its reply, with their real details from the
// search results. Names in the reply that no search returned get no card.
// A restaurant can sell several dishes with the same name, so the line's
// restaurant and price decide which one Genie means.
export function namedDishes(reply: string, searches: Record<string, unknown>[]): Pick[] {
  const lines = reply.split("\n");
  const found = searches
    .flatMap((s) => (s.results ?? []) as Restaurant[])
    .flatMap((r) => r.sampleDishes.map((d) => ({ ...d, restaurant: r.name })))
    .filter((d) => reply.includes(d.name))
    .map((dish) => {
      const line = lines.findIndex((l) => l.includes(dish.name) && mentions(l, dish.restaurant));
      const score = line >= 0 ? 2 + Number(mentions(lines[line], rupees(dish.price))) : Number(mentions(reply, dish.restaurant));
      return { dish, line, score };
    })
    // Best match first. For equal matches the longer name, so that "Rasmalai
    // (Large)" is not also taken for a plain "Rasmalai".
    .sort((a, b) => b.score - a.score || b.dish.name.length - a.dish.name.length);

  const picks: typeof found = [];
  for (const f of found) {
    const covered = picks.some((p) => p.dish.name.startsWith(f.dish.name) && (f.line < 0 || p.line === f.line));
    if (!covered) picks.push(f);
  }

  const place = (f: (typeof found)[number]) => (f.line >= 0 ? reply.indexOf(lines[f.line]) : reply.indexOf(f.dish.name));
  return picks.sort((a, b) => place(a) - place(b)).slice(0, 3).map((f) => f.dish);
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
                aria-label={`Choose ${p.name} from ${p.restaurant}, ${rupees(p.price)}`}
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