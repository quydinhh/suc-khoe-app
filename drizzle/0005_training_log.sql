CREATE TABLE "activities" (
	"day" date NOT NULL,
	"session" text NOT NULL,
	"start_time" time(0),
	"duration_minutes" smallint,
	"distance_km" numeric(5, 2),
	"calories" smallint,
	"active_calories" smallint,
	"avg_hr" smallint,
	"max_hr" smallint,
	"aerobic_effect" numeric(2, 1),
	"anaerobic_effect" numeric(2, 1),
	"recovery_hours" smallint,
	"zone1_minutes" smallint,
	"zone2_minutes" smallint,
	"zone3_minutes" smallint,
	"zone4_minutes" smallint,
	"zone5_minutes" smallint,
	"hr_end" smallint,
	"hr_after" smallint,
	"top_speed" numeric(3, 1),
	"effort" smallint,
	"source" text DEFAULT 'manual' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "activities_day_session_pk" PRIMARY KEY("day","session"),
	CONSTRAINT "activities_session" CHECK ("activities"."session" in ('football', 'match_sim', 'zone2')),
	CONSTRAINT "activities_effort" CHECK ("activities"."effort" between 1 and 10)
);
--> statement-breakpoint
CREATE TABLE "exercise_logs" (
	"day" date NOT NULL,
	"exercise" text NOT NULL,
	"session" text NOT NULL,
	"sets" jsonb NOT NULL,
	"rir" smallint,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exercise_logs_day_exercise_pk" PRIMARY KEY("day","exercise"),
	CONSTRAINT "exercise_logs_rir" CHECK ("exercise_logs"."rir" between 0 and 4)
);
--> statement-breakpoint
CREATE TABLE "push_subscriptions" (
	"endpoint" text PRIMARY KEY NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reminder_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"morning_hour" smallint,
	"training_hour" smallint,
	"evening_hour" smallint,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reminder_settings_single_row" CHECK ("reminder_settings"."id" = 1),
	CONSTRAINT "reminder_settings_morning_hour" CHECK ("reminder_settings"."morning_hour" between 0 and 23),
	CONSTRAINT "reminder_settings_training_hour" CHECK ("reminder_settings"."training_hour" between 0 and 23),
	CONSTRAINT "reminder_settings_evening_hour" CHECK ("reminder_settings"."evening_hour" between 0 and 23)
);
--> statement-breakpoint
CREATE TABLE "sent_reminders" (
	"day" date NOT NULL,
	"kind" text NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sent_reminders_day_kind_pk" PRIMARY KEY("day","kind")
);
