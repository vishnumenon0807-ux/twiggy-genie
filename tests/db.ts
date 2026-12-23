// A real Postgres that runs inside the test process (PGlite), with our own
// migrations. No network and no secrets, so it also runs in CI.
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "@/db/schema";

async function create() {
  const client = new PGlite();
  for (const file of readdirSync("drizzle").filter((f) => f.endsWith(".sql")).sort()) {
    await client.exec(readFileSync(`drizzle/${file}`, "utf8"));
  }
  const database = drizzle(client, { schema });
  // Neon's HTTP driver has batch() for transactions. PGlite does not, so
  // here the statements simply run one after the other.
  const batch = async (statements: PromiseLike<unknown>[]) => {
    for (const s of statements) await s;
  };
  return Object.assign(database, { batch });
}

export const db = await create();