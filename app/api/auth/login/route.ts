import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createToken, sessionCookie, verifyPassword } from "@/lib/auth";

const loginSchema = z.object({
  email: z.string().trim().toLowerCase(),
  password: z.string().max(100),
});

export async function POST(req: Request) {
  const body = loginSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Bad request" }, { status: 400 });

  const [user] = await db.select().from(users).where(eq(users.email, body.data.email));
  if (!user?.passwordHash || !verifyPassword(body.data.password, user.passwordHash)) {
    return Response.json({ error: "Wrong email or password" }, { status: 401 });
  }

  const cookie = sessionCookie(await createToken(user.id));
  return Response.json({ ok: true }, { headers: { "Set-Cookie": cookie } });
}
