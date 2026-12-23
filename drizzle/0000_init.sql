CREATE TABLE "app_credentials" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"password_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "app_credentials_single_row" CHECK ("app_credentials"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE "daily_checkins" (
	"day" date PRIMARY KEY NOT NULL,
	"sleep_minutes" integer,
	"sleep_score" smallint,
	"resting_hr" smallint,
	"hrv_ms" smallint,
	"energy" smallint,
	"soreness" smallint,
	"note" text,
	"source" text DEFAULT 'manual' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "daily_checkins_sleep_minutes" CHECK ("daily_checkins"."sleep_minutes" between 0 and 1440),
	CONSTRAINT "daily_checkins_sleep_score" CHECK ("daily_checkins"."sleep_score" between 0 and 100),
	CONSTRAINT "daily_checkins_resting_hr" CHECK ("daily_checkins"."resting_hr" between 25 and 150),
	CONSTRAINT "daily_checkins_hrv_ms" CHECK ("daily_checkins"."hrv_ms" between 1 and 300),
	CONSTRAINT "daily_checkins_energy" CHECK ("daily_checkins"."energy" between 1 and 5),
	CONSTRAINT "daily_checkins_soreness" CHECK ("daily_checkins"."soreness" between 1 and 5)
);
