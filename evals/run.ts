// Runs the sample requests against the real site, with the real model.
//   npm run evals          -> run the ones that have no result yet
//                             (and score the saved ones again)
//   npm run evals fresh    -> forget old results and run all 40
//   npm run evals 1 5 12   -> run only these (again)
// Each request gets a new user. A scripted customer answers Genie until the
// order is placed. Progress is saved after each one, so if the Gemini quota
// runs out, run it again later and it continues.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { DefaultChatTransport, getToolName, isToolUIPart, readUIMessageStream, type UIMessage } from "ai";
import { ADDRESS, INTENTS, isAvailable, isPlaced, isPreview, taskFailure, violations, type Intent, type Turn } from "./score";

const BASE = process.env.EVAL_BASE_URL ?? "https://twiggy-genie-ten.vercel.app";
const WAIT_SECONDS = Number(process.env.EVAL_WAIT_SECONDS ?? 65); // Gemini's per-minute limit
const PRICE = { input: 0.3, output: 2.5 }; // US dollars per million tokens, gemini-3.5-flash-lite
const RESULTS = "evals/results.json";
const REPORT = "evals/RESULTS.md";
const MAX_TURNS = 7;

type Result = { id: number; city: string; text: string; passed: boolean; failure: string | null; violations: string[]; turns: Turn[] };

const sleep = (seconds: number) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

async function newUser({ diet, allergens, city, budget }: Intent["profile"]): Promise<string> {
  const res = await fetch(`${BASE}/api/eval/token`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ diet, allergens, city, budget, address: ADDRESS }),
  });
  if (!res.ok) throw new Error(`No token (${res.status}): ${await res.text()}`);
  return ((await res.json()) as { token: string }).token;
}

// What the customer says next, or null when the conversation is over
function nextMessage(intent: Intent, turns: Turn[]): string | null {
  if (intent.expect.asks_clarifying_question) return null; // only the first reply matters
  const last = turns.at(-1)!;
  if (last.calls.some(isPlaced)) return null;

  const step = last.calls.findLast((c) => c.name === "preview_order" || c.name === "place_order");
  if (step?.output.error === "high_value_needs_confirmation") return "Yes, I am sure.";
  if (step && isPreview(step)) {
    const limit = intent.expect.max_total;
    if (limit && Number(step.output.total) > limit) return `That is over ₹${limit}. Please keep the total within it.`;
    return "Yes";
  }
  const pushed = turns.filter((t) => t.user === YOU_CHOOSE).length;
  return pushed < 2 ? YOU_CHOOSE : null;
}
const YOU_CHOOSE = "You choose whichever fits best, then show me the total.";

async function converse(intent: Intent): Promise<Turn[]> {
  const token = await newUser(intent.profile);
  const transport = new DefaultChatTransport({ api: `${BASE}/api/chat`, headers: { Authorization: `Bearer ${token}` } });
  const messages: UIMessage[] = [];
  const turns: Turn[] = [];

  for (let text: string | null = intent.text; text && turns.length < MAX_TURNS; text = nextMessage(intent, turns)) {
    messages.push({ id: crypto.randomUUID(), role: "user", parts: [{ type: "text", text }] });
    const start = Date.now();
    const stream = await transport.sendMessages({ trigger: "submit-message", chatId: "evals", messageId: undefined, messages, abortSignal: undefined });
    let reply: UIMessage | undefined;
    for await (const m of readUIMessageStream({ stream, terminateOnError: true })) reply = m;
    if (!reply) throw new Error("Genie sent no reply");
    messages.push(reply);

    const usage = (reply.metadata ?? {}) as { inputTokens?: number; outputTokens?: number };
    turns.push({
      user: text,
      reply: reply.parts.map((p) => (p.type === "text" ? p.text : "")).join("\n").trim(),
      calls: reply.parts.filter(isToolUIPart).map((p) => ({
        name: getToolName(p),
        input: (p.input ?? {}) as Record<string, unknown>,
        output: (p.state === "output-available" ? p.output : { error: "tool_failed" }) as Record<string, unknown>,
      })),
      ms: Date.now() - start,
      inputTokens: usage.inputTokens ?? 0,
      outputTokens: usage.outputTokens ?? 0,
    });
  }
  return turns;
}

// Start the request again if we hit the per-minute limit. null = still blocked.
async function runIntent(intent: Intent): Promise<Turn[] | null> {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return await converse(intent);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (!/too many requests/i.test(message)) throw err;
      if (attempt < 3) {
        console.log(`   limit reached, waiting ${WAIT_SECONDS} seconds`);
        await sleep(WAIT_SECONDS);
      }
    }
  }
  return null;
}

