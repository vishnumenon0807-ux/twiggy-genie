import type { UIMessage } from "ai";

// "a dessert under 150": the most this order may cost, read from the user's
// own words. The prompt also asks the model to respect it, but in two eval
// runs the model forgot after a few empty searches. So code remembers.

// "under 300", "less than ₹1,200", "up to 200". Not "within 30 minutes",
// and not "under 200 each", which is a price per dish.
const BEFORE = /(?:under|below|within|less than|not more than|no more than|up ?to|upto|max(?:imum)?)\s*(?:of\s*)?(?:₹|rs\.?|inr)?\s*(\d[\d,]*)(?!\d)(?!\s*(?:min|hour|hr|km|star|%|each|per|a dish))/giu;
// "300 se kam", "300 ke andar", "300 or less", "300 रुपये से कम", "300 is fine"
const AFTER = /(?:₹|rs\.?)?\s*(\d[\d,]*)\s*(?:₹|rs\.?|rupees|rupaye|रुपये|रुपए)?\s*(?:se kam|ke andar|tak|or less|max|is (?:fine|ok|okay)|से कम|के अंदर|तक)(?!\p{L})/giu;
const NO_LIMIT = /\b(?:no (?:price |budget )?limit|any price|price (?:doesn'?t|does not) matter|forget the (?:budget|limit|price))\b/i;
const AGREES = /^\s*(?:yes|yeah|yep|ok|okay|sure|fine|go ahead|that'?s (?:fine|ok|okay)|haan|haanji|theek|thik|हाँ|हां|ठीक)(?!\p{L})/iu;

const number = (text: string) => Number(text.replaceAll(",", ""));
const textOf = (m: UIMessage) => m.parts.map((p) => (p.type === "text" ? p.text : "")).join("\n");

function statedLimit(text: string): number | null {
  const found = [...text.matchAll(BEFORE), ...text.matchAll(AFTER)].map((m) => number(m[1])).filter((n) => n > 0);
  return found.length ? Math.min(...found) : null;
}

export function priceLimit(history: UIMessage[]): number | null {
  let limit: number | null = null;
  let lastReply = "";

  for (const message of history) {
    const text = textOf(message);

    if (message.role === "assistant") {
      lastReply = text;
      const ordered = message.parts.some(
        (p) => p.type === "tool-place_order" && "output" in p && !!(p.output as { orderId?: string } | undefined)?.orderId
      );
      if (ordered) limit = null; // the next order starts fresh
      continue;
    }

    const stated = statedLimit(text);
    if (stated !== null) limit = stated;
    else if (NO_LIMIT.test(text)) limit = null;
    else if (limit !== null && AGREES.test(text)) {
      // "The cheapest is ₹184, is that ok?" "Yes": they agreed to that price.
      // "You choose" is not a yes, so it does not raise the limit.
      const shown = [...lastReply.matchAll(/₹\s?(\d[\d,]*)/g)].map((m) => number(m[1]));
      limit = Math.max(limit, ...shown);
    }
  }
  return limit;
}