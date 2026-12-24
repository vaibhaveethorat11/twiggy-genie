// Pure safety and business rules: no database, so they are easy to test.

export const HIGH_VALUE = 2000;

type Diet = "veg" | "jain" | "eggetarian" | "nonveg";
type DishInfo = { name: string; vegType: "veg" | "egg" | "nonveg"; jainFriendly: boolean; allergens: string[] };
export type Eater = { diet: Diet; allergens: string[] };

/** Returns why this user must not get this dish, or null if it is safe. */
export function dishProblem(dish: DishInfo, user: Eater): string | null {
  const found = dish.allergens.filter((a) => user.allergens.includes(a));
  if (found.length) return `${dish.name} contains ${found.join(", ")}`;
  if (user.diet === "jain" && !(dish.jainFriendly && dish.vegType === "veg")) return `${dish.name} is not Jain`;
  if (user.diet === "veg" && dish.vegType !== "veg") return `${dish.name} is not vegetarian`;
  if (user.diet === "eggetarian" && dish.vegType === "nonveg") return `${dish.name} is non-veg`;
  return null;
}

/** hours looks like "10:00-23:00" or "18:00-02:00" (past midnight). Times are IST. */
export function withinHours(hours: string, now = new Date()) {
  const time = now.toLocaleTimeString("en-GB", {
    timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit",
  });
  const [open, close] = hours.split("-");
  return open < close ? time >= open && time < close : time >= open || time < close;
}

export function isOpenNow(r: { isOpen: boolean; openHours: string }, now = new Date()) {
  if (!r.isOpen) return false;
  return process.env.ENFORCE_HOURS === "false" || withinHours(r.openHours, now);
}

type Point = { lat: number; lng: number };

/** Straight-line (haversine) distance at an assumed 25 km/h. */
export function travelMinutes(a: Point, b: Point) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  const km = 2 * 6371 * Math.asin(Math.sqrt(h));
  return Math.ceil((km / 25) * 60);
}

export const STATUSES = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const;

/** The simulator: status is worked out from elapsed time, so no background job is needed. */
export function orderStatus(o: { placedAt: Date; cancelledAt: Date | null }, stepSeconds: number, now = new Date()) {
  if (o.cancelledAt) return "CANCELLED" as const;
  const step = Math.floor((now.getTime() - o.placedAt.getTime()) / (stepSeconds * 1000));
  return STATUSES[Math.min(Math.max(step, 0), STATUSES.length - 1)];
}
