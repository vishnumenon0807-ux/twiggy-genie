import { NextResponse } from "next/server";
import { z } from "zod";
import { getUserFromRequest } from "@/lib/auth";
import { trackOrder } from "@/lib/services/orders";
import { errorResponse } from "@/lib/errors";

// GET /api/orders/<order id>: status and timeline
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUserFromRequest(req);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  // not a uuid = cannot be an order; answer 404 instead of a database error
  if (!z.uuid().safeParse(id).success) return NextResponse.json({ error: "order_not_found" }, { status: 404 });

  try {
    return NextResponse.json(await trackOrder(user, id));
  } catch (err) {
    return errorResponse(err);
  }
}