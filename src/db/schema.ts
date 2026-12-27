import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  smallint,
  text,
  time,
  timestamp,
} from "drizzle-orm/pg-core";
import type { CardioSession } from "@/lib/activity-form";
import type { AnalysisPoint } from "@/lib/analysis/form";
import type { CoachDayMode, Session } from "@/lib/plan/sessions";
import type { Sex } from "@/lib/profile-form";
import type { ReminderKind } from "@/lib/push/reminders";
import type { ExerciseId } from "@/lib/training/exercises";
import type { LoggedSet } from "@/lib/training/progression";
import type { Feeling } from "@/lib/training/readiness";

export type CheckinSource = "manual" | "screenshot";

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
 * in the morning, plus how the owner feels when that is worse than the numbers
 * suggest. Every metric is optional so a partial entry is still worth saving.
 */
export const dailyCheckins = pgTable(
  "daily_checkins",
  {
    day: date("day", { mode: "string" }).primaryKey(),
    sleepMinutes: integer("sleep_minutes"),
    sleepScore: smallint("sleep_score"),
    restingHr: smallint("resting_hr"),
    hrvMs: smallint("hrv_ms"),
    /** Ratings from 1 to 5. No longer asked for; `feeling` took their place. */
    energy: smallint("energy"),
    soreness: smallint("soreness"),
    feeling: text("feeling").$type<Feeling>(),
    note: text("note"),
    /** Huawei Health's physical readiness score. */
    readiness: smallint("readiness"),
    deepMinutes: integer("deep_minutes"),
    lightMinutes: integer("light_minutes"),
    remMinutes: integer("rem_minutes"),
    napMinutes: integer("nap_minutes"),
    bedTime: time("bed_time", { precision: 0 }),
    wakeTime: time("wake_time", { precision: 0 }),
    awakenings: smallint("awakenings"),
    /** Average heart rate while asleep, not the resting heart rate. */
    sleepHr: smallint("sleep_hr"),
    spo2: smallint("spo2"),
    respRate: smallint("resp_rate"),
    /** Whether the numbers were typed in or read off Huawei Health screenshots first. */
    source: text("source").$type<CheckinSource>().notNull().default("manual"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("daily_checkins_day", sql`${t.day} >= '2020-01-01'`),
    check("daily_checkins_source", sql`${t.source} in ('manual', 'screenshot')`),
    check("daily_checkins_sleep_minutes", sql`${t.sleepMinutes} between 0 and 1440`),
    check("daily_checkins_sleep_score", sql`${t.sleepScore} between 0 and 100`),
    check("daily_checkins_resting_hr", sql`${t.restingHr} between 25 and 150`),
    check("daily_checkins_hrv_ms", sql`${t.hrvMs} between 1 and 300`),
    check("daily_checkins_energy", sql`${t.energy} between 1 and 5`),
    check("daily_checkins_soreness", sql`${t.soreness} between 1 and 5`),
    check("daily_checkins_feeling", sql`${t.feeling} in ('tired', 'pain', 'sick', 'well')`),
    check("daily_checkins_readiness", sql`${t.readiness} between 0 and 100`),
    check("daily_checkins_deep_minutes", sql`${t.deepMinutes} between 0 and 1440`),
    check("daily_checkins_light_minutes", sql`${t.lightMinutes} between 0 and 1440`),
    check("daily_checkins_rem_minutes", sql`${t.remMinutes} between 0 and 1440`),
    check("daily_checkins_nap_minutes", sql`${t.napMinutes} between 0 and 1440`),
    check("daily_checkins_awakenings", sql`${t.awakenings} between 0 and 99`),
    check("daily_checkins_sleep_hr", sql`${t.sleepHr} between 25 and 150`),
    check("daily_checkins_spo2", sql`${t.spo2} between 50 and 100`),
    check("daily_checkins_resp_rate", sql`${t.respRate} between 4 and 60`),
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

/**
 * The finished sets of one exercise on one day, saved set by set during the
 * session. Sets are always read and written together, hence one JSON column.
 */
export const exerciseLogs = pgTable(
  "exercise_logs",
  {
    day: date("day", { mode: "string" }).notNull(),
    exercise: text("exercise").$type<ExerciseId>().notNull(),
    session: text("session").$type<Session>().notNull(),
    sets: jsonb("sets").$type<LoggedSet[]>().notNull(),
    /** Reps left in reserve after the last set, 4 meaning four or more. */
    rir: smallint("rir"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.day, t.exercise] }),
    check("exercise_logs_day", sql`${t.day} >= '2020-01-01'`),
    check("exercise_logs_session", sql`${t.session} in ('strength_a', 'strength_b')`),
    // A day without sets has no row. `case`, because jsonb_array_length fails on anything but an array.
    check("exercise_logs_sets", sql`case when jsonb_typeof(${t.sets}) = 'array' then jsonb_array_length(${t.sets}) > 0 else false end`),
    check("exercise_logs_rir", sql`${t.rir} between 0 and 4`),
  ],
);

/** What the watch recorded of a match or a run: one row per kind of session and day. */
export const activities = pgTable(
  "activities",
  {
    day: date("day", { mode: "string" }).notNull(),
    session: text("session").$type<CardioSession>().notNull(),
    startTime: time("start_time", { precision: 0 }),
    durationMinutes: smallint("duration_minutes"),
    distanceKm: numeric("distance_km", { precision: 5, scale: 2, mode: "number" }),
    calories: smallint("calories"),
    activeCalories: smallint("active_calories"),
    avgHr: smallint("avg_hr"),
    maxHr: smallint("max_hr"),
    /** Huawei's aerobic and anaerobic training stress, 0 to 5. */
    aerobicEffect: numeric("aerobic_effect", { precision: 2, scale: 1, mode: "number" }),
    anaerobicEffect: numeric("anaerobic_effect", { precision: 2, scale: 1, mode: "number" }),
    recoveryHours: smallint("recovery_hours"),
    /** Minutes per heart rate zone, from easy aerobic (1) to hard anaerobic (5). */
    zone1Minutes: smallint("zone1_minutes"),
    zone2Minutes: smallint("zone2_minutes"),
    zone3Minutes: smallint("zone3_minutes"),
    zone4Minutes: smallint("zone4_minutes"),
    zone5Minutes: smallint("zone5_minutes"),
    /** Heart rate when stopping and two minutes later. */
    hrEnd: smallint("hr_end"),
    hrAfter: smallint("hr_after"),
    /** Kilometers per hour. */
    topSpeed: numeric("top_speed", { precision: 3, scale: 1, mode: "number" }),
    effort: smallint("effort"),
    source: text("source").$type<CheckinSource>().notNull().default("manual"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.day, t.session] }),
    check("activities_day", sql`${t.day} >= '2020-01-01'`),
    check("activities_source", sql`${t.source} in ('manual', 'screenshot')`),
    check("activities_session", sql`${t.session} in ('football', 'match_sim', 'zone2')`),
    check("activities_effort", sql`${t.effort} between 1 and 10`),
    // The same limits as ACTIVITY_FIELDS; schema.test.ts compares them.
    check("activities_duration_minutes", sql`${t.durationMinutes} between 1 and 600`),
    check("activities_distance_km", sql`${t.distanceKm} between 0 and 99`),
    check("activities_calories", sql`${t.calories} between 0 and 5000`),
    check("activities_active_calories", sql`${t.activeCalories} between 0 and 5000`),
    check("activities_avg_hr", sql`${t.avgHr} between 40 and 230`),
    check("activities_max_hr", sql`${t.maxHr} between 40 and 230`),
    check("activities_aerobic_effect", sql`${t.aerobicEffect} between 0 and 5`),
    check("activities_anaerobic_effect", sql`${t.anaerobicEffect} between 0 and 5`),
    check("activities_recovery_hours", sql`${t.recoveryHours} between 0 and 200`),
    check("activities_zone1_minutes", sql`${t.zone1Minutes} between 0 and 600`),
    check("activities_zone2_minutes", sql`${t.zone2Minutes} between 0 and 600`),
    check("activities_zone3_minutes", sql`${t.zone3Minutes} between 0 and 600`),
    check("activities_zone4_minutes", sql`${t.zone4Minutes} between 0 and 600`),
    check("activities_zone5_minutes", sql`${t.zone5Minutes} between 0 and 600`),
    check("activities_hr_end", sql`${t.hrEnd} between 40 and 230`),
    check("activities_hr_after", sql`${t.hrAfter} between 40 and 230`),
    check("activities_top_speed", sql`${t.topSpeed} between 1 and 45`),
  ],
);

