ALTER TABLE "analyses" ADD COLUMN "session" text;--> statement-breakpoint
ALTER TABLE "daily_checkins" ADD COLUMN "feeling" text;--> statement-breakpoint
ALTER TABLE "daily_checkins" ADD CONSTRAINT "daily_checkins_feeling" CHECK ("daily_checkins"."feeling" in ('tired', 'pain'));--> statement-breakpoint
-- A day off no longer keeps its match, so taking the day back leaves it open for the planner.
UPDATE "plan_days" SET "football" = false WHERE "busy" AND "football";
