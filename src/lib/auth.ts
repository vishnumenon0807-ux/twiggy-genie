import { randomBytes, scrypt as scryptCallback, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { users, apiTokens } from "@/db/schema";

const scrypt = promisify(scryptCallback) as (password: string, salt: Buffer, keylen: number) => Promise<Buffer>;

const TOKEN_TTL_DAYS = 30;
export const SESSION_COOKIE = "twiggy_token";
export const SESSION_MAX_AGE = TOKEN_TTL_DAYS * 24 * 60 * 60; // seconds

export type User = typeof users.$inferSelect;

// Stored as "scrypt$<salt hex>$<key hex>"
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, saltHex, keyHex] = stored.split("$");
  if (algo !== "scrypt" || !saltHex || !keyHex) return false;
  const expected = Buffer.from(keyHex, "hex");
  const actual = await scrypt(password, Buffer.from(saltHex, "hex"), expected.length);
  return timingSafeEqual(actual, expected); // constant time compare
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

// Create a random bearer token. The raw token goes back to the client once;
// only its hash is stored.
export async function issueToken(userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.insert(apiTokens).values({
    userId,
    tokenHash: sha256(token),
    expiresAt: new Date(Date.now() + SESSION_MAX_AGE * 1000),
  });
  return token;
}

// Read the token from "Authorization: Bearer ..." (API and MCP clients)
// or from the session cookie (the web app)
function readToken(headers: Pick<Headers, "get">): string | null {
  const bearer = headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (bearer) return bearer.trim();
  const cookie = headers.get("cookie")?.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`))?.[1];
  return cookie ? decodeURIComponent(cookie) : null;
}

export function getUserFromRequest(req: Request): Promise<User | null> {
  return getUserFromHeaders(req.headers);
}

// Pages have no Request object, only headers()
export async function getUserFromHeaders(headers: Pick<Headers, "get">): Promise<User | null> {
  const token = readToken(headers);
  if (!token) return null;
  const rows = await db
    .select({ user: users })
    .from(apiTokens)
    .innerJoin(users, eq(apiTokens.userId, users.id))
    .where(and(eq(apiTokens.tokenHash, sha256(token)), gt(apiTokens.expiresAt, new Date())))
    .limit(1);
  return rows[0]?.user ?? null;
}

// Log out: delete the token, so a copied cookie stops working too
export async function revokeToken(req: Request): Promise<void> {
  const token = readToken(req.headers);
  if (token) await db.delete(apiTokens).where(eq(apiTokens.tokenHash, sha256(token)));
}

// What we send back to clients: never the password hash
export function publicUser(u: User) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    city: u.city,
    address: u.address,
    diet: u.diet,
    allergens: u.allergens,
    defaultBudget: u.defaultBudget,
  };
}