import { NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth";
import { addToCartSchema, issues } from "@/lib/validation";
import { addToCart } from "@/lib/services/cart";
import { errorResponse } from "@/lib/errors";

// POST /api/cart/items {"dishId":"D0001","quantity":1}
export async function POST(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const parsed = addToCartSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_request", issues: issues(parsed.error) }, { status: 400 });
  }

  try {
    return NextResponse.json(await addToCart(user, parsed.data.dishId, parsed.data.quantity));
  } catch (err) {
    return errorResponse(err);
  }
}