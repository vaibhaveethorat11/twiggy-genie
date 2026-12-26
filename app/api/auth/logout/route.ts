export async function POST() {
  return Response.json({ ok: true }, { headers: { "Set-Cookie": "session=; HttpOnly; Path=/; Max-Age=0" } });
}
