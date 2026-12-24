import { getMenu } from "@/lib/catalogue";
import { withUser } from "@/lib/http";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return withUser(req, (user) => getMenu(user, id));
}
