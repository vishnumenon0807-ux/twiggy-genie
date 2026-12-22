import { NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth";
import { placeOrderSchema, issues } from "@/lib/validation";
import { placeOrder, listOrders } from "@/lib/services/orders";
import { errorResponse } from "@/lib/errors";

// GET /api/orders: your recent orders, newest first
export async function GET(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json({ orders: await listOrders(user) });
}

// POST /api/orders {"confirmationId":"cf_...","confirmHighValue":false}
export async function POST(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const parsed = placeOrderSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_request", issues: issues(parsed.error) }, { status: 400 });
  }

  try {
    const order = await placeOrder(user, parsed.data.confirmationId, parsed.data.confirmHighValue);
    return NextResponse.json(order, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}