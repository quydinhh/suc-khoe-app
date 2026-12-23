// Liveness probe. Deliberately does not touch the database, so an uptime
// check never wakes Neon's suspended compute.
export function GET() {
  return Response.json({ ok: true });
}
