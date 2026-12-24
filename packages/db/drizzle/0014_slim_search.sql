-- Нова таблиця замість ALTER: Postgres звільняє місце прибраних стовпців, лише коли переписує рядки.
-- Читати пошук під час копіювання можна, писати — зачекає.
LOCK TABLE "search_documents" IN SHARE MODE;--> statement-breakpoint
CREATE TABLE "search_documents_slim" (
	"popularity" real DEFAULT 0 NOT NULL,
	"entity_id" text NOT NULL,
	"entity_type" text NOT NULL,
	"normalized" text NOT NULL
);
--> statement-breakpoint
INSERT INTO "search_documents_slim" SELECT "popularity", "entity_id", "entity_type", "normalized" FROM "search_documents" ORDER BY "entity_type";--> statement-breakpoint
ALTER TABLE "search_documents_slim" ADD CONSTRAINT "search_documents_slim_pkey" PRIMARY KEY ("entity_id");--> statement-breakpoint
CREATE INDEX "search_slim_words_idx" ON "search_documents_slim" USING gin (to_tsvector('simple', "normalized"));--> statement-breakpoint
CREATE INDEX "search_slim_trgm_idx" ON "search_documents_slim" USING gin ("normalized" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "search_slim_artist_trgm_idx" ON "search_documents_slim" USING gin ("normalized" gin_trgm_ops) WHERE "entity_type" = 'artist';--> statement-breakpoint
ANALYZE "search_documents_slim";--> statement-breakpoint
DROP TABLE "search_documents";--> statement-breakpoint
ALTER TABLE "search_documents_slim" RENAME TO "search_documents";--> statement-breakpoint
ALTER INDEX "search_documents_slim_pkey" RENAME TO "search_documents_pkey";--> statement-breakpoint
ALTER INDEX "search_slim_words_idx" RENAME TO "search_documents_words_idx";--> statement-breakpoint
ALTER INDEX "search_slim_trgm_idx" RENAME TO "search_documents_trgm_idx";--> statement-breakpoint
ALTER INDEX "search_slim_artist_trgm_idx" RENAME TO "search_documents_artist_trgm_idx";
