import { withUser } from "@/lib/http";
import { previewOrder } from "@/lib/orders";

export const POST = (req: Request) => withUser(req, previewOrder);
