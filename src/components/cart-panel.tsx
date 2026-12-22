"use client";

import { useState } from "react";
import { rupees } from "@/lib/agent/trace";
import type { getCart } from "@/lib/services/cart";

export type Cart = Awaited<ReturnType<typeof getCart>>;

// The live cart. Buttons call the same cart API that Genie's tools use.
export function CartPanel({
  cart,
  budget,
  busy,
  onChange,
  onCheckout,
}: {
  cart: Cart;
  budget: number;
  busy: boolean;
  onChange: (cart: Cart) => void;
  onCheckout: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const locked = busy || saving; // never edit while Genie is also editing

  async function setQuantity(dishId: string, quantity: number) {
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/cart/items/${dishId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quantity }),
      });
      if (!res.ok) throw new Error();
      onChange(await res.json());
    } catch {
      setError("Could not change the cart. Please try again.");
    }
    setSaving(false);
  }

  if (!cart.restaurant) {
    return <EmptyCart />;
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="rounded-2xl bg-linear-to-br from-mustard to-mustard-pale px-4 py-3">
        <p className="font-display text-lg leading-tight font-bold">{cart.restaurant.name}</p>
        <p className="mt-0.5 text-sm">
          About {cart.etaMinutes} min, {cart.restaurant.distanceKm} km away
        </p>
      </div>

      <ul className="mt-2 min-h-0 flex-1 divide-y divide-line overflow-y-auto">
        {cart.items.map((item) => (
          <li key={item.dishId} className="py-3">
            <div className="flex items-start gap-2.5">
              <DietMark type={item.vegType} />
              <span className="min-w-0 flex-1 font-medium">{item.name}</span>
              <span className="tabular-nums">{rupees(item.lineTotal)}</span>
            </div>
            <div className="mt-2 flex items-center gap-1 pl-6.5">
              <Step label={`One less ${item.name}`} disabled={locked} onClick={() => setQuantity(item.dishId, item.quantity - 1)}>
                −
              </Step>
              <span className="w-8 text-center font-semibold tabular-nums">{item.quantity}</span>
              <Step label={`One more ${item.name}`} disabled={locked || item.quantity >= 50} onClick={() => setQuantity(item.dishId, item.quantity + 1)}>
                +
              </Step>
              <Spice level={item.spiceLevel} />
            </div>
          </li>
        ))}
      </ul>

      <div className="border-t border-line pt-4">
        <div className="flex items-baseline justify-between font-display text-2xl font-bold">
          <span>Total</span>
          <span className="tabular-nums">{rupees(cart.subtotal)}</span>
        </div>
        <BudgetBar total={cart.subtotal} budget={budget} />
        <p role="alert" className="text-sm font-medium text-tomato-deep">
          {error}
        </p>
        <button
          onClick={onCheckout}
          disabled={locked}
          className="mt-4 w-full rounded-xl bg-slate-deep px-4 py-3 font-semibold text-milk hover:bg-slate-soft disabled:opacity-50"
        >
          Review order
        </button>
      </div>
    </div>
  );
}

function Step({ label, children, ...props }: { label: string; children: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      aria-label={label}
      className="size-9 rounded-lg border border-line bg-milk text-lg font-semibold hover:border-slate-soft disabled:opacity-50"
      {...props}
    >
      {children}
    </button>
  );
}

const DIET = {
  veg: { label: "Vegetarian", colour: "text-[#15803d]" },
  egg: { label: "Contains egg", colour: "text-[#a16207]" },
  nonveg: { label: "Non-vegetarian", colour: "text-tomato-deep" },
};

// The dot-in-a-square mark printed on food packets in India
function DietMark({ type }: { type: keyof typeof DIET }) {
  const { label, colour } = DIET[type];
  return (
    <span role="img" aria-label={label} title={label} className={`mt-1 flex size-4 shrink-0 items-center justify-center rounded-xs border-2 border-current ${colour}`}>
      <span className="size-1.5 rounded-full bg-current" />
    </span>
  );
}

// Spice from 0 to 5, as filled dots
function Spice({ level }: { level: number }) {
  if (level === 0) return <span className="ml-auto text-sm text-muted">Not spicy</span>;
  return (
    <span role="img" aria-label={`Spice level ${level} of 5`} className="ml-auto flex items-center gap-1 text-sm text-muted">
      <span className="mr-1">Spice</span>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={`size-2 rounded-full ${n <= level ? "bg-tomato" : "bg-line"}`} />
      ))}
    </span>
  );
}

// How much of the usual budget this cart uses
function BudgetBar({ total, budget }: { total: number; budget: number }) {
  const over = total > budget;
  return (
    <div className="mt-2">
      <div className="h-2 overflow-hidden rounded-full bg-line" aria-hidden="true">
        <div
          className={`h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none ${over ? "bg-tomato" : "bg-linear-to-r from-mustard to-ember"}`}
          style={{ width: `${Math.min(100, (total / budget) * 100)}%` }}
        />
      </div>
      <p className={`mt-1.5 text-sm ${over ? "font-medium text-tomato-deep" : "text-muted"}`}>
        {over ? `${rupees(total - budget)} over your usual ${rupees(budget)}` : `${rupees(budget - total)} left of your usual ${rupees(budget)}`}
      </p>
    </div>
  );
}

function EmptyCart() {
  return (
    <div className="my-auto text-center">
      <svg viewBox="0 0 200 150" aria-hidden="true" className="mx-auto w-44">
        <defs>
          <linearGradient id="cart-lid" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ff6a4d" />
            <stop offset="1" stopColor="#8e1d10" />
          </linearGradient>
          <linearGradient id="cart-steam" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" stopColor="#ffc94d" />
            <stop offset="1" stopColor="#ffc94d" stopOpacity="0" />
          </linearGradient>
        </defs>
        <ellipse cx="100" cy="136" rx="82" ry="7" fill="#f0dfc2" />
        <g fill="none" stroke="url(#cart-steam)" strokeWidth="7" strokeLinecap="round">
          <path d="M78 42c-10-11 9-17 0-32" />
          <path d="M122 42c-10-11 9-17 0-32" />
        </g>
        <circle cx="100" cy="51" r="8" fill="#ffc94d" />
        <path d="M34 118a66 60 0 0 1 132 0z" fill="url(#cart-lid)" />
        <path d="M54 104a47 42 0 0 1 26-31" fill="none" stroke="#fffaf0" strokeOpacity=".55" strokeWidth="6" strokeLinecap="round" />
        <rect x="20" y="118" width="160" height="13" rx="6.5" fill="#0f172a" />
      </svg>
      <p className="mt-5 font-display text-xl font-bold">Nothing on the plate yet</p>
      <p className="mx-auto mt-1 max-w-56 text-muted">Tell Genie what you want and it will show up here.</p>
    </div>
  );
}