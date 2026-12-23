import Image from "next/image";

const CARD = [
  "bg-linear-to-br from-mustard to-mustard-pale",
  "bg-linear-to-br from-tomato to-tomato-deep text-milk",
  "bg-linear-to-br from-slate-soft to-slate-deep text-milk",
];

// The empty chat: three ideas that suit the time of day
export function Welcome({ name, ideas, onPick }: { name: string; ideas: string[]; onPick: (text: string) => void }) {
  return (
    <div className="my-auto">
      <Image src="/hero.svg" alt="" width={640} height={480} priority className="w-48 sm:w-60" />
      <h1 className="mt-4 font-display text-4xl font-bold tracking-tight text-balance sm:text-5xl">What are you in the mood for, {name.split(" ")[0]}?</h1>
      <div className="mt-8 grid gap-3 sm:grid-cols-3">
        {ideas.map((idea, i) => (
          <button
            key={idea}
            onClick={() => onPick(idea)}
            className={`rounded-2xl p-5 text-left font-display text-lg leading-snug font-bold hover:brightness-105 sm:min-h-32 ${CARD[i % CARD.length]}`}
          >
            {idea}
          </button>
        ))}
      </div>
    </div>
  );
}