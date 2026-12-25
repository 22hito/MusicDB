-- Порядок важливий: усе йде однією транзакцією. Спершу довгі побудови (читати таблиці вони не заважають),
-- а видалення, що блокують таблицю пісень, — наприкінці, на мить.
CREATE INDEX "search_documents_words_idx" ON "search_documents" USING gin (to_tsvector('simple', "normalized"));--> statement-breakpoint
CREATE INDEX "search_documents_artist_trgm_idx" ON "search_documents" USING gin ("normalized" gin_trgm_ops) WHERE "search_documents"."entity_type" = 'artist';--> statement-breakpoint
CREATE INDEX "tracks_community_idx" ON "tracks" USING btree ("created_at" DESC NULLS LAST) WHERE "tracks"."source" = 'community';--> statement-breakpoint
CREATE UNIQUE INDEX "artists_legacy_id_part" ON "artists" USING btree ("legacy_id") WHERE "artists"."legacy_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "releases_legacy_id_part" ON "releases" USING btree ("legacy_id") WHERE "releases"."legacy_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "tracks_legacy_id_part" ON "tracks" USING btree ("legacy_id") WHERE "tracks"."legacy_id" is not null;--> statement-breakpoint
CREATE INDEX "tracks_uploader_part" ON "tracks" USING btree ("uploader_id") WHERE "tracks"."uploader_id" is not null;--> statement-breakpoint
CREATE INDEX "tracks_play_count_part" ON "tracks" USING btree ("play_count" DESC NULLS LAST) WHERE "tracks"."play_count" > 0;--> statement-breakpoint
DROP INDEX "tracks_created_idx";--> statement-breakpoint
DROP INDEX "artists_legacy_id_key";--> statement-breakpoint
DROP INDEX "releases_legacy_id_key";--> statement-breakpoint
DROP INDEX "tracks_legacy_id_key";--> statement-breakpoint
DROP INDEX "tracks_uploader_idx";--> statement-breakpoint
DROP INDEX "tracks_play_count_idx";--> statement-breakpoint
ALTER INDEX "artists_legacy_id_part" RENAME TO "artists_legacy_id_key";--> statement-breakpoint
ALTER INDEX "releases_legacy_id_part" RENAME TO "releases_legacy_id_key";--> statement-breakpoint
ALTER INDEX "tracks_legacy_id_part" RENAME TO "tracks_legacy_id_key";--> statement-breakpoint
ALTER INDEX "tracks_uploader_part" RENAME TO "tracks_uploader_idx";--> statement-breakpoint
ALTER INDEX "tracks_play_count_part" RENAME TO "tracks_play_count_idx";--> statement-breakpoint
ALTER TABLE "search_documents" ALTER COLUMN "title" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "search_documents" ALTER COLUMN "document" DROP NOT NULL;--> statement-breakpoint
-- Опис плейлиста тепер шукається в тому самому тексті, що й назва.
UPDATE "search_documents" d SET "normalized" = lower(immutable_unaccent(p.title || ' ' || left(p.description, 200))) FROM "playlists" p WHERE d.entity_type = 'playlist' AND d.entity_id = p.id AND p.description <> '';
