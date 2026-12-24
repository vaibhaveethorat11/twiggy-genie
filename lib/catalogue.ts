import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { dishes, restaurants, users } from "@/db/schema";
import { ALLERGENS } from "@/lib/profile";
import { dishProblem, isOpenNow, travelMinutes } from "@/lib/rules";
import { OrderError } from "@/lib/errors";

export type User = typeof users.$inferSelect;

export const searchSchema = z.object({
  query: z.string().optional().describe("Part of a dish or restaurant name"),
  cuisine: z.string().optional(),
  vegOnly: z.boolean().optional(),
  maxPrice: z.number().optional().describe("Highest price per dish in rupees"),
  minRating: z.number().optional().describe("Lowest restaurant rating"),
  maxEtaMinutes: z.number().optional(),
  minSpice: z.number().int().min(0).max(5).optional(),
  maxSpice: z.number().int().min(0).max(5).optional(),
  excludeAllergens: z.array(z.enum(ALLERGENS)).optional().describe("Extra allergens, besides the profile ones"),
});

// descriptions are deliberately left out of everything returned here
const publicDish = (d: typeof dishes.$inferSelect, etaMinutes: number) => ({
  dishId: d.id, name: d.name, price: d.price, vegType: d.vegType, spiceLevel: d.spiceLevel,
  allergens: d.allergens, rating: d.rating, etaMinutes,
});

export async function searchRestaurants(user: User, f: z.infer<typeof searchSchema>) {
  const rows = await db
    .select()
    .from(dishes)
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(eq(restaurants.city, user.city))
    .orderBy(asc(dishes.price));

  const eater = { diet: user.diet, allergens: [...user.allergens, ...(f.excludeAllergens ?? [])] };
  const q = f.query?.toLowerCase();
  const found = new Map<string, { restaurantId: string; name: string; cuisine: string; rating: number; dishes: ReturnType<typeof publicDish>[] }>();

  for (const { dishes: d, restaurants: r } of rows) {
    const eta = d.prepMinutes + travelMinutes(r, user);
    if (
      !isOpenNow(r) ||
      dishProblem(d, eater) ||
      (f.vegOnly && d.vegType !== "veg") ||
      (q && !d.name.toLowerCase().includes(q) && !r.name.toLowerCase().includes(q)) ||
      (f.cuisine && r.cuisine.toLowerCase() !== f.cuisine.toLowerCase()) ||
      (f.maxPrice !== undefined && d.price > f.maxPrice) ||
      (f.minRating !== undefined && r.rating < f.minRating) ||
      (f.maxEtaMinutes !== undefined && eta > f.maxEtaMinutes) ||
      (f.minSpice !== undefined && d.spiceLevel < f.minSpice) ||
      (f.maxSpice !== undefined && d.spiceLevel > f.maxSpice)
    ) continue;

    const entry = found.get(r.id) ?? { restaurantId: r.id, name: r.name, cuisine: r.cuisine, rating: r.rating, dishes: [] };
    if (entry.dishes.length < 3) entry.dishes.push(publicDish(d, eta));
    found.set(r.id, entry);
  }

  return { restaurants: [...found.values()].sort((a, b) => b.rating - a.rating).slice(0, 8) };
}

export async function getMenu(user: User, restaurantId: string) {
  const [r] = await db.select().from(restaurants)
    .where(and(eq(restaurants.id, restaurantId), eq(restaurants.city, user.city)));
  if (!r) throw new OrderError("Restaurant not found in your city");

  const all = await db.select().from(dishes).where(eq(dishes.restaurantId, r.id)).orderBy(asc(dishes.id));
  const safe = all.filter((d) => !dishProblem(d, user));
  return {
    restaurantId: r.id, name: r.name, cuisine: r.cuisine, isOpen: isOpenNow(r),
    dishes: safe.map((d) => publicDish(d, d.prepMinutes + travelMinutes(r, user))),
    hiddenForYourProfile: all.length - safe.length,
  };
}
