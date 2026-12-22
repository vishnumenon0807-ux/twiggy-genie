import { NextResponse } from "next/server";
import { z } from "zod";
import { getUserFromRequest } from "@/lib/auth";
import { cancelOrder } from "@/lib/services/orders";
import { errorResponse } from "@/lib/errors";

// POST /api/orders/<order id>/cancel
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return NextResponse.json({ error: "order_not_found" }, { status: 404 });

  try {
    return NextResponse.json(await cancelOrder(user, id));
  } catch (err) {
    return errorResponse(err);
  }
}