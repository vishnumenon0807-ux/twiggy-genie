import { rupees } from "@/lib/agent/trace";

export type Preview = {
  confirmationId: string;
  restaurant: { name: string };
  items: { dishId: string; name: string; quantity: number; lineTotal: number }[];
  total: number;
  etaMinutes: number;
  deliveryAddress: string;
};

// The bill. It stays in the chat; the button is there only while a yes is
// wanted. The button just sends "Yes" as a normal chat message: the
// confirmation id is checked on the server like any typed reply.
export function PreviewCard({ preview, secondYes = false, onConfirm }: { preview: Preview; secondYes?: boolean; onConfirm?: () => void }) {
  return (
    <section aria-label="Order preview" className="overflow-hidden rounded-2xl border border-line bg-milk">
      <div className="flex items-baseline justify-between gap-4 bg-linear-to-r from-mustard to-mustard-pale px-5 py-3">
        <h3 className="font-display text-xl font-bold">{preview.restaurant.name}</h3>
        <p className="shrink-0 text-sm font-medium">about {preview.etaMinutes} min</p>
      </div>
      <div className="p-5">
        <ul className="space-y-1.5">
          {preview.items.map((i) => (
            <li key={i.dishId} className="flex justify-between gap-4">
              <span>
                {i.quantity} × {i.name}
              </span>
              <span className="tabular-nums">{rupees(i.lineTotal)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 flex items-baseline justify-between gap-4 border-t-2 border-dashed border-line pt-3 font-display text-2xl font-bold">
          <span>Total</span>
          <span className="tabular-nums">{rupees(preview.total)}</span>
        </p>
        <p className="mt-2 text-sm text-muted">To {preview.deliveryAddress}</p>
        {onConfirm && (
          <button
            onClick={onConfirm}
            className="mt-4 w-full rounded-xl bg-linear-to-r from-tomato to-tomato-deep px-5 py-3 font-semibold text-milk hover:from-tomato-deep"
          >
            {secondYes ? `Yes, I'm sure, order for ${rupees(preview.total)}` : `Yes, order for ${rupees(preview.total)}`}
          </button>
        )}
      </div>
    </section>
  );
}