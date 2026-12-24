import type { Metadata } from "next";
import { io } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { GenieChat } from "@/components/genie-chat";
import { mealSlot } from "@/lib/agent/prompt";
import { getUserFromHeaders } from "@/lib/auth";
import { isFinished } from "@/lib/order-status";
import { getCart } from "@/lib/services/cart";
import { listOrders, usualOrders } from "@/lib/services/orders";

export const metadata: Metadata = { title: "Genie | Twiggy Genie" };

// First ideas on an empty chat, by the time of day in India
const IDEAS: Record<string, string[]> = {
  breakfast: ["Idli or dosa for breakfast, under ₹200", "Something light and healthy", "The quickest breakfast you can get me"],
  lunch: ["A filling lunch under ₹300", "Biryani that arrives within 40 minutes", "Something healthy, not spicy"],
  "evening snacks": ["A spicy snack under ₹150", "Street food for two", "Something sweet"],
  dinner: ["Dinner for two under ₹600", "Something spicy from a well rated place", "North Indian, not too spicy"],
  "late night food": ["Whatever arrives fastest", "Something sweet", "Noodles under ₹250"],
};

const DIETS = { veg: "vegetarian", eggetarian: "eggetarian", jain: "Jain", nonveg: "eats everything" };

export default function GeniePage({ searchParams }: PageProps<"/genie">) {
  return (
    <Suspense fallback={<p className="m-auto animate-pulse text-muted">Opening Genie</p>}>
      <Genie searchParams={searchParams} />
    </Suspense>
  );
}

// Reads the session, so it runs on every request
async function Genie({ searchParams }: Pick<PageProps<"/genie">, "searchParams">) {
  await io(); // below we read the clock and the database, so never prerender this
  const { q } = await searchParams;
  const question = typeof q === "string" ? q.trim().slice(0, 500) : "";

  const user = await getUserFromHeaders(await headers());
  if (!user) redirect(question ? `/signup?q=${encodeURIComponent(question)}` : "/signup");

  const [cart, orders] = await Promise.all([getCart(user), listOrders(user)]);
  const onItsWay = orders.find((o) => !isFinished(o.status)); // newest first
  const usual = usualOrders(orders)[0]; // remembered from past orders
  const ideas = IDEAS[mealSlot().meal];

  return (
    <GenieChat
      profile={{ name: user.name, city: user.city, diet: DIETS[user.diet], allergens: user.allergens, defaultBudget: user.defaultBudget }}
      initialCart={cart}
      // as JSON, so its dates are strings like the ones in later updates
      initialOrder={onItsWay && JSON.parse(JSON.stringify(onItsWay))}
      ideas={usual ? [`My usual from ${usual.restaurant.name}`, ...ideas.slice(0, 2)] : ideas}
      firstMessage={question || undefined}
    />
  );
}