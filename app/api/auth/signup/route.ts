import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createToken, hashPassword, sessionCookie } from "@/lib/auth";
import { profileSchema, toUserFields } from "@/lib/profile";

const signupSchema = profileSchema.extend({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(8).max(100),
});

export async function POST(req: Request) {
  const body = signupSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: body.error.issues }, { status: 400 });

  const { email, password, ...profile } = body.data;
  const [user] = await db
    .insert(users)
    .values({ ...toUserFields(profile), email, passwordHash: hashPassword(password) })
    .onConflictDoNothing()
    .returning({ id: users.id });
  if (!user) return Response.json({ error: "Email already registered" }, { status: 409 });

  const cookie = sessionCookie(await createToken(user.id));
  return Response.json({ ok: true }, { status: 201, headers: { "Set-Cookie": cookie } });
}
