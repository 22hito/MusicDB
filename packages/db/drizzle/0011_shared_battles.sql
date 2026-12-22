CREATE TABLE "battle_runs" (
	"id" text PRIMARY KEY NOT NULL,
	"battle_id" text NOT NULL,
	"user_id" text,
	"run_key" text NOT NULL,
	"champion_id" text,
	"size" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "battle_tracks" (
	"battle_id" text NOT NULL,
	"track_id" text NOT NULL,
	"position" integer NOT NULL,
	"titles" integer DEFAULT 0 NOT NULL,
	"won" integer DEFAULT 0 NOT NULL,
	"played" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "battle_tracks_battle_id_track_id_pk" PRIMARY KEY("battle_id","track_id")
);
--> statement-breakpoint
CREATE TABLE "battles" (
	"id" text PRIMARY KEY NOT NULL,
	"author_id" text NOT NULL,
	"title" text NOT NULL,
	"play_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "battle_runs" ADD CONSTRAINT "battle_runs_battle_id_battles_id_fk" FOREIGN KEY ("battle_id") REFERENCES "public"."battles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "battle_runs" ADD CONSTRAINT "battle_runs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "battle_runs" ADD CONSTRAINT "battle_runs_champion_id_tracks_id_fk" FOREIGN KEY ("champion_id") REFERENCES "public"."tracks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "battle_tracks" ADD CONSTRAINT "battle_tracks_battle_id_battles_id_fk" FOREIGN KEY ("battle_id") REFERENCES "public"."battles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "battle_tracks" ADD CONSTRAINT "battle_tracks_track_id_tracks_id_fk" FOREIGN KEY ("track_id") REFERENCES "public"."tracks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "battles" ADD CONSTRAINT "battles_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "battle_runs_key" ON "battle_runs" USING btree ("battle_id","run_key");--> statement-breakpoint
CREATE INDEX "battle_runs_user_idx" ON "battle_runs" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "battle_tracks_track_idx" ON "battle_tracks" USING btree ("track_id");--> statement-breakpoint
CREATE INDEX "battles_popular_idx" ON "battles" USING btree ("play_count" DESC NULLS LAST,"created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "battles_author_idx" ON "battles" USING btree ("author_id");