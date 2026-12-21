import { NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth";
import { getCart, clearCart } from "@/lib/services/cart";

// GET /api/cart: the signed-in user's cart
export async function GET(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await getCart(user));
}

// DELETE /api/cart: empty the cart
export async function DELETE(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await clearCart(user));
}