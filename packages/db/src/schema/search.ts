/**
 * Пошуковий індекс: по рядку на сутність (трек, виконавець, реліз, плейлист, людина, жанр).
 * Повнотекстовий пошук (tsvector, конфігурація simple — назви бувають будь-якою мовою)
 * плюс триграми для одруківок і пошуку за частиною слова.
 */
import { sql } from "drizzle-orm";
import { customType, index, pgTable, primaryKey, real, text } from "drizzle-orm/pg-core";

const tsvector = customType<{ data: string }>({
  dataType: () => "tsvector",
});

export const searchDocuments = pgTable(
  "search_documents",
  {
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    /** Не пишуться й не читаються, зникнуть наступною міграцією (див. нижче). */
    title: text("title"),
    subtitle: text("subtitle"),
    imageUrl: text("image_url"),
    document: tsvector("document"),
    /** Назва й виконавці (для плейлиста — опис): нижній регістр, без діакритики. */
    normalized: text("normalized").notNull(),
    /** Популярність 0..1 — підмішується до релевантності. */
    popularity: real("popularity").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.entityType, t.entityId] }),
    // Не використовується: зникне разом із document, title, subtitle й image_url у наступній міграції, коли
    // на сайті вже працюватиме код, що шукає за search_documents_words_idx.
    index("search_documents_document_idx").using("gin", t.document),
    index("search_documents_words_idx").using("gin", sql`to_tsvector('simple', ${t.normalized})`),
    index("search_documents_trgm_idx").using("gin", t.normalized.op("gin_trgm_ops")),
    // Одруківки в іменах виконавців — найчастіший випадок; їх шістдесят тисяч, а не сімсот.
    index("search_documents_artist_trgm_idx")
      .using("gin", t.normalized.op("gin_trgm_ops"))
      .where(sql`${t.entityType} = 'artist'`),
  ],
);
