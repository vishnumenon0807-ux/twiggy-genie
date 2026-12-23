import Link from "next/link";
import { Logo } from "@/components/logo";

type Props = { name: string; city: string; diet: string; allergens: string[]; onLogOut: () => void };

// Cut the bottom edge into scallops, like the awning of a food stall
const AWNING =
  "[mask:linear-gradient(#000_0_0)_top/100%_calc(100%-10px)_no-repeat,radial-gradient(circle_at_50%_0,#000_9.5px,transparent_10px)_bottom/20px_10px_repeat-x]";

// The bar above the chat: the logo, and the facts Genie checks food against
export function TopBar({ name, city, diet, allergens, onLogOut }: Props) {
  return (
    <header className={`relative z-10 -mb-2.5 flex items-center gap-3 bg-linear-to-r from-tomato via-tomato-deep to-slate-deep px-5 pt-3 pb-5.5 text-milk ${AWNING}`}>
      <Link href="/" className="mr-auto">
        <Logo />
      </Link>
      <ul aria-label="What Genie knows about you" className="hidden min-w-0 gap-2 text-sm font-medium md:flex">
        <Fact>{city}</Fact>
        <Fact>{diet[0].toUpperCase() + diet.slice(1)}</Fact>
        {allergens.length > 0 && <Fact warn>No {allergens.join(", ").replaceAll("_", " ")}</Fact>}
      </ul>
      <span aria-hidden="true" className="hidden size-9 shrink-0 items-center justify-center rounded-full bg-milk font-display font-bold text-tomato-deep sm:flex">
        {name[0].toUpperCase()}
      </span>
      <button onClick={onLogOut} className="text-sm font-medium whitespace-nowrap hover:text-mustard">
        Log out
      </button>
    </header>
  );
}

function Fact({ children, warn }: { children: React.ReactNode; warn?: boolean }) {
  return <li className={`truncate rounded-full px-3 py-1.5 ${warn ? "bg-mustard text-slate-deep" : "bg-milk/15"}`}>{children}</li>;
}