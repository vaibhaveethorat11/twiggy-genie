import { withUser } from "@/lib/http";
import { placeOrder } from "@/lib/orders";

export const POST = (req: Request) =>
  withUser(req, async (user) => {
    const body = await req.json().catch(() => null);
    return placeOrder(user, String(body?.confirmationId ?? ""), body?.confirmHighValue === true);
  });
