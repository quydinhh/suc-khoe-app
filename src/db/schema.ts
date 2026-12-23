import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  integer,
  pgTable,
  smallint,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import type { CoachDayMode, Session } from "@/lib/plan/sessions";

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

/**
 * Attempt counters for throttling sign-in and setup. Kept in the database
 * because the app runs on serverless instances that share no memory.
 */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
});

/**
 * Values the app makes for itself, so a deploy needs no hand-made secrets:
 * the session signing key and the deadline for first-run setup.
 */
export const appState = pgTable("app_state", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type DailyCheckin = typeof dailyCheckins.$inferSelect;
export type NewDailyCheckin = typeof dailyCheckins.$inferInsert;

/**
 * How a new week starts out. Singleton, like the credentials row. Weekdays are
 * 0 for Monday through 6 for Sunday, matching `weekdayIndex`.
 */
export const planSettings = pgTable(
  "plan_settings",
  {
    id: integer("id").primaryKey().default(1),
    defaultFootballDays: smallint("default_football_days").array().notNull().default(sql`'{1,3}'::smallint[]`),
    defaultCoachDays: smallint("default_coach_days").array().notNull().default(sql`'{}'::smallint[]`),
    coachDayMode: text("coach_day_mode").$type<CoachDayMode>().notNull().default("normal"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("plan_settings_single_row", sql`${t.id} = 1`),
    check("plan_settings_coach_day_mode", sql`${t.coachDayMode} in ('normal', 'light', 'none')`),
  ],
);

/**
 * One row per calendar day of a planned week: what the owner told the app
 * about the day (match, coaching, busy) and the session the planner put there.
 */
export const planDays = pgTable(
  "plan_days",
  {
    day: date("day", { mode: "string" }).primaryKey(),
    football: boolean("football").notNull().default(false),
    coach: boolean("coach").notNull().default(false),
    busy: boolean("busy").notNull().default(false),
    session: text("session").$type<Session>().notNull(),
    /** The owner picked this session by hand; the planner leaves it where it is. */
    manual: boolean("manual").notNull().default(false),
    done: boolean("done").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check(
      "plan_days_session",
      sql`${t.session} in ('strength_a', 'strength_b', 'football', 'match_sim', 'zone2', 'rest')`,
    ),
  ],
);

export type PlanSettings = typeof planSettings.$inferSelect;
export type PlanDay = typeof planDays.$inferSelect;
