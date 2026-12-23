import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getUser } from "@/lib/auth";
import { profileSchema, toUserFields } from "@/lib/profile";

export async function GET(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Not logged in" }, { status: 401 });

  const { passwordHash, ...safe } = user; // never send the hash back
  return Response.json(safe);
}

export async function PUT(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Not logged in" }, { status: 401 });

  const body = profileSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: body.error.issues }, { status: 400 });

  // the id comes from the token, so a user can only change their own profile
  await db.update(users).set(toUserFields(body.data)).where(eq(users.id, user.id));
  return Response.json({ ok: true });
}
