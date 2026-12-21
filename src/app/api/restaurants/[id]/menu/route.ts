import { NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth";
import { getMenu } from "@/lib/services/restaurants";

// GET /api/restaurants/R001/menu
// Every dish, each marked allowed or not for the signed-in user.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  const menu = await getMenu(user, id);
  if (!menu) return NextResponse.json({ error: "restaurant_not_found" }, { status: 404 });

  return NextResponse.json(menu);
}