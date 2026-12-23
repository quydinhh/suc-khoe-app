CREATE TABLE "analyses" (
	"day" date PRIMARY KEY NOT NULL,
	"headline" text NOT NULL,
	"points" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
