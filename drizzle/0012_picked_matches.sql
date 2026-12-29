ALTER TABLE "plan_settings" ALTER COLUMN "default_football_days" SET DEFAULT '{}'::smallint[];--> statement-breakpoint
ALTER TABLE "plan_settings" ALTER COLUMN "coach_day_mode" SET DEFAULT 'none';--> statement-breakpoint
-- Matches the app put on the usual days itself, from today on. One on any other day was picked by the owner and stays.
UPDATE "plan_days" SET "football" = false, "updated_at" = now()
WHERE "football" AND NOT "done" AND "day" >= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
  AND (extract(isodow FROM "day") - 1)::smallint = ANY (coalesce((SELECT "default_football_days" FROM "plan_settings"), '{1,3}'::smallint[]));--> statement-breakpoint
UPDATE "plan_settings" SET "default_football_days" = '{}', "coach_day_mode" = CASE "coach_day_mode" WHEN 'normal' THEN 'none' ELSE "coach_day_mode" END, "updated_at" = now();
