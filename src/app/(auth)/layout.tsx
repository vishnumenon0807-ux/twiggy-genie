import Image from "next/image";
import Link from "next/link";

// Shared frame for /login and /signup. "(auth)" is a route group: it does
// not appear in the address.
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid flex-1 lg:grid-cols-[2fr_3fr]">
      <aside className="flex flex-col bg-linear-to-br from-tomato via-tomato-deep to-slate-deep px-6 py-5 text-milk lg:px-10 lg:py-8">
        <Link href="/" className="font-display text-2xl font-bold">
          Twiggy Genie
        </Link>
        <div className="my-auto hidden lg:block">
          <Image src="/hero.svg" alt="" width={640} height={480} priority className="w-full" />
          <p className="mt-8 max-w-sm font-display text-3xl leading-tight font-bold text-balance">
            Tell us what you can&apos;t eat. We&apos;ll keep it off your plate.
          </p>
        </div>
      </aside>
      <main className="flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-lg">{children}</div>
      </main>
    </div>
  );
}