/** What the owner told the app about themselves. Singleton; everything is optional. */
export const profile = pgTable(
  "profile",
  {
    id: integer("id").primaryKey().default(1),
    name: text("name"),
    birthYear: smallint("birth_year"),
    sex: text("sex").$type<Sex>(),
    heightCm: smallint("height_cm"),
    /** The highest heart rate the watch is set to, copied from Huawei Health. */
    maxHr: smallint("max_hr"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("profile_single_row", sql`${t.id} = 1`),
    check("profile_birth_year", sql`${t.birthYear} between 1900 and 2100`),
    check("profile_sex", sql`${t.sex} in ('male', 'female')`),
    // The same limits as PROFILE_NUMBERS and WEIGHT; schema.test.ts compares them.
    check("profile_height_cm", sql`${t.heightCm} between 120 and 220`),
    check("profile_max_hr", sql`${t.maxHr} between 120 and 230`),
  ],
);

/** Body weight, at most one per day. */
export const weighIns = pgTable(
  "weigh_ins",
  {
    day: date("day", { mode: "string" }).primaryKey(),
    kg: numeric("kg", { precision: 4, scale: 1, mode: "number" }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("weigh_ins_day", sql`${t.day} >= '2020-01-01'`), check("weigh_ins_kg", sql`${t.kg} between 30 and 250`)],
);

/** Hours of the day to remind at, in the app's time zone. Null turns a reminder off. */
export const reminderSettings = pgTable(
  "reminder_settings",
  {
    id: integer("id").primaryKey().default(1),
    morningHour: smallint("morning_hour"),
    trainingHour: smallint("training_hour"),
    eveningHour: smallint("evening_hour"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("reminder_settings_single_row", sql`${t.id} = 1`),
    check("reminder_settings_morning_hour", sql`${t.morningHour} between 0 and 23`),
    check("reminder_settings_training_hour", sql`${t.trainingHour} between 0 and 23`),
    check("reminder_settings_evening_hour", sql`${t.eveningHour} between 0 and 23`),
  ],
);

/** Devices that agreed to notifications. */
export const pushSubscriptions = pgTable("push_subscriptions", {
  endpoint: text("endpoint").primaryKey(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Reminders already sent, so a repeated run of the schedule stays silent. */
export const sentReminders = pgTable(
  "sent_reminders",
  {
    day: date("day", { mode: "string" }).notNull(),
    kind: text("kind").$type<ReminderKind>().notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.day, t.kind] })],
);

/** What Claude made of the numbers, at most one per day. Written through /api/coach. */
export const analyses = pgTable("analyses", {
  day: date("day", { mode: "string" }).primaryKey(),
  /** What the day held when this was written. Once that changes, the analysis no longer applies. */
  session: text("session").$type<Session>(),
  headline: text("headline").notNull(),
  points: jsonb("points").$type<AnalysisPoint[]>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Analysis = typeof analyses.$inferSelect;
export type Profile = typeof profile.$inferSelect;
export type WeighIn = typeof weighIns.$inferSelect;
export type ExerciseLog = typeof exerciseLogs.$inferSelect;
export type Activity = typeof activities.$inferSelect;
