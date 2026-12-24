ALTER TABLE "activities" ADD CONSTRAINT "activities_day" CHECK ("activities"."day" >= '2020-01-01');--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_source" CHECK ("activities"."source" in ('manual', 'screenshot'));--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_duration_minutes" CHECK ("activities"."duration_minutes" between 1 and 600);--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_distance_km" CHECK ("activities"."distance_km" between 0 and 99);--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_calories" CHECK ("activities"."calories" between 0 and 5000);--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_active_calories" CHECK ("activities"."active_calories" between 0 and 5000);--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_avg_hr" CHECK ("activities"."avg_hr" between 40 and 230);--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_max_hr" CHECK ("activities"."max_hr" between 40 and 230);--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_aerobic_effect" CHECK ("activities"."aerobic_effect" between 0 and 5);--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_anaerobic_effect" CHECK ("activities"."anaerobic_effect" between 0 and 5);--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_recovery_hours" CHECK ("activities"."recovery_hours" between 0 and 200);--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_zone1_minutes" CHECK ("activities"."zone1_minutes" between 0 and 600);--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_zone2_minutes" CHECK ("activities"."zone2_minutes" between 0 and 600);--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_zone3_minutes" CHECK ("activities"."zone3_minutes" between 0 and 600);--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_zone4_minutes" CHECK ("activities"."zone4_minutes" between 0 and 600);--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_zone5_minutes" CHECK ("activities"."zone5_minutes" between 0 and 600);--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_hr_end" CHECK ("activities"."hr_end" between 40 and 230);--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_hr_after" CHECK ("activities"."hr_after" between 40 and 230);--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_top_speed" CHECK ("activities"."top_speed" between 1 and 45);--> statement-breakpoint
ALTER TABLE "daily_checkins" ADD CONSTRAINT "daily_checkins_day" CHECK ("daily_checkins"."day" >= '2020-01-01');--> statement-breakpoint
ALTER TABLE "daily_checkins" ADD CONSTRAINT "daily_checkins_source" CHECK ("daily_checkins"."source" in ('manual', 'screenshot'));--> statement-breakpoint
ALTER TABLE "exercise_logs" ADD CONSTRAINT "exercise_logs_day" CHECK ("exercise_logs"."day" >= '2020-01-01');--> statement-breakpoint
ALTER TABLE "exercise_logs" ADD CONSTRAINT "exercise_logs_session" CHECK ("exercise_logs"."session" in ('strength_a', 'strength_b'));--> statement-breakpoint
ALTER TABLE "exercise_logs" ADD CONSTRAINT "exercise_logs_sets" CHECK (case when jsonb_typeof("exercise_logs"."sets") = 'array' then jsonb_array_length("exercise_logs"."sets") > 0 else false end);