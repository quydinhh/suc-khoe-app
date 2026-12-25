import { signIn } from "@/lib/sign-in";

/** Signs in again without leaving the screen, so what is typed there stays. */
export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const password = typeof body === "object" && body !== null && "password" in body && typeof body.password === "string" ? body.password : "";
  const { error } = await signIn(password);
  return error ? Response.json({ error }, { status: 401 }) : new Response(null, { status: 204 });
}
