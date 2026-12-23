const DIET = {
  veg: { label: "Vegetarian", colour: "text-[#15803d]" },
  egg: { label: "Contains egg", colour: "text-[#a16207]" },
  nonveg: { label: "Non-vegetarian", colour: "text-tomato-deep" },
};

export type VegType = keyof typeof DIET;

// The dot-in-a-square mark printed on food packets in India
export function DietMark({ type }: { type: VegType }) {
  const { label, colour } = DIET[type];
  return (
    <span role="img" aria-label={label} title={label} className={`mt-1 flex size-4 shrink-0 items-center justify-center rounded-xs border-2 border-current ${colour}`}>
      <span className="size-1.5 rounded-full bg-current" />
    </span>
  );
}

// Spice from 0 to 5, as filled dots
export function Spice({ level }: { level: number }) {
  if (level === 0) return <span className="text-sm text-muted">Not spicy</span>;
  return (
    <span role="img" aria-label={`Spice level ${level} of 5`} className="flex items-center gap-1 text-sm text-muted">
      <span className="mr-1">Spice</span>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={`size-2 rounded-full ${n <= level ? "bg-tomato" : "bg-line"}`} />
      ))}
    </span>
  );
}