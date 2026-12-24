import { sql } from "drizzle-orm";
import { db } from "@/db";
import { chatUsage } from "@/db/schema";

// Every chat message costs money at Gemini, so each day has two limits: one
// per user, and one for the whole app, because anyone can make new accounts.
export const USER_LIMIT = 50;
export const APP_LIMIT = Number(process.env.CHAT_DAILY_LIMIT ?? 1000);

// A long conversation costs more, so its size is limited too
const MAX_CHARACTERS = 200_000;

const TODAY = sql`(now() at time zone 'Asia/Kolkata')::date`;

// Add one to a counter, but only if it is still below its limit. This is one
// SQL statement, so two messages at the same moment cannot both take the
// last place.
async function countOne(who: string, limit: number): Promise<boolean> {
  const rows = await db
    .insert(chatUsage)
    .values({ day: TODAY, who, count: 1 })
    .onConflictDoUpdate({
      target: [chatUsage.day, chatUsage.who],
      set: { count: sql`${chatUsage.count} + 1` },
      setWhere: sql`${chatUsage.count} < ${limit}`,
    })
    .returning({ count: chatUsage.count });
  return rows.length > 0; // no row came back: the limit is reached
}

// Returns why this message is refused, or null if it can go to Genie. The
// user is counted first, so messages refused by that limit do not use up
// the app's total.
export async function chatRefusal(userId: string, messages: unknown[]): Promise<string | null> {
  if (JSON.stringify(messages).length > MAX_CHARACTERS) {
    return "This chat has become too long. Refresh the page to start a new one. Your cart is saved.";
  }
  if (!(await countOne(userId, USER_LIMIT))) {
    return `You have sent ${USER_LIMIT} messages today, which is the daily limit. It resets at midnight. Your cart and orders are safe.`;
  }
  if (!(await countOne("everyone", APP_LIMIT))) {
    return "Genie has reached its limit for today. It resets at midnight, Indian time. Your cart and orders are safe.";
  }
  return null;
}
