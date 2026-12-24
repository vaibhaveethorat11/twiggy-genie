import { withUser } from "@/lib/http";
import { trackOrder } from "@/lib/orders";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return withUser(req, (user) => trackOrder(user, id));
}
