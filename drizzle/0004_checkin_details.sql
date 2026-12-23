ALTER TABLE "daily_checkins" ADD COLUMN "readiness" smallint;--> statement-breakpoint
ALTER TABLE "daily_checkins" ADD COLUMN "deep_minutes" integer;--> statement-breakpoint
ALTER TABLE "daily_checkins" ADD COLUMN "light_minutes" integer;--> statement-breakpoint
ALTER TABLE "daily_checkins" ADD COLUMN "rem_minutes" integer;--> statement-breakpoint
ALTER TABLE "daily_checkins" ADD COLUMN "nap_minutes" integer;--> statement-breakpoint
ALTER TABLE "daily_checkins" ADD COLUMN "bed_time" time(0);--> statement-breakpoint
ALTER TABLE "daily_checkins" ADD COLUMN "wake_time" time(0);--> statement-breakpoint
ALTER TABLE "daily_checkins" ADD COLUMN "awakenings" smallint;--> statement-breakpoint
ALTER TABLE "daily_checkins" ADD COLUMN "sleep_hr" smallint;--> statement-breakpoint
ALTER TABLE "daily_checkins" ADD COLUMN "spo2" smallint;--> statement-breakpoint
ALTER TABLE "daily_checkins" ADD COLUMN "resp_rate" smallint;--> statement-breakpoint
ALTER TABLE "daily_checkins" ADD CONSTRAINT "daily_checkins_readiness" CHECK ("daily_checkins"."readiness" between 0 and 100);--> statement-breakpoint
ALTER TABLE "daily_checkins" ADD CONSTRAINT "daily_checkins_deep_minutes" CHECK ("daily_checkins"."deep_minutes" between 0 and 1440);--> statement-breakpoint
ALTER TABLE "daily_checkins" ADD CONSTRAINT "daily_checkins_light_minutes" CHECK ("daily_checkins"."light_minutes" between 0 and 1440);--> statement-breakpoint
ALTER TABLE "daily_checkins" ADD CONSTRAINT "daily_checkins_rem_minutes" CHECK ("daily_checkins"."rem_minutes" between 0 and 1440);--> statement-breakpoint
ALTER TABLE "daily_checkins" ADD CONSTRAINT "daily_checkins_nap_minutes" CHECK ("daily_checkins"."nap_minutes" between 0 and 1440);--> statement-breakpoint
ALTER TABLE "daily_checkins" ADD CONSTRAINT "daily_checkins_awakenings" CHECK ("daily_checkins"."awakenings" between 0 and 99);--> statement-breakpoint
ALTER TABLE "daily_checkins" ADD CONSTRAINT "daily_checkins_sleep_hr" CHECK ("daily_checkins"."sleep_hr" between 25 and 150);--> statement-breakpoint
ALTER TABLE "daily_checkins" ADD CONSTRAINT "daily_checkins_spo2" CHECK ("daily_checkins"."spo2" between 50 and 100);--> statement-breakpoint
ALTER TABLE "daily_checkins" ADD CONSTRAINT "daily_checkins_resp_rate" CHECK ("daily_checkins"."resp_rate" between 4 and 60);