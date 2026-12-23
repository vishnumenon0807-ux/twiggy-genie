import type { ReactNode } from "react";
import { getToolName, isToolUIPart, type UIMessage } from "ai";
import Markdown from "react-markdown";
import { DishPicks, namedDishes, type Pick } from "@/components/dish-picks";
import { LiveOrderCard, type LiveOrder } from "@/components/live-order";
import { PreviewCard, type Preview } from "@/components/order-cards";
import { ToolStep } from "@/components/tool-step";

export type ToolResult = { name: string; output: Record<string, unknown> };

// Every finished tool call in these messages, oldest first
export function toolResults(messages: UIMessage[]): ToolResult[] {
  return messages
    .flatMap((m) => m.parts)
    .filter(isToolUIPart)
    .filter((p) => p.state === "output-available")
    .map((p) => ({ name: getToolName(p), output: p.output as Record<string, unknown> }));
}

export const textOf = (m: UIMessage) => m.parts.map((p) => (p.type === "text" ? p.text : "")).join("\n");

// Genie's side of the chat: a small picture and a column of content
export function GenieRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="hidden size-10 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-ember to-tomato-deep sm:flex" aria-hidden="true">
        <svg viewBox="0 0 24 24" className="size-6">
          <circle cx="12" cy="6.5" r="1.8" fill="#ffc94d" />
          <path d="M4 17a8 8.5 0 0 1 16 0z" fill="#fffaf0" />
          <rect x="2.5" y="17.5" width="19" height="2.2" rx="1.1" fill="#ffc94d" />
        </svg>
      </span>
      <div className="min-w-0 flex-1 space-y-3">{children}</div>
    </div>
  );
}

export function Thinking() {
  return (
    <GenieRow>
      <p role="status" className="flex w-fit items-center gap-1.5 rounded-2xl rounded-tl-sm border border-line bg-milk px-5 py-4">
        <span className="sr-only">Genie is working on it</span>
        {[0, 150, 300].map((delay) => (
          <span key={delay} className="size-2 rounded-full bg-tomato motion-safe:animate-bounce" style={{ animationDelay: `${delay}ms` }} />
        ))}
      </p>
    </GenieRow>
  );
}

type Props = {
  message: UIMessage;
  // Set only when this message is waiting for a yes
  confirm?: { preview: Preview; secondYes: boolean; onConfirm: () => void };
  onPick?: (pick: Pick) => void;
  onOrderUpdate: (order: LiveOrder) => void;
};

// Text, tool calls, dishes, the bill and the live order
export function Message({ message, confirm, onPick, onOrderUpdate }: Props) {
  if (message.role === "user") {
    return (
      <p className="max-w-[85%] self-end rounded-2xl rounded-br-sm bg-linear-to-br from-slate-soft to-slate-deep px-4 py-2.5 whitespace-pre-wrap text-milk">
        {textOf(message)}
      </p>
    );
  }

  const results = toolResults([message]);
  const ok = (name: string) => results.filter((r) => r.name === name && !r.output.error).map((r) => r.output);
  const bill = ok("preview_order").at(-1) as Preview | undefined;
  const placed = ok("place_order").at(-1) as LiveOrder | undefined;
  const picks = bill || confirm || placed ? [] : namedDishes(textOf(message), ok("search_restaurants"));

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
    <GenieRow>
      {blocks.map((b) =>
        b.text !== undefined ? (
          <div
            key={b.key}
            className="w-fit max-w-full space-y-3 rounded-2xl rounded-tl-sm border border-line bg-milk px-5 py-3.5 leading-relaxed [&_li]:mt-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5"
          >
            <Markdown allowedElements={["p", "strong", "em", "ul", "ol", "li", "br"]} unwrapDisallowed>
              {b.text}
            </Markdown>
          </div>
        ) : (
          <div key={b.key} className="overflow-hidden rounded-xl border border-line bg-milk/60">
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
      {picks.length > 0 && <DishPicks picks={picks} onPick={onPick} />}
      {confirm ? <PreviewCard {...confirm} /> : bill && <PreviewCard preview={bill} />}
      {placed && <LiveOrderCard order={placed} onUpdate={onOrderUpdate} />}
    </GenieRow>
  );
}