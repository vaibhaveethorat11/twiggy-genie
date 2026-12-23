import { pgTable, text, integer, real, doublePrecision, boolean, index } from "drizzle-orm/pg-core";

export const restaurants = pgTable("restaurants", {
  id: text("id").primaryKey(), // "R001": keep dataset ids, the hidden tests use them
  name: text("name").notNull(),
  city: text("city").notNull(),
  cuisine: text("cuisine").notNull(),
  description: text("description").notNull(), // untrusted: never send this to the LLM
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  rating: real("rating").notNull(),
  openHours: text("open_hours").notNull(), // "10:00-23:00" or "18:00-02:00"
  isOpen: boolean("is_open").notNull(),
  priceBand: integer("price_band").notNull(),
});

export const dishes = pgTable(
  "dishes",
  {
    id: text("id").primaryKey(), // "D0001"
    restaurantId: text("restaurant_id").notNull().references(() => restaurants.id),
    name: text("name").notNull(),
    vegType: text("veg_type", { enum: ["veg", "egg", "nonveg"] }).notNull(),
    jainFriendly: boolean("jain_friendly").notNull(),
    spiceLevel: integer("spice_level").notNull(),
    allergens: text("allergens").array().notNull(),
    price: integer("price").notNull(), // whole rupees
    prepMinutes: integer("prep_minutes").notNull(),
    rating: real("rating").notNull(),
  },
  (t) => [index("dishes_restaurant_idx").on(t.restaurantId)],
);
