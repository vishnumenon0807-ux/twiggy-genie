"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { CartPanel, type Cart } from "@/components/cart-panel";
import { Composer } from "@/components/composer";
import type { Pick } from "@/components/dish-picks";
import { LiveOrderCard, STATUS_TEXT, type LiveOrder } from "@/components/live-order";
import { Message, textOf, Thinking, toolResults } from "@/components/message";
import type { Preview } from "@/components/order-cards";
import { readAloud } from "@/components/voice";
import { Welcome } from "@/components/welcome";
import { CART_TOOLS, clock, rupees } from "@/lib/agent/trace";

export type Profile = { name: string; city: string; diet: string; allergens: string[]; defaultBudget: number };

const transport = new DefaultChatTransport({ api: "/api/chat" });

type Props = { profile: Profile; initialCart: Cart; initialOrder?: LiveOrder; ideas: string[]; firstMessage?: string };

export function GenieChat({ profile, initialCart, initialOrder, ideas, firstMessage }: Props) {
  const router = useRouter();
  const [cart, setCart] = useState(initialCart);
  const [earlierOrder] = useState(initialOrder); // still on its way when the page opened
  const [latestOrder, setLatestOrder] = useState(initialOrder);
  const [readReplies, setReadReplies] = useState(true); // only after a spoken message
  const [cartOpen, setCartOpen] = useState(false); // phones only
  const { messages, sendMessage, regenerate, status, error } = useChat({ transport });
  const busy = status === "submitted" || status === "streaming";

  // A question typed on the landing page arrives as ?q=. Send it once, then
  // clean the address so a refresh does not ask again. The timer waits for the
  // chat to finish mounting: React mounts twice in development, and a message
  // sent during the first mount is cancelled.
  const sentFirst = useRef(false);
  useEffect(() => {
    if (!firstMessage || sentFirst.current) return;
    const timer = setTimeout(() => {
      sentFirst.current = true;
      window.history.replaceState(null, "", "/genie");
      sendMessage({ text: firstMessage });
    });
    return () => clearTimeout(timer);
  }, [firstMessage, sendMessage]);

  // Reload the cart from the database each time a tool may have changed it
  const results = toolResults(messages);
  const cartChanges = results.filter((r) => CART_TOOLS.has(r.name)).length;
  useEffect(() => {
    if (cartChanges === 0) return;
    let stale = false;
    fetch("/api/cart")
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((fresh) => !stale && setCart(fresh))
      .catch(() => {}); // keep showing the last cart we had
    return () => {
      stale = true;
    };
  }, [cartChanges]);

  // A new allergy changes the profile line at the top
  const allergyChanges = results.filter((r) => r.name === "add_allergy").length;
  useEffect(() => {
    if (allergyChanges > 0) router.refresh();
  }, [allergyChanges, router]);

  // "spoken" travels with the message, so the server knows that a yes came
  // from the mic and refuses to place an order on it
  function send(text: string, spoken = false) {
    if (busy || !text.trim()) return;
    setCartOpen(false);
    sendMessage({ text: text.trim(), metadata: spoken ? { spoken } : undefined });
  }

  // "picked" marks a tap on a dish card, so an English dish name does not
  // switch a Hindi chat to English
  function pick(dish: Pick) {
    sendMessage({ text: `${dish.name} from ${dish.restaurant}`, metadata: { picked: true } });
  }

  // Answer in the way the user asked: read the reply aloud if they spoke
  const lastRead = useRef("");
  useEffect(() => {
    const reply = messages.at(-1);
    if (status !== "ready" || reply?.role !== "assistant" || lastRead.current === reply.id) return;
    lastRead.current = reply.id;
    const question = messages.at(-2)?.metadata as { spoken?: boolean } | undefined;
    if (question?.spoken && readReplies) readAloud(textOf(reply));
  }, [messages, status, readReplies]);

  async function logOut() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.push("/");
    router.refresh(); // drop cached pages, so nothing of this user stays behind
  }

  // The order waiting for a yes: only if the latest reply asked for one and
  // the cart is still the one that was priced
  const lastPreview = results.findLast((r) => r.name === "preview_order" && !r.output.error)?.output as Preview | undefined;
  const lastReply = messages.at(-1)?.role === "assistant" ? toolResults(messages.slice(-1)) : [];
  const lastOrderStep = lastReply.findLast((r) => r.name === "preview_order" || r.name === "place_order");
  const secondYes = lastOrderStep?.output.error === "high_value_needs_confirmation";
  const waiting = secondYes || ["user_has_not_confirmed", "spoken_yes_not_enough"].includes(String(lastOrderStep?.output.error));
  const asking = lastOrderStep?.name === "preview_order" ? !lastOrderStep.output.error : waiting;
  const confirmable = !busy && asking && lastPreview && cart.subtotal === lastPreview.total ? lastPreview : undefined;

  // Follow the conversation as it grows, and when the confirm button appears
  const end = useRef<HTMLDivElement>(null);
  const showsConfirm = !!confirmable;
  useEffect(() => {
    if (messages.length > 0) end.current?.scrollIntoView({ block: "end" });
  }, [messages, showsConfirm]);

  const cartPanel = (
    <CartPanel cart={cart} budget={profile.defaultBudget} busy={busy} onChange={setCart} onCheckout={() => send("Checkout")} />
  );

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex items-center gap-4 bg-linear-to-r from-tomato via-tomato-deep to-slate-deep px-5 py-3 text-milk">
        <span className="font-display text-xl font-bold whitespace-nowrap">Twiggy Genie</span>
        <p className="ml-auto hidden truncate text-sm text-mustard-pale sm:block">
          {profile.city}, {profile.diet}
          {profile.allergens.length > 0 && `, no ${profile.allergens.join(", ").replaceAll("_", " ")}`}
        </p>
        <button onClick={logOut} className="ml-auto text-sm font-medium whitespace-nowrap hover:text-mustard sm:ml-0">
          Log out
        </button>
      </header>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[1fr_22rem]">
        <main className="flex min-h-0 min-w-0 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto bg-linear-to-b from-cream to-mustard-pale/50">
            <div className="mx-auto flex min-h-full max-w-2xl flex-col gap-6 px-5 py-8">
              {earlierOrder && <LiveOrderCard order={earlierOrder} onUpdate={setLatestOrder} />}
              {messages.length === 0 && !firstMessage && <Welcome name={profile.name} ideas={ideas} onPick={send} />}
              {messages.map((m) => (
                <Message
                  key={m.id}
                  message={m}
                  confirm={confirmable && m === messages.at(-1) ? { preview: confirmable, secondYes, onConfirm: () => send("Yes") } : undefined}
                  onPick={!busy && m === messages.at(-1) ? pick : undefined}
                  onOrderUpdate={setLatestOrder}
                />
              ))}
              {busy && <Thinking />}
              {error && (
                <div role="alert" className="rounded-xl bg-tomato/10 px-4 py-3 text-tomato-deep">
                  <p className="font-medium">{readable(error.message)}</p>
                  <button onClick={() => regenerate()} className="mt-1 font-semibold underline underline-offset-4">
                    Try again
                  </button>
                </div>
              )}
              <div ref={end} />
            </div>
          </div>

          {latestOrder && latestOrder.status !== "DELIVERED" && latestOrder.status !== "CANCELLED" && (
            <p className="border-t border-line bg-mustard-pale px-5 py-2.5 text-center text-sm font-medium">
              {latestOrder.restaurant.name}: {STATUS_TEXT[latestOrder.status].toLowerCase()}, arriving around {clock(latestOrder.expectedDeliveryAt)}
            </p>
          )}

          {cart.itemCount > 0 && (
            <div className="border-t border-line bg-milk px-5 py-3 lg:hidden">
              <button onClick={() => setCartOpen(!cartOpen)} aria-expanded={cartOpen} className="flex w-full justify-between font-semibold">
                <span>
                  {cartOpen ? "Hide cart" : "Show cart"} ({cart.itemCount})
                </span>
                <span className="tabular-nums">{rupees(cart.subtotal)}</span>
              </button>
              {cartOpen && <div className="mt-3 flex max-h-[50dvh] flex-col">{cartPanel}</div>}
            </div>
          )}

          <Composer busy={busy} onSend={send} readReplies={readReplies} onReadReplies={setReadReplies} />
        </main>

        <aside aria-label="Your cart" className="hidden min-h-0 flex-col border-l border-line bg-milk p-6 lg:flex">
          <h2 className="mb-4 font-display text-2xl font-bold">Your cart</h2>
          {cartPanel}
        </aside>
      </div>
    </div>
  );
}

// Errors raised before the reply starts arrive as JSON, not as a sentence
function readable(message: string): string {
  if (message.includes("unauthorized")) return "You have been logged out. Log in again to continue.";
  return /^[{<]|fetch/i.test(message) || !message ? "Could not reach Genie. Check your connection and try again." : message;
}