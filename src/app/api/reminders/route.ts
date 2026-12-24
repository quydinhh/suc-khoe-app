import { connection } from "next/server";
import { env } from "@/lib/env";
import { runReminders } from "@/lib/push/store";

/**
 * Called every hour by the schedule in vercel.json. It takes no input, tells
 * the caller nothing and sends each due reminder once a day, so a call by
 * anyone else changes nothing. CRON_SECRET, when set, closes it off as well.
 */
export async function GET(request: Request) {
  await connection();
  const secret = env().CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response(null, { status: 401 });
  }
  await runReminders();
  return new Response(null, { status: 204 });
}
