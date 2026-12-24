import { withUser } from "@/lib/http";
import { cancelOrder } from "@/lib/orders";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return withUser(req, (user) => cancelOrder(user, id));
}
