import "server-only";
import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().startsWith("postgres"),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters"),
  SETUP_TOKEN: z.string().min(16).optional(),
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
      SESSION_SECRET: process.env.SESSION_SECRET,
      SETUP_TOKEN: process.env.SETUP_TOKEN || undefined,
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
