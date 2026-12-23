// Turns a raw tool call into one readable line for the chat, e.g.
// "Searched for dosa, under ₹300: 4 restaurants". No imports from the
// server here, because this runs in the browser.

type Data = Record<string, unknown>;

export const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

// What each tool is doing while it runs
const RUNNING: Record<string, string> = {
  search_restaurants: "Searching restaurants",
  get_menu: "Reading the menu",
  add_allergy: "Saving your allergy",
  add_to_cart: "Adding to your cart",
  update_cart_item: "Changing the quantity",
  remove_from_cart: "Removing from your cart",
  clear_cart: "Emptying your cart",
  view_cart: "Checking your cart",
  preview_order: "Pricing the order",
  place_order: "Placing the order",
  track_order: "Checking your order",
  list_orders: "Looking at your past orders",
  cancel_order: "Cancelling the order",
};

// Tools that can change the cart: the cart panel reloads after them
export const CART_TOOLS = new Set(["add_to_cart", "update_cart_item", "remove_from_cart", "clear_cart", "place_order"]);

function searchFilters(input: Data): string {
  const parts = [
    input.query ?? input.cuisine ?? "food",
    input.query && input.cuisine,
    input.vegOnly && "veg only",
    input.maxPrice && `under ${rupees(Number(input.maxPrice))}`,
    input.minRating && `rated ${input.minRating}+`,
    input.maxEtaMinutes && `within ${input.maxEtaMinutes} min`,
    input.minSpice && `spice ${input.minSpice}+`,
    input.maxSpice !== undefined && `spice ${input.maxSpice} or less`,
  ];
  return parts.filter(Boolean).join(", ");
}

export type TraceLine = { state: "running" | "done" | "refused"; text: string };

export function traceLine(name: string, input: Data = {}, output?: Data): TraceLine {
  if (!output) return { state: "running", text: RUNNING[name] ?? name };
  if (output.error) return { state: "refused", text: refusal(output) };
  return { state: "done", text: finished(name, input, output) };
}

function refusal(output: Data): string {
  switch (output.error) {
    case "dish_not_allowed":
      return `Blocked ${output.message}`;
    case "cart_has_other_restaurant":
      return "Not added: your cart has another restaurant's food";
    case "user_has_not_confirmed":
      return "Not ordered: waiting for your yes";
    case "over_price_limit":
      return `Stopped: ${rupees(Number(output.total))} is over your ${rupees(Number(output.limit))} limit`;
    case "spoken_yes_not_enough":
      return "Not ordered: tap the button to confirm";
    case "high_value_needs_confirmation":
      return `Not ordered: ${rupees(Number(output.total))} needs a second yes`;
    case "cart_changed":
      return "Not ordered: the cart changed since the preview";
    case "confirmation_expired":
      return "Not ordered: the preview expired";
    case "confirmation_used":
      return "Not ordered again: this order was already placed";
    default:
      return String(output.message ?? "That did not work");
  }
}

function finished(name: string, input: Data, output: Data): string {
  const items = (output.items ?? []) as { dishId: string; name: string; quantity: number }[];
  const dish = items.find((i) => i.dishId === String(input.dishId).toUpperCase());

  switch (name) {
    case "search_restaurants":
      return `Searched for ${searchFilters(input)}: ${plural(Number(output.count), "restaurant")}`;
    case "get_menu":
      return `Read the menu of ${(output.restaurant as { name: string }).name}`;
    case "add_allergy":
      return `Saved to your profile: ${(output.allergens as string[]).join(", ").replaceAll("_", " ")}`;
    case "add_to_cart":
      return dish ? `Added ${dish.name}, now ${dish.quantity} in your cart` : "Added to your cart";
    case "update_cart_item":
      return dish ? `Changed ${dish.name} to ${dish.quantity}` : "Removed a dish from your cart";
    case "remove_from_cart":
      return "Removed a dish from your cart";
    case "clear_cart":
      return "Emptied your cart";
    case "view_cart":
      return `Checked your cart: ${plural(Number(output.itemCount), "item")}`;
    case "preview_order":
      return `Priced the order: ${rupees(Number(output.total))}, nothing ordered yet`;
    case "place_order":
      return `Placed the order: ${rupees(Number(output.total))}`;
    case "track_order":
      return `Checked your order: ${String(output.status).toLowerCase().replaceAll("_", " ")}`;
    case "list_orders":
      return `Looked at ${plural((output.orders as unknown[]).length, "past order")}`;
    case "cancel_order":
      return "Cancelled the order";
    default:
      return name;
  }
}