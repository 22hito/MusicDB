CREATE TABLE "catalog_growth" (
	"deezer_id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"fans" integer DEFAULT 0 NOT NULL,
	"depth" smallint DEFAULT 1 NOT NULL,
	"passes" smallint DEFAULT 0 NOT NULL,
	"done" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "catalog_growth_next_idx" ON "catalog_growth" USING btree ("done","passes","depth","fans" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "artists_deezer_idx" ON "artists" USING btree (("external_ids"->>'deezer'));--> statement-breakpoint
CREATE INDEX "releases_deezer_idx" ON "releases" USING btree (("external_ids"->>'deezer'));--> statement-breakpoint
CREATE INDEX "tracks_isrc_idx" ON "tracks" USING btree ("isrc");