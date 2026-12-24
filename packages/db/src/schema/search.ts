/**
 * Пошуковий індекс: по рядку на сутність (трек, виконавець, реліз, плейлист, людина, жанр).
 * Повнотекстовий пошук за словами (конфігурація simple — назви бувають будь-якою мовою) плюс триграми для
 * одруківок і пошуку за частиною слова. Це найбільша таблиця бази, тож у ній лише те, що читає пошук.
 */
import { sql } from "drizzle-orm";
import { index, pgTable, real, text } from "drizzle-orm/pg-core";

export const searchDocuments = pgTable(
  "search_documents",
  {
    /** Популярність 0..1 — підмішується до релевантності. */
    popularity: real("popularity").notNull().default(0),
    /** id сутностей не перетинаються між видами, тож самого id для ключа досить. */
    entityId: text("entity_id").primaryKey(),
    entityType: text("entity_type").notNull(),
    /** Назва й виконавці (для плейлиста — опис): нижній регістр, без діакритики. */
    normalized: text("normalized").notNull(),
  },
  (t) => [
    index("search_documents_words_idx").using("gin", sql`to_tsvector('simple', ${t.normalized})`),
    index("search_documents_trgm_idx").using("gin", t.normalized.op("gin_trgm_ops")),
    // Одруківки в іменах виконавців — найчастіший випадок; їх шістдесят тисяч, а не сімсот.
    index("search_documents_artist_trgm_idx")
      .using("gin", t.normalized.op("gin_trgm_ops"))
      .where(sql`${t.entityType} = 'artist'`),
  ],
);
