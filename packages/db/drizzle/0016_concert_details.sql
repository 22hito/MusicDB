ALTER TABLE "concerts" ADD COLUMN "until" date;--> statement-breakpoint
ALTER TABLE "concerts" ADD COLUMN "doors" text;--> statement-breakpoint
ALTER TABLE "concerts" ADD COLUMN "address" text;--> statement-breakpoint
ALTER TABLE "concerts" ADD COLUMN "price_max" integer;--> statement-breakpoint
ALTER TABLE "concerts" ADD COLUMN "options" jsonb;--> statement-breakpoint
ALTER TABLE "concerts" ADD COLUMN "lineup" jsonb;--> statement-breakpoint
ALTER TABLE "concerts" ADD COLUMN "details_at" timestamp with time zone;