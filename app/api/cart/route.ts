import { z } from "zod";
import { OrderError } from "@/lib/errors";
import { withUser } from "@/lib/http";
import { changeCart, viewCart } from "@/lib/orders";

const schema = z.object({
  dishId: z.string(),
  quantity: z.number(),
  mode: z.enum(["add", "set"]).default("add"),
});

export const GET = (req: Request) => withUser(req, viewCart);

export const POST = (req: Request) =>
  withUser(req, async (user) => {
    const body = schema.safeParse(await req.json().catch(() => null));
    if (!body.success) throw new OrderError("Send dishId and quantity");
    return changeCart(user, body.data.dishId, body.data.quantity, body.data.mode);
  });
