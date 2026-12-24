// Which dishes get a card under Genie's reply
import { expect, it } from "vitest";
import { namedDishes } from "@/components/dish-picks";

const dish = (id: string, name: string, price: number) => ({ id, name, price, vegType: "veg", spiceLevel: 0, etaMinutes: 30 });
const SEARCH = [
  {
    results: [
      { name: "Coastal Point 47", sampleDishes: [dish("A1", "Rasmalai (Large)", 151), dish("A2", "Rasmalai (Large)", 100), dish("A3", "Rasmalai", 126)] },
      { name: "Chaat Point 23", sampleDishes: [dish("B1", "Rasmalai", 151)] },
      { name: "Chaat Point 2", sampleDishes: [dish("C1", "Rasmalai", 90)] },
    ],
  },
];
const ids = (reply: string) => namedDishes(reply, SEARCH).map((d) => d.id);

it("uses the price to tell two dishes with the same name apart", () => {
  expect(ids("1. **Coastal Point 47** – Rasmalai (Large) ₹100 (50 min)")).toEqual(["A2"]);
  expect(ids("1. **Coastal Point 47** – Rasmalai (Large) ₹151 (55 min)")).toEqual(["A1"]);
});

it("gives each restaurant its own card, in the order Genie wrote them", () => {
  expect(ids("- Rasmalai from Chaat Point 23, ₹151\n- Rasmalai (Large) from Coastal Point 47, ₹100")).toEqual(["B1", "A2"]);
});

it("works when the restaurant is not on the same line", () => {
  expect(ids("At Chaat Point 23 you could have:\n- Rasmalai, ₹151")).toEqual(["B1"]);
});

it("gives an invented dish no card", () => {
  expect(ids("How about Mango Kulfi from Chaat Point 23?")).toEqual([]);
});