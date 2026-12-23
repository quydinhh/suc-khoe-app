// Liveness probe for Render. Deliberately does not touch the database, so the
// frequent health checks never wake Neon's suspended compute.
export function GET() {
  return Response.json({ ok: true });
}
