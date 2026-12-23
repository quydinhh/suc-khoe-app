import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, isValidSession } from "@/lib/session";

/**
 * The authorization check. Call it in every page, Server Action and Route
 * Handler that touches the owner's data: the proxy redirect is only a
 * convenience, this is the real gate. Memoized per request.
 */
export const requireOwner = cache(async (): Promise<void> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!(await isValidSession(token))) {
    redirect("/login");
  }
});
