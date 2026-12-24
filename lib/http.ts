import { getUser } from "@/lib/auth";
import type { User } from "@/lib/catalogue";
import { OrderError } from "@/lib/errors";

/** Shared by the API routes: check the login, run the action, turn refusals into 400. */
export async function withUser(req: Request, action: (user: User) => Promise<unknown>) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Not logged in" }, { status: 401 });
  try {
    return Response.json(await action(user));
  } catch (e) {
    if (e instanceof OrderError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
