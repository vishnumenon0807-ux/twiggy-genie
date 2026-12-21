import { NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth";
import { setQuantitySchema, issues } from "@/lib/validation";
import { setQuantity, removeFromCart } from "@/lib/services/cart";
import { errorResponse } from "@/lib/errors";

type Ctx = { params: Promise<{ dishId: string }> };

// PATCH /api/cart/items/D0001 {"quantity":2}  (0 removes it)
export async function PATCH(req: Request, { params }: Ctx) {
  const user = await getUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const parsed = setQuantitySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_request", issues: issues(parsed.error) }, { status: 400 });
  }

  try {
    const { dishId } = await params;
    return NextResponse.json(await setQuantity(user, dishId, parsed.data.quantity));
  } catch (err) {
    return errorResponse(err);
  }
}

// DELETE /api/cart/items/D0001
export async function DELETE(req: Request, { params }: Ctx) {
  const user = await getUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  try {
    const { dishId } = await params;
    return NextResponse.json(await removeFromCart(user, dishId));
  } catch (err) {
    return errorResponse(err);
  }
}