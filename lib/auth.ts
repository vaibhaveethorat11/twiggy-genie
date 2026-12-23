import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { tokens, users } from "@/db/schema";

const DAYS_30 = 30 * 24 * 60 * 60;

// passwords: slow hash (scrypt) with a random salt per user
export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}

export function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  return timingSafeEqual(scryptSync(password, salt, 64), Buffer.from(hash, "hex"));
}

// tokens are long and random, so a fast hash is enough
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export async function createToken(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + DAYS_30 * 1000);
  await db.insert(tokens).values({ tokenHash: sha256(token), userId, expiresAt });
  return token;
}

export function sessionCookie(token: string) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${DAYS_30}${secure}`;
}

// MCP clients send a Bearer header, the web app sends the cookie
export async function getUser(req: Request) {
  const token =
    req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1] ??
    req.headers.get("cookie")?.match(/(?:^|;\s*)session=([^;]+)/)?.[1];
  if (!token) return null;

  const [row] = await db
    .select({ user: users })
    .from(tokens)
    .innerJoin(users, eq(tokens.userId, users.id))
    .where(and(eq(tokens.tokenHash, sha256(token)), gt(tokens.expiresAt, new Date())));
  return row?.user ?? null;
}
