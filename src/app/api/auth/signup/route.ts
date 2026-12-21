import { NextResponse } from "next/server";
import { signupSchema, issues } from "@/lib/validation";
import { normaliseCity, CITY_CENTRES } from "@/lib/cities";
import { hashPassword, issueToken, publicUser, SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/auth";
import { createUser, findUserByEmail } from "@/lib/services/users";
import { isUniqueViolation } from "@/lib/db-errors";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = signupSchema.safeParse(body);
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

  if (await findUserByEmail(input.email)) {
    return NextResponse.json({ error: "email_taken" }, { status: 409 });
  }

    // Two signups with the same email can both pass the check above. The
  // unique constraint on email stops the second insert; answer it with 409.
  let user;
  try {
    user = await createUser({
      email: input.email,
      passwordHash: await hashPassword(input.password),
      name: input.name,
      city,
      address: input.address,
      diet: input.diet,
      allergens: input.allergens,
      budget: input.budget,
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      return NextResponse.json({ error: "email_taken" }, { status: 409 });
    }
    throw err;
  }
  const token = await issueToken(user.id);

  const res = NextResponse.json({ token, user: publicUser(user) }, { status: 201 });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  return res;
}