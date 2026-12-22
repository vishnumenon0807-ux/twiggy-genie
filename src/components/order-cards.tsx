import { clock, rupees } from "@/lib/agent/trace";

export type Preview = {
  confirmationId: string;
  restaurant: { name: string };
  items: { dishId: string; name: string; quantity: number; lineTotal: number }[];
  total: number;
  etaMinutes: number;
  deliveryAddress: string;
};

export type PlacedOrder = {
  orderId: string;
  restaurant: { name: string };
  total: number;
  deliveryAddress: string;
  expectedDeliveryAt: string;
};

// The bill. The button only sends "Yes" as a normal chat message: the
// confirmation id is checked on the server like any typed reply.
export function PreviewCard({ preview, secondYes, onConfirm }: { preview: Preview; secondYes: boolean; onConfirm: () => void }) {
  return (
    <section aria-label="Order preview" className="rounded-2xl border border-line bg-milk p-5">
      <h3 className="font-display text-xl font-bold">{preview.restaurant.name}</h3>
      <ul className="mt-3 space-y-1.5">
        {preview.items.map((i) => (
          <li key={i.dishId} className="flex justify-between gap-4">
            <span>
              {i.quantity} × {i.name}
            </span>
            <span className="tabular-nums">{rupees(i.lineTotal)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 flex justify-between gap-4 border-t border-line pt-3 font-semibold">
        <span>Total</span>
        <span className="tabular-nums">{rupees(preview.total)}</span>
      </p>
      <p className="mt-3 text-sm text-muted">
        To {preview.deliveryAddress}, in about {preview.etaMinutes} min
      </p>
      <button
        onClick={onConfirm}
        className="mt-4 w-full rounded-xl bg-linear-to-r from-tomato to-tomato-deep px-5 py-3 font-semibold text-milk hover:from-tomato-deep"
      >
        {secondYes ? `Yes, I'm sure, order for ${rupees(preview.total)}` : `Yes, order for ${rupees(preview.total)}`}
      </button>
    </section>
  );
}

export function PlacedCard({ order }: { order: PlacedOrder }) {
  return (
    <section aria-label="Order placed" className="rounded-2xl bg-linear-to-br from-slate-soft to-slate-deep p-5 text-milk">
      <h3 className="font-display text-xl font-bold">Order placed</h3>
      <p className="mt-1">
        {order.restaurant.name}, {rupees(order.total)}
      </p>
      <p className="mt-3 text-sm text-mustard-pale">
        Arriving around {clock(order.expectedDeliveryAt)} at {order.deliveryAddress}
      </p>
    </section>
  );
}