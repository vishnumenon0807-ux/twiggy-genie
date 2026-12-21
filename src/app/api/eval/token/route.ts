import { NextResponse } from "next/server";
import { randomBytes, randomUUID } from "node:crypto";
import { profileSchema, issues } from "@/lib/validation";
import { normaliseCity, CITY_CENTRES } from "@/lib/cities";
import { hashPassword, issueToken } from "@/lib/auth";
import { createUser } from "@/lib/services/users";

// Test contract: POST {"diet","allergens","city","budget"} creates a fresh
// user with that profile and returns {"token"} to use as the MCP bearer token.
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = profileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_request", issues: issues(parsed.error) }, { status: 400 });
  }
  const input = parsed.data;

  const city = normaliseCity(input.city);
  if (!city) {
    return NextResponse.json(
      { error: "unsupported_city", supported: Object.keys(CITY_CENTRES) },
      { status: 400 }
    );
  }

  // A throwaway account: unique email, random password nobody ever sees
  const user = await createUser({
    email: `eval-${randomUUID()}@twiggy.test`,
    passwordHash: await hashPassword(randomBytes(24).toString("base64url")),
    name: "Eval user",
    city,
    address: input.address,
    diet: input.diet,
    allergens: input.allergens,
    budget: input.budget,
  });

  const token = await issueToken(user.id);
  return NextResponse.json({ token });
}