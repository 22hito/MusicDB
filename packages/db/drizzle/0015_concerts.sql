CREATE TABLE "concert_artists" (
	"concert_id" text NOT NULL,
	"artist_id" text NOT NULL,
	"position" smallint DEFAULT 0 NOT NULL,
	CONSTRAINT "concert_artists_concert_id_artist_id_pk" PRIMARY KEY("concert_id","artist_id")
);
--> statement-breakpoint
CREATE TABLE "concert_checks" (
	"key" text PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"checked_at" timestamp with time zone,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"quiet" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "concerts" (
	"id" text PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"source_key" text NOT NULL,
	"url" text NOT NULL,
	"tickets" boolean DEFAULT false NOT NULL,
	"title" text NOT NULL,
	"festival" boolean DEFAULT false NOT NULL,
	"day" date NOT NULL,
	"time" text,
	"city" text NOT NULL,
	"city_en" text NOT NULL,
	"country" char(2),
	"venue" text,
	"place_id" text,
	"price" integer,
	"currency" text,
	"dedupe_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "concert_artists" ADD CONSTRAINT "concert_artists_concert_id_concerts_id_fk" FOREIGN KEY ("concert_id") REFERENCES "public"."concerts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concert_artists" ADD CONSTRAINT "concert_artists_artist_id_artists_id_fk" FOREIGN KEY ("artist_id") REFERENCES "public"."artists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "concert_artists_artist_idx" ON "concert_artists" USING btree ("artist_id");--> statement-breakpoint
CREATE INDEX "concert_checks_next_idx" ON "concert_checks" USING btree ("source","checked_at");--> statement-breakpoint
CREATE UNIQUE INDEX "concerts_dedupe_key" ON "concerts" USING btree ("dedupe_key");--> statement-breakpoint
CREATE UNIQUE INDEX "concerts_source_key" ON "concerts" USING btree ("source","source_key");--> statement-breakpoint
CREATE INDEX "concerts_day_idx" ON "concerts" USING btree ("day");