// The daily limits on chat messages, against a real Postgres
import { eq } from "drizzle-orm";
import { beforeEach, expect, it, vi } from "vitest";

vi.mock("@/db", () => import("./db"));

import { db } from "@/db";
import { chatUsage } from "@/db/schema";
import { APP_LIMIT, chatRefusal, USER_LIMIT } from "@/lib/chat-limit";

const HI = [{ role: "user", parts: [{ type: "text", text: "hi" }] }];
const countOf = async (who: string) => (await db.select().from(chatUsage).where(eq(chatUsage.who, who)))[0]?.count ?? 0;

beforeEach(async () => {
  await db.delete(chatUsage);
});

it("stops one user at the limit, without using up everyone else's share", async () => {
  for (let i = 0; i < USER_LIMIT; i++) expect(await chatRefusal("asha", HI)).toBeNull();
  for (let i = 0; i < 5; i++) expect(await chatRefusal("asha", HI)).toContain("daily limit");

  expect(await countOf("everyone")).toBe(USER_LIMIT);
  expect(await chatRefusal("ravi", HI)).toBeNull();
});

it("stops everyone when the whole app reaches its limit", async () => {
  await chatRefusal("asha", HI);
  await db.update(chatUsage).set({ count: APP_LIMIT }).where(eq(chatUsage.who, "everyone"));
  expect(await chatRefusal("someone new", HI)).toContain("Genie has reached its limit");
});

it("starts again the next day", async () => {
  await chatRefusal("asha", HI);
  await db.update(chatUsage).set({ day: "2020-01-01", count: 9999 });
  expect(await chatRefusal("asha", HI)).toBeNull();
});

it("refuses a huge conversation before counting it", async () => {
  const huge = [{ role: "user", parts: [{ type: "text", text: "x".repeat(200_000) }] }];
  expect(await chatRefusal("asha", huge)).toContain("too long");
  expect(await countOf("asha")).toBe(0);
});