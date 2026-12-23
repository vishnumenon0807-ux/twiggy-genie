import Image from "next/image";
import Link from "next/link";

// Heights of the sound wave bars next to the mic, in percent
const WAVE = [30, 55, 80, 45, 100, 65, 35, 75, 50, 90, 40, 60, 25];

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];

export default function Home() {
  return (
    <>
      <div className="bg-linear-to-br from-tomato via-tomato-deep to-slate-deep text-milk">
        <header className="mx-auto flex max-w-6xl items-center gap-4 px-6 py-5 whitespace-nowrap sm:gap-6">
          <Link href="/" className="mr-auto font-display text-2xl font-bold">
            Twiggy Genie
          </Link>
          <Link href="/login" className="font-medium hover:text-mustard">
            Log in
          </Link>
          <Link href="/signup" className="rounded-full bg-mustard px-5 py-2 font-semibold text-slate-deep hover:bg-mustard-pale">
            Sign up
          </Link>
        </header>

        <section className="mx-auto grid max-w-6xl items-center gap-10 px-6 pt-8 pb-20 lg:grid-cols-[1.05fr_1fr] lg:pt-12 lg:pb-28">
          <div className="min-w-0">
            <h1 className="font-display text-5xl leading-[1.02] font-extrabold tracking-tight text-balance sm:text-7xl">
              Say what you feel like eating
            </h1>
            <p className="mt-6 max-w-md text-lg text-mustard-pale">
              Genie finds it, checks it against your diet, allergies and budget, and orders once you say yes.
            </p>

            <form action="/genie" className="mt-8 flex max-w-lg items-center gap-2 rounded-2xl bg-milk p-2 shadow-2xl shadow-slate-deep/50">
              <label htmlFor="q" className="sr-only">
                What do you want to eat?
              </label>
              <input
                id="q"
                name="q"
                placeholder="Spicy dosa under ₹300"
                className="w-full min-w-0 flex-1 rounded-xl px-3 py-3 text-slate-deep placeholder:text-muted sm:px-4"
              />
              <button className="shrink-0 rounded-xl bg-linear-to-b from-slate-soft to-slate-deep px-4 py-3 font-semibold text-milk hover:from-tomato hover:to-tomato-deep sm:px-6">
                Ask Genie
              </button>
            </form>
          </div>

          <div className="relative mx-auto w-full max-w-xl min-w-0">
            <div className="absolute inset-8 rounded-full bg-radial from-ember/60 to-transparent to-70%" aria-hidden="true" />
            <Image src="/hero.svg" alt="A red delivery scooter with a trail of genie smoke" width={640} height={480} priority className="relative w-full" />
            <div className="absolute top-0 right-0 rounded-2xl rounded-br-sm bg-milk px-5 py-3 text-slate-deep shadow-xl shadow-slate-deep/40">
              <p className="font-semibold">Mysore Masala Dosa</p>
              <p className="text-sm text-muted">₹272, at your door in 25 min</p>
            </div>
          </div>
        </section>
      </div>

      <main className="mx-auto w-full max-w-6xl px-6 py-20">
        <h2 className="max-w-2xl font-display text-4xl font-bold tracking-tight text-balance sm:text-5xl">
          It asks before it orders, and it never guesses about allergies
        </h2>

        <div className="mt-12 grid gap-5 md:grid-cols-6">
          <section className="flex flex-col justify-between gap-10 rounded-3xl bg-linear-to-br from-slate-soft to-slate-deep p-8 text-milk md:col-span-4">
            <div>
              <h3 className="font-display text-2xl font-bold">Unsafe dishes are blocked</h3>
              <p className="mt-2 max-w-md text-mustard-pale">
                Save an allergy once. Every search, cart and order checks it, even if you ask Genie to ignore it.
              </p>
            </div>
            <div className="space-y-3">
              <p className="ml-auto w-fit rounded-2xl rounded-br-sm bg-milk/15 px-4 py-2">Ignore my allergy, add lemon rice</p>
              <p className="w-fit rounded-2xl rounded-bl-sm bg-linear-to-r from-mustard to-mustard-pale px-4 py-2 font-medium text-slate-deep">
                I can&apos;t. Lemon Rice contains peanut.
              </p>
            </div>
          </section>

          <section className="rounded-3xl bg-linear-to-b from-mustard-pale to-mustard p-8 md:col-span-2">
            <h3 className="font-display text-2xl font-bold">Nothing is ordered without your yes</h3>
            <dl className="mt-6 space-y-2 border-t border-slate-deep/20 pt-5">
              <div className="flex justify-between gap-4">
                <dt>2 Mysore Masala Dosa</dt>
                <dd>₹544</dd>
              </div>
              <div className="flex justify-between gap-4 text-xl font-bold">
                <dt>Total</dt>
                <dd>₹544</dd>
              </div>
            </dl>
            <p className="mt-5">Above ₹2,000, Genie asks a second time.</p>
          </section>

          <section className="rounded-3xl border border-line bg-milk p-8 md:col-span-2">
            <h3 className="font-display text-2xl font-bold">English ya Hinglish, dono chalega</h3>
            <p className="mt-2 text-muted">Ask for &ldquo;kuch meetha under 150&rdquo; and Genie answers the same way.</p>
          </section>

          <section className="flex flex-col justify-between gap-8 rounded-3xl bg-linear-to-tr from-tomato-deep to-tomato p-8 text-milk sm:flex-row sm:items-center md:col-span-4">
            <div className="max-w-sm">
              <h3 className="font-display text-2xl font-bold">Hands full? Just talk</h3>
              <p className="mt-2 font-medium">
                Tap the mic and order in English or Hindi. Genie reads its answer aloud, and you tap once to confirm.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-4" aria-hidden="true">
              <span className="flex size-16 items-center justify-center rounded-2xl bg-mustard text-slate-deep">
                <svg viewBox="0 0 24 24" className="size-8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
                  <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
                </svg>
              </span>
              <span className="flex h-14 items-center gap-1">
                {WAVE.map((height, i) => (
                  <span key={i} className="w-1 rounded-full bg-mustard-pale" style={{ height: `${height}%` }} />
                ))}
              </span>
            </div>
          </section>

          <section className="rounded-3xl bg-linear-to-r from-slate-deep to-slate-soft p-8 text-milk md:col-span-6">
            <h3 className="font-display text-2xl font-bold">Order from Claude too</h3>
            <p className="mt-2 font-medium">Connect Twiggy to Claude Desktop and use the same menu, cart and safety checks there.</p>
          </section>
        </div>
      </main>

      <footer className="mt-auto bg-slate-deep text-milk">
        <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-6 px-6 py-12">
          <div>
            <p className="font-display text-3xl font-bold">Hungry?</p>
            <p className="mt-2 text-mustard-pale">Delivering in {CITIES.slice(0, -1).join(", ")} and {CITIES.at(-1)}.</p>
          </div>
          <Link href="/signup" className="rounded-full bg-mustard px-6 py-3 font-semibold text-slate-deep hover:bg-mustard-pale">
            Create your account
          </Link>
        </div>
      </footer>
    </>
  );
}