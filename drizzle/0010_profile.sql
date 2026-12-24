CREATE TABLE "profile" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"name" text,
	"birth_year" smallint,
	"sex" text,
	"height_cm" smallint,
	"max_hr" smallint,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profile_single_row" CHECK ("profile"."id" = 1),
	CONSTRAINT "profile_birth_year" CHECK ("profile"."birth_year" between 1900 and 2100),
	CONSTRAINT "profile_sex" CHECK ("profile"."sex" in ('male', 'female')),
	CONSTRAINT "profile_height_cm" CHECK ("profile"."height_cm" between 120 and 220),
	CONSTRAINT "profile_max_hr" CHECK ("profile"."max_hr" between 120 and 230)
);
--> statement-breakpoint
CREATE TABLE "weigh_ins" (
	"day" date PRIMARY KEY NOT NULL,
	"kg" numeric(4, 1) NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "weigh_ins_day" CHECK ("weigh_ins"."day" >= '2020-01-01'),
	CONSTRAINT "weigh_ins_kg" CHECK ("weigh_ins"."kg" between 30 and 250)
);
