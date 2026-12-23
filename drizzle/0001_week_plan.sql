CREATE TABLE "plan_days" (
	"day" date PRIMARY KEY NOT NULL,
	"football" boolean DEFAULT false NOT NULL,
	"coach" boolean DEFAULT false NOT NULL,
	"busy" boolean DEFAULT false NOT NULL,
	"session" text NOT NULL,
	"manual" boolean DEFAULT false NOT NULL,
	"done" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plan_days_session" CHECK ("plan_days"."session" in ('strength_a', 'strength_b', 'football', 'match_sim', 'zone2', 'rest'))
);
--> statement-breakpoint
CREATE TABLE "plan_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"default_football_days" smallint[] DEFAULT '{1,3}'::smallint[] NOT NULL,
	"default_coach_days" smallint[] DEFAULT '{}'::smallint[] NOT NULL,
	"coach_day_mode" text DEFAULT 'normal' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plan_settings_single_row" CHECK ("plan_settings"."id" = 1),
	CONSTRAINT "plan_settings_coach_day_mode" CHECK ("plan_settings"."coach_day_mode" in ('normal', 'light', 'none'))
);
