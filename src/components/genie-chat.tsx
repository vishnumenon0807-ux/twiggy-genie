"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, getToolName, isToolUIPart, type UIMessage } from "ai";
import Markdown from "react-markdown";
import { CartPanel, type Cart } from "@/components/cart-panel";
import { LiveOrderCard, STATUS_TEXT, type LiveOrder } from "@/components/live-order";
import { PreviewCard, type Preview } from "@/components/order-cards";
import { ToolStep } from "@/components/tool-step";
import { CART_TOOLS, clock, rupees } from "@/lib/agent/trace";

export type Profile = { name: string; city: string; diet: string; allergens: string[]; defaultBudget: number };

const transport = new DefaultChatTransport({ api: "/api/chat" });

// Every finished tool call in the chat, oldest first
function toolResults(messages: UIMessage[]) {
  return messages
    .flatMap((m) => m.parts)
    .filter(isToolUIPart)
    .filter((p) => p.state === "output-available")
    .map((p) => ({ name: getToolName(p), output: p.output as Record<string, unknown> }));
}

type Props = { profile: Profile; initialCart: Cart; initialOrder?: LiveOrder; ideas: string[]; firstMessage?: string };

export function GenieChat({ profile, initialCart, initialOrder, ideas, firstMessage }: Props) {
  const router = useRouter();
  const [cart, setCart] = useState(initialCart);
  const [earlierOrder] = useState(initialOrder); // still on its way when the page opened
  const [latestOrder, setLatestOrder] = useState(initialOrder);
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

  function send(text: string) {
    if (busy || !text.trim()) return;
    setCartOpen(false);
    sendMessage({ text: text.trim() });
  }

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
  const asking = lastOrderStep?.name === "preview_order" ? !lastOrderStep.output.error : secondYes || lastOrderStep?.output.error === "user_has_not_confirmed";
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
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto flex min-h-full max-w-2xl flex-col gap-6 px-5 py-8">
              {earlierOrder && <LiveOrderCard order={earlierOrder} onUpdate={setLatestOrder} />}
              {messages.length === 0 && !firstMessage && <Welcome name={profile.name} ideas={ideas} onPick={send} />}
              {messages.map((m) => (
                <Message key={m.id} message={m} onOrderUpdate={setLatestOrder}>
                  {confirmable && m === messages.at(-1) && (
                    <PreviewCard preview={confirmable} secondYes={secondYes} onConfirm={() => send("Yes")} />
                  )}
                </Message>
              ))}
              {busy && <p className="animate-pulse text-muted">Genie is working on it</p>}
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

          <Composer busy={busy} onSend={send} />
        </main>

        <aside aria-label="Your cart" className="hidden min-h-0 flex-col border-l border-line bg-milk p-6 lg:flex">
          <h2 className="mb-4 font-display text-2xl font-bold">Your cart</h2>
          {cartPanel}
        </aside>
      </div>
    </div>
  );
}

function Welcome({ name, ideas, onPick }: { name: string; ideas: string[]; onPick: (text: string) => void }) {
  return (
    <div className="my-auto">
      <h1 className="font-display text-4xl font-bold tracking-tight text-balance sm:text-5xl">What are you in the mood for, {name.split(" ")[0]}?</h1>
      <div className="mt-8 flex flex-col items-start gap-2">
        {ideas.map((idea) => (
          <button
            key={idea}
            onClick={() => onPick(idea)}
            className="rounded-2xl rounded-br-sm bg-mustard-pale px-4 py-2.5 text-left font-medium hover:bg-mustard"
          >
            {idea}
          </button>
        ))}
      </div>
    </div>
  );
}

// Text, tool calls and the live order, in the order they happened
function Message({
  message,
  onOrderUpdate,
  children,
}: {
  message: UIMessage;
  onOrderUpdate: (order: LiveOrder) => void;
  children?: React.ReactNode;
}) {
  if (message.role === "user") {
    return (
      <p className="max-w-[85%] self-end rounded-2xl rounded-br-sm bg-slate-deep px-4 py-2.5 whitespace-pre-wrap text-milk">
        {message.parts.map((p) => (p.type === "text" ? p.text : "")).join("")}
      </p>
    );
  }

  const placed = toolResults([message]).findLast((r) => r.name === "place_order" && !r.output.error);

  // Tool calls that follow each other share one box
  const blocks: { key: number; text?: string; tools: UIMessage["parts"] }[] = [];
  message.parts.forEach((p, key) => {
    if (p.type === "text" && p.text.trim()) blocks.push({ key, text: p.text, tools: [] });
    if (isToolUIPart(p)) {
      const last = blocks.at(-1);
      if (last && last.text === undefined) last.tools.push(p);
      else blocks.push({ key, tools: [p] });
    }
  });

  return (
    <div className="space-y-4">
      {blocks.map((b) =>
        b.text !== undefined ? (
          <div key={b.key} className="space-y-3 leading-relaxed [&_li]:mt-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5">
            <Markdown allowedElements={["p", "strong", "em", "ul", "ol", "li", "br"]} unwrapDisallowed>
              {b.text}
            </Markdown>
          </div>
        ) : (
          <div key={b.key} className="overflow-hidden rounded-xl border border-line bg-milk">
            {b.tools.filter(isToolUIPart).map((p) => (
              <ToolStep
                key={p.toolCallId}
                name={getToolName(p)}
                input={p.input}
                output={p.state === "output-available" ? p.output : undefined}
                failed={p.state === "output-error" ? "This step failed" : undefined}
              />
            ))}
          </div>
        )
      )}
      {placed && <LiveOrderCard order={placed.output as unknown as LiveOrder} onUpdate={onOrderUpdate} />}
      {children}
    </div>
  );
}

function Composer({ busy, onSend }: { busy: boolean; onSend: (text: string) => void }) {
  const [text, setText] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !text.trim()) return;
    onSend(text);
    setText("");
  }

  return (
    <form onSubmit={submit} className="border-t border-line py-4">
      <div className="mx-auto flex max-w-2xl gap-2 px-5">
        <label htmlFor="message" className="sr-only">
          Message Genie
        </label>
        <input
          id="message"
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoComplete="off"
          placeholder="Ask for food or a change"
          className="min-w-0 flex-1 rounded-xl border border-line bg-milk px-4 py-3 placeholder:text-muted"
        />
        <button
          disabled={busy || !text.trim()}
          className="shrink-0 rounded-xl bg-linear-to-r from-tomato to-tomato-deep px-5 font-semibold text-milk hover:from-tomato-deep disabled:opacity-50"
        >
          Send
        </button>
      </div>
    </form>
  );
}

// Errors raised before the reply starts arrive as JSON, not as a sentence
function readable(message: string): string {
  if (message.includes("unauthorized")) return "You have been logged out. Log in again to continue.";
  return /^[{<]|fetch/i.test(message) || !message ? "Could not reach Genie. Check your connection and try again." : message;
}