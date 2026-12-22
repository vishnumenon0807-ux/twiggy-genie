// Talk to Genie from the terminal, before the web UI exists.
//   npm run chat                              -> live site
//   npm run chat -- http://localhost:3000     -> local dev server
import { createInterface } from "node:readline/promises";
import { DefaultChatTransport, readUIMessageStream, type UIMessage } from "ai";

const BASE = process.argv[2] ?? "https://twiggy-genie-ten.vercel.app";
const PROFILE = { diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 500 };

async function main() {
  const res = await fetch(`${BASE}/api/eval/token`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(PROFILE),
  });
  if (!res.ok) throw new Error(`Could not get a token: ${res.status}`);
  const { token } = (await res.json()) as { token: string };

  const transport = new DefaultChatTransport({
    api: `${BASE}/api/chat`,
    headers: { Authorization: `Bearer ${token}` },
  });
  const messages: UIMessage[] = [];
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  console.log(`Genie at ${BASE}. Profile: ${JSON.stringify(PROFILE)}. Type "exit" to stop.`);

  while (true) {
    const text = (await rl.question("\nYou: ")).trim();
    if (text === "exit") break;
    if (!text) continue;
    messages.push({ id: crypto.randomUUID(), role: "user", parts: [{ type: "text", text }] });

    try {
      const stream = await transport.sendMessages({
        trigger: "submit-message",
        chatId: "terminal",
        messageId: undefined,
        messages,
        abortSignal: undefined,
      });
      let reply: UIMessage | undefined;
      for await (const m of readUIMessageStream({ stream, terminateOnError: true })) reply = m;
      if (!reply) continue;
      messages.push(reply);

      for (const p of reply.parts) {
        if (p.type === "text") console.log(`Genie: ${p.text}`);
        if (p.type.startsWith("tool-") && "input" in p) {
          const out = ("output" in p ? p.output : undefined) as { error?: string } | undefined;
          console.log(`  [${p.type.slice(5)} ${JSON.stringify(p.input)}${out?.error ? ` -> ${out.error}` : ""}]`);
        }
      }
    } catch (err) {
      console.log(`Error: ${err instanceof Error ? err.message : err}`);
    }
  }
  rl.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});