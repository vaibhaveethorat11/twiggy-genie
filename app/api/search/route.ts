import { searchRestaurants, searchSchema } from "@/lib/catalogue";
import { OrderError } from "@/lib/errors";
import { withUser } from "@/lib/http";

// POST because the filters include lists and numbers
export async function POST(req: Request) {
  return withUser(req, async (user) => {
    const body = searchSchema.safeParse(await req.json().catch(() => null));
    if (!body.success) throw new OrderError("Invalid filters");
    return searchRestaurants(user, body.data);
  });
}
