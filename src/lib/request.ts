import "server-only";
import { headers } from "next/headers";

/** Best-effort client address for rate limiting (the host's proxy sets x-forwarded-for). */
export async function clientAddress(): Promise<string> {
  const forwarded = (await headers()).get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || "unknown";
}
