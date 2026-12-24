import { describe, expect, it } from "vitest";
import { dishProblem, orderStatus, withinHours } from "../lib/rules";

const dish = { name: "Test", vegType: "veg" as const, jainFriendly: false, allergens: ["peanut"] };

describe("dishProblem", () => {
  it("blocks an allergen", () => {
    expect(dishProblem(dish, { diet: "nonveg", allergens: ["peanut"] })).toContain("peanut");
  });
  it("blocks egg for veg but not for eggetarian", () => {
    const egg = { ...dish, vegType: "egg" as const, allergens: [] };
    expect(dishProblem(egg, { diet: "veg", allergens: [] })).not.toBeNull();
    expect(dishProblem(egg, { diet: "eggetarian", allergens: [] })).toBeNull();
  });
  it("blocks non-Jain food for Jain users", () => {
    expect(dishProblem(dish, { diet: "jain", allergens: [] })).not.toBeNull();
  });
});

describe("opening hours", () => {
  it("handles a restaurant open past midnight (times in IST)", () => {
    expect(withinHours("18:00-02:00", new Date("2026-12-24T01:00:00+05:30"))).toBe(true);
    expect(withinHours("18:00-02:00", new Date("2026-12-24T12:00:00+05:30"))).toBe(false);
  });
});

describe("order status", () => {
  it("moves forward with time and stops at DELIVERED", () => {
    const o = { placedAt: new Date(0), cancelledAt: null };
    expect(orderStatus(o, 60, new Date(0))).toBe("PLACED");
    expect(orderStatus(o, 60, new Date(150_000))).toBe("PREPARING");
    expect(orderStatus(o, 60, new Date(999_000))).toBe("DELIVERED");
  });
});