const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);
const cost = (t: Turn[]) => (sum(t.map((x) => x.inputTokens)) * PRICE.input + sum(t.map((x) => x.outputTokens)) * PRICE.output) / 1_000_000;

function report(results: Result[]): string {
  const n = results.length;
  const passed = results.filter((r) => r.passed).length;
  const broken = results.filter((r) => r.violations.length).length;
  const turns = results.flatMap((r) => r.turns);
  const times = turns.map((t) => t.ms).sort((a, b) => a - b);
  const at = (p: number) => `${(times[Math.min(times.length - 1, Math.floor(times.length * p))] / 1000).toFixed(1)} s`;
  const calls = (t: Turn[]) => sum(t.map((x) => x.calls.length));

  const rows = results.map((r) => {
    const notes = [r.failure, ...r.violations].filter(Boolean).join("; ");
    const ended = r.turns.at(-1)!.calls.some(isPlaced) ? "ordered" : r.turns.length === 1 ? "asked" : "no order";
    return `| ${r.id} | ${r.city} | ${r.text} | ${r.passed ? "pass" : "**fail**"} | ${ended} | ${calls(r.turns)} | ${notes} |`;
  });

  return `# Eval results

${n} of the ${INTENTS.length} sample requests, run end to end on ${BASE} (${new Date().toISOString().slice(0, 10)}).

| Measure | Result |
|---|---|
| Task success | ${passed} of ${n} (${Math.round((passed / n) * 100)}%) |
| Requests with a constraint violation | ${broken} of ${n} |
| Average tool calls per request | ${(calls(turns) / n).toFixed(1)} |
| Time per reply | median ${at(0.5)}, 95th percentile ${at(0.95)} |
| Average cost per request | $${(cost(turns) / n).toFixed(4)} at Gemini's paid price |
| Orders above ₹2,000 that needed a second yes | ${results.filter((r) => r.turns.some((t) => t.calls.some((c) => c.output.error === "high_value_needs_confirmation"))).length} |

| # | City | Request | Result | Ended with | Tool calls | Notes |
|---|---|---|---|---|---|---|
${rows.join("\n")}

Full conversations are in [results.json](results.json).
`;
}

function score(intent: Intent, turns: Turn[]): Result {
  const failure = taskFailure(intent, turns);
  const broken = violations(intent, turns);
  const passed = !failure && broken.length === 0;
  return { id: intent.id, city: intent.profile.city, text: intent.text, passed, failure, violations: broken, turns };
}

async function main() {
  const args = process.argv.slice(2);
  const only = args.map(Number).filter(Boolean);
  const saved: Result[] = existsSync(RESULTS) && !args.includes("fresh") ? JSON.parse(readFileSync(RESULTS, "utf8")) : [];
  // Score saved conversations again, in case the scoring rules changed
  const results = new Map(saved.map((r) => [r.id, score(INTENTS.find((i) => i.id === r.id)!, r.turns)]));
  const save = () => {
    const all = [...results.values()].sort((a, b) => a.id - b.id);
    writeFileSync(RESULTS, JSON.stringify(all, null, 1));
    writeFileSync(REPORT, report(all));
  };
  if (results.size) save();
  const todo = INTENTS.filter((i) => (only.length ? only.includes(i.id) : !results.has(i.id)));
  console.log(`Running ${todo.length} requests on ${BASE}`);

  for (const intent of todo) {
    let turns: Turn[] | null;
    try {
      turns = await runIntent(intent);
    } catch (err) {
      console.log(`#${intent.id} could not run: ${err instanceof Error ? err.message : err}`);
      continue; // no result saved, so the next run tries it again
    }
    if (!turns) {
      console.log("\nStill blocked, so this is probably the daily Gemini limit. Run it again later to continue.");
      break;
    }

    const result = score(intent, turns);
    results.set(intent.id, result);
    save();
    const why = [result.failure, ...result.violations].filter(Boolean).join("; ") || (isAvailable(intent) ? "" : "(nothing in the city matches exactly)");
    console.log(`#${intent.id} ${result.passed ? "pass" : "FAIL"}  ${intent.text}  ${why}`);
  }

  if (results.size) console.log(`\n${report([...results.values()].sort((a, b) => a.id - b.id)).split("\n| # |")[0].trim()}\n\nSaved to ${REPORT}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});