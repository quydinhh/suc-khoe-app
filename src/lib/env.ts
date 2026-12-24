import "server-only";
import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().startsWith("postgres"),
  // Both are optional overrides. Without them the app keeps its own signing key
  // in the database and opens /setup for a short time after each deploy.
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters").optional(),
  SETUP_TOKEN: z.string().min(16).optional(),
  // No rules on purpose: they would take the whole app down over a reminder setting.
  CRON_SECRET: z.string().optional(),
  APP_TIMEZONE: z.string().default("Asia/Ho_Chi_Minh"),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | undefined;

/**
 * Validated server environment. Parsed lazily so `next build` does not need
 * runtime secrets, and so a missing variable fails loudly on first use.
 */
export function env(): Env {
  if (!cached) {
    const parsed = envSchema.safeParse({
      DATABASE_URL: process.env.DATABASE_URL,
      SESSION_SECRET: process.env.SESSION_SECRET || undefined,
      SETUP_TOKEN: process.env.SETUP_TOKEN || undefined,
      CRON_SECRET: process.env.CRON_SECRET || undefined,
      APP_TIMEZONE: process.env.APP_TIMEZONE || undefined,
    });
    if (!parsed.success) {
      const fields = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
      throw new Error(`Invalid environment configuration: ${fields}`);
    }
    cached = parsed.data;
  }
  return cached;
}
