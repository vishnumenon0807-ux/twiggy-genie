import { NextResponse } from "next/server";
import { revokeToken, SESSION_COOKIE } from "@/lib/auth";

// POST /api/auth/logout: ends this session on the server and in the browser
export async function POST(req: Request) {
  await revokeToken(req);
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE);
  return res;
}