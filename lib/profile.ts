import { z } from "zod";

// used as the delivery location when the user gives only a city
export const CITIES = {
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
  Mumbai: { lat: 19.076, lng: 72.8777 },
  Delhi: { lat: 28.6139, lng: 77.209 },
  Hyderabad: { lat: 17.385, lng: 78.4867 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
  Pune: { lat: 18.5204, lng: 73.8567 },
} as const;

export const ALLERGENS = ["dairy", "gluten", "soy", "peanut", "tree_nut", "egg", "shellfish"] as const;

export const profileSchema = z.object({
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]),
  // an unknown allergen is rejected, never silently ignored
  allergens: z.array(z.enum(ALLERGENS)),
  city: z.enum(["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"]),
  budget: z.number().int().positive().default(500),
  address: z.string().max(200).optional(),
});

export type Profile = z.infer<typeof profileSchema>;

export function toUserFields(p: Profile) {
  return { ...p, address: p.address ?? `${p.city} city centre`, ...CITIES[p.city] };
}
