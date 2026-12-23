import { readFileSync } from "node:fs";

process.loadEnvFile(".env.local");

type Restaurant = {
  id: string; name: string; city: string; cuisine: string; description: string;
  lat: number; lng: number; rating: number; open_hours: string;
  is_open: boolean; price_band: number;
};

type Dish = {
  id: string; restaurant_id: string; name: string; veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean; spice_level: number; allergens: string[];
  price: number; prep_minutes: number; rating: number;
};

const load = <T>(file: string): T[] => JSON.parse(readFileSync(`data/${file}`, "utf8"));

async function main() {
  // imported here so that DATABASE_URL is loaded first
  const { db, client } = await import("../db");
  const { restaurants, dishes } = await import("../db/schema");

  const r = load<Restaurant>("restaurants.json").map(
    ({ open_hours, is_open, price_band, ...rest }) => ({
      ...rest, openHours: open_hours, isOpen: is_open, priceBand: price_band,
    }),
  );
  const d = load<Dish>("dishes.json").map(
    ({ restaurant_id, veg_type, jain_friendly, spice_level, prep_minutes, ...rest }) => ({
      ...rest, restaurantId: restaurant_id, vegType: veg_type, jainFriendly: jain_friendly,
      spiceLevel: spice_level, prepMinutes: prep_minutes,
    }),
  );

  // restaurants first, because every dish points to one
  await db.insert(restaurants).values(r).onConflictDoNothing();
  for (let i = 0; i < d.length; i += 500) {
    await db.insert(dishes).values(d.slice(i, i + 500)).onConflictDoNothing();
  }

  console.log(`Seeded ${r.length} restaurants and ${d.length} dishes`);
  await client.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
