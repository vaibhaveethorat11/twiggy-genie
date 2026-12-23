import { randomUUID } from "node:crypto";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createToken } from "@/lib/auth";
import { profileSchema, toUserFields } from "@/lib/profile";

// creates a fresh user for the automated tests
export async function POST(req: Request) {
  const body = profileSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: body.error.issues }, { status: 400 });

  const [user] = await db
    .insert(users)
    .values({ ...toUserFields(body.data), email: `eval-${randomUUID()}@test.local` })
    .returning({ id: users.id });

  return Response.json({ token: await createToken(user.id) });
}
