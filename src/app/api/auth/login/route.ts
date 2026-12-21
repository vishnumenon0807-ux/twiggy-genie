import { NextResponse } from "next/server";
import { loginSchema, issues } from "@/lib/validation";
import { verifyPassword, issueToken, publicUser, SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/auth";
import { findUserByEmail } from "@/lib/services/users";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_request", issues: issues(parsed.error) }, { status: 400 });
  }

  const user = await findUserByEmail(parsed.data.email);
  // Same error for unknown email and wrong password, so the response
  // does not reveal which emails have accounts
  if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
    return NextResponse.json({ error: "invalid_credentials" }, { status: 401 });
  }

  const token = await issueToken(user.id);
  const res = NextResponse.json({ token, user: publicUser(user) });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  return res;
}