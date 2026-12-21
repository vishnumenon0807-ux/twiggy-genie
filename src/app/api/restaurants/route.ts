import { NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth";
import { searchSchema, issues } from "@/lib/validation";
import { searchRestaurants } from "@/lib/services/restaurants";

// GET /api/restaurants?cuisine=Chinese&maxPrice=300&maxEtaMinutes=40&sort=eta
// Searches the signed-in user's city, with their diet and allergens applied.
export async function GET(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const params = Object.fromEntries(new URL(req.url).searchParams);
  const parsed = searchSchema.safeParse(params);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_request", issues: issues(parsed.error) }, { status: 400 });
  }

  const results = await searchRestaurants(user, parsed.data);
  return NextResponse.json({ city: user.city, count: results.length, results });
}