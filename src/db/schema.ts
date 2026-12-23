import { sql } from "drizzle-orm";
import {
  check,
  date,
  integer,
  pgTable,
  smallint,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

/**
 * The app has exactly one user (the owner). This table holds that single
 * credential row; the check constraint keeps it a singleton.
 */
export const appCredentials = pgTable(
  "app_credentials",
  {
    id: integer("id").primaryKey().default(1),
    passwordHash: text("password_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("app_credentials_single_row", sql`${t.id} = 1`)],
);

/**
 * One row per calendar day (in APP_TIMEZONE): the numbers read off the watch
 * in the morning plus two subjective ratings. Every metric is optional so a
 * partial entry is still worth saving.
 */
export const dailyCheckins = pgTable(
  "daily_checkins",
  {
    day: date("day", { mode: "string" }).primaryKey(),
    sleepMinutes: integer("sleep_minutes"),
    sleepScore: smallint("sleep_score"),
    restingHr: smallint("resting_hr"),
    hrvMs: smallint("hrv_ms"),
    energy: smallint("energy"),
    soreness: smallint("soreness"),
    note: text("note"),
    /** Where the numbers came from: "manual" now, "screenshot" once AI import exists. */
    source: text("source").notNull().default("manual"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("daily_checkins_sleep_minutes", sql`${t.sleepMinutes} between 0 and 1440`),
    check("daily_checkins_sleep_score", sql`${t.sleepScore} between 0 and 100`),
    check("daily_checkins_resting_hr", sql`${t.restingHr} between 25 and 150`),
    check("daily_checkins_hrv_ms", sql`${t.hrvMs} between 1 and 300`),
    check("daily_checkins_energy", sql`${t.energy} between 1 and 5`),
    check("daily_checkins_soreness", sql`${t.soreness} between 1 and 5`),
  ],
);

export type DailyCheckin = typeof dailyCheckins.$inferSelect;
export type NewDailyCheckin = typeof dailyCheckins.$inferInsert;
