"use client";

import { useEffect, useState } from "react";
import { clock, rupees } from "@/lib/agent/trace";
import type { OrderStatus } from "@/lib/order-status";

// An order as JSON, so its times are strings
export type LiveOrder = {
  orderId: string;
  status: OrderStatus;
  canCancel: boolean;
  restaurant: { name: string };
  total: number;
  deliveryAddress: string;
  expectedDeliveryAt: string;
  timeline: { status: OrderStatus; at: string; done: boolean }[];
};

export const STATUS_TEXT: Record<OrderStatus, string> = {
  PLACED: "Order placed",
  ACCEPTED: "Accepted by the restaurant",
  PREPARING: "Being prepared",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

const finished = (o: LiveOrder) => o.status === "DELIVERED" || o.status === "CANCELLED";

// Follows one order. The server pushes a new copy when the status changes,
// so this never polls. EventSource reconnects by itself if the line drops.
export function LiveOrderCard({ order: first, onUpdate }: { order: LiveOrder; onUpdate: (order: LiveOrder) => void }) {
  const [order, setOrder] = useState(first);
  const [error, setError] = useState("");
  const done = finished(order);

  useEffect(() => {
    if (done) return;
    const events = new EventSource(`/api/orders/${first.orderId}/events`);
    events.onmessage = (e) => {
      const next = JSON.parse(e.data) as LiveOrder;
      setOrder(next);
      onUpdate(next);
    };
    return () => events.close();
  }, [first.orderId, done, onUpdate]);

  async function cancel() {
    if (!window.confirm(`Cancel your order from ${order.restaurant.name}?`)) return;
    setError("");
    const res = await fetch(`/api/orders/${order.orderId}/cancel`, { method: "POST" }).catch(() => null);
    if (!res?.ok) {
      setError(res?.status === 409 ? "Too late to cancel: the kitchen has started." : "Could not cancel. Please try again.");
      return;
    }
    const next = (await res.json()) as LiveOrder;
    setOrder(next);
    onUpdate(next);
  }

  return (
    <section aria-label="Your order" className="rounded-2xl bg-linear-to-br from-slate-soft to-slate-deep p-5 text-milk">
      <h3 aria-live="polite" className="font-display text-2xl font-bold">
        {STATUS_TEXT[order.status]}
      </h3>
      <p className="mt-1 text-mustard-pale">
        {order.restaurant.name}, {rupees(order.total)}
      </p>

      {order.status !== "CANCELLED" && (
        <>
          <ol className="mt-5">
            {order.timeline.map((step, i) => {
              const last = i === order.timeline.length - 1;
              const current = step.status === order.status && !last;
              return (
                <li key={step.status} className="flex gap-3">
                  <span className="flex flex-col items-center" aria-hidden="true">
                    <span
                      className={`mt-1.5 size-3 shrink-0 rounded-full ${step.done ? "bg-mustard" : "border-2 border-milk/40"} ${current ? "ring-4 ring-mustard/30 motion-safe:animate-pulse" : ""}`}
                    />
                    {!last && <span className={`my-1 w-0.5 flex-1 ${order.timeline[i + 1].done ? "bg-mustard" : "bg-milk/25"}`} />}
                  </span>
                  <span className={`flex flex-1 justify-between gap-3 ${last ? "" : "pb-4"} ${step.done ? "" : "text-milk/70"}`}>
                    <span className={current ? "font-semibold" : ""}>{STATUS_TEXT[step.status]}</span>
                    <span className="text-sm tabular-nums">{clock(step.at)}</span>
                  </span>
                </li>
              );
            })}
          </ol>
          <p className="mt-4 border-t border-milk/20 pt-3 text-sm text-mustard-pale">To {order.deliveryAddress}</p>
        </>
      )}

      {order.canCancel && (
        <button onClick={cancel} className="mt-3 text-sm font-semibold underline underline-offset-4 hover:text-mustard">
          Cancel order
        </button>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-mustard">
          {error}
        </p>
      )}
    </section>
  );
}