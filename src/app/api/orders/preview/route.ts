import { NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth";
import { previewOrder } from "@/lib/services/orders";
import { errorResponse } from "@/lib/errors";

// POST /api/orders/preview: price the cart and get a confirmation id
export async function POST(req: Request) {
  const user = await getUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    return NextResponse.json(await previewOrder(user));
  } catch (err) {
    return errorResponse(err);
  }
}