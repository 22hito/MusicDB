CREATE TYPE "public"."announcement_status" AS ENUM('upcoming', 'released', 'cancelled');--> statement-breakpoint
CREATE TABLE "announcement_artists" (
	"announcement_id" text NOT NULL,
	"artist_id" text NOT NULL,
	"position" smallint DEFAULT 0 NOT NULL,
	CONSTRAINT "announcement_artists_announcement_id_artist_id_pk" PRIMARY KEY("announcement_id","artist_id")
);
--> statement-breakpoint
CREATE TABLE "announcement_reminders" (
	"user_id" text NOT NULL,
	"announcement_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "announcement_reminders_user_id_announcement_id_pk" PRIMARY KEY("user_id","announcement_id")
);
--> statement-breakpoint
CREATE TABLE "catalog_sync_runs" (
	"id" text PRIMARY KEY NOT NULL,
	"trigger" text NOT NULL,
	"status" text DEFAULT 'running' NOT NULL,
	"stats" jsonb,
	"items" jsonb,
	"error" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "release_announcements" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"type" "release_type" DEFAULT 'album' NOT NULL,
	"release_date" date NOT NULL,
	"date_precision" text DEFAULT 'day' NOT NULL,
	"cover_url" text,
	"artist_credit" text NOT NULL,
	"status" "announcement_status" DEFAULT 'upcoming' NOT NULL,
	"release_id" text,
	"source" text NOT NULL,
	"source_url" text,
	"external_ids" jsonb,
	"dedupe_key" text NOT NULL,
	"reminder_count" integer DEFAULT 0 NOT NULL,
	"announced_notified_at" timestamp with time zone,
	"released_notified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "artists" ADD COLUMN "releases_synced_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "announcement_artists" ADD CONSTRAINT "announcement_artists_announcement_id_release_announcements_id_fk" FOREIGN KEY ("announcement_id") REFERENCES "public"."release_announcements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcement_artists" ADD CONSTRAINT "announcement_artists_artist_id_artists_id_fk" FOREIGN KEY ("artist_id") REFERENCES "public"."artists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcement_reminders" ADD CONSTRAINT "announcement_reminders_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcement_reminders" ADD CONSTRAINT "announcement_reminders_announcement_id_release_announcements_id_fk" FOREIGN KEY ("announcement_id") REFERENCES "public"."release_announcements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "release_announcements" ADD CONSTRAINT "release_announcements_release_id_releases_id_fk" FOREIGN KEY ("release_id") REFERENCES "public"."releases"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "announcement_artists_artist_idx" ON "announcement_artists" USING btree ("artist_id");--> statement-breakpoint
CREATE INDEX "announcement_reminders_announcement_idx" ON "announcement_reminders" USING btree ("announcement_id");--> statement-breakpoint
CREATE INDEX "catalog_sync_runs_started_idx" ON "catalog_sync_runs" USING btree ("started_at" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "release_announcements_dedupe_key" ON "release_announcements" USING btree ("dedupe_key");--> statement-breakpoint
CREATE INDEX "release_announcements_date_idx" ON "release_announcements" USING btree ("status","release_date");