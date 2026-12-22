// Order status is worked out from the time since the order was placed,
// so no background job is needed (fits serverless). ORDER_SIM_SPEED > 1
// makes the simulator run faster, e.g. 10 = ten times faster for demos.

export const STATUSES = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const;
export type OrderStatus = (typeof STATUSES)[number] | "CANCELLED";

const DEFAULT_SPEED = Number(process.env.ORDER_SIM_SPEED ?? "1") || 1;

// When each status starts, in minutes after placing:
// accepted +1, preparing +2, out for delivery once the slowest dish is ready,
// delivered at the quoted ETA (prep + travel), counted from preparing.
export function orderTimeline(placedAt: Date, prepMinutes: number, etaMinutes: number, speed = DEFAULT_SPEED) {
  const at = (minutes: number) => new Date(placedAt.getTime() + (minutes * 60_000) / speed);
  return [
    { status: "PLACED" as const, at: at(0) },
    { status: "ACCEPTED" as const, at: at(1) },
    { status: "PREPARING" as const, at: at(2) },
    { status: "OUT_FOR_DELIVERY" as const, at: at(2 + prepMinutes) },
    { status: "DELIVERED" as const, at: at(2 + etaMinutes) },
  ];
}

export function statusAt(
  timeline: ReturnType<typeof orderTimeline>,
  now: Date,
  cancelledAt: Date | null
): OrderStatus {
  if (cancelledAt) return "CANCELLED";
  let current: OrderStatus = "PLACED";
  for (const step of timeline) if (step.at <= now) current = step.status;
  return current;
}

// Cancelling is only allowed before the kitchen starts cooking
export function canCancel(status: OrderStatus): boolean {
  return status === "PLACED" || status === "ACCEPTED";
}

// Nothing more will happen to this order
export function isFinished(status: OrderStatus): boolean {
  return status === "DELIVERED" || status === "CANCELLED";
}