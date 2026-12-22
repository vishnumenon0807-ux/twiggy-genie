import { traceLine } from "@/lib/agent/trace";

const MARK = {
  running: "animate-pulse bg-mustard",
  done: "bg-slate-soft",
  refused: "bg-tomato",
};

// One tool call in the chat. Opens to show exactly what was sent and returned.
export function ToolStep({ name, input, output, failed }: { name: string; input?: unknown; output?: unknown; failed?: string }) {
  const result = failed ? { error: "failed", message: failed } : output;
  const line = traceLine(name, input as Record<string, unknown>, result as Record<string, unknown> | undefined);

  return (
    <details className="group border-b border-line last:border-b-0">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-2.5 text-sm hover:bg-cream [&::-webkit-details-marker]:hidden">
        <span className={`size-2 shrink-0 rounded-full ${MARK[line.state]}`} aria-hidden="true" />
        <span className={`min-w-0 flex-1 ${line.state === "refused" ? "font-medium text-tomato-deep" : "text-slate-soft"}`}>{line.text}</span>
        <span className="shrink-0 text-muted group-open:hidden">Details</span>
        <span className="hidden shrink-0 text-muted group-open:inline">Hide</span>
      </summary>
      <div className="space-y-2 px-4 pb-3 text-xs text-slate-soft">
        <Json label={`${name} was sent`} value={input ?? {}} />
        {result !== undefined && <Json label="It returned" value={result} />}
      </div>
    </details>
  );
}

function Json({ label, value }: { label: string; value: unknown }) {
  return (
    <div>
      <p className="mb-1 font-medium">{label}</p>
      <pre className="max-h-56 overflow-auto rounded-lg bg-slate-deep p-3 text-milk">{JSON.stringify(value, null, 2)}</pre>
    </div>
  );
}