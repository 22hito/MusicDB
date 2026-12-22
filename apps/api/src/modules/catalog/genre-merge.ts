import { type DbOrTx, genres, trackGenres } from "@musicdb/db";
import { eq, inArray, sql } from "drizzle-orm";
import { GENRE_ALIASES } from "./genre-names";
import { findOrCreateGenres, refreshCounts } from "./write";

/** Зводить уже наявні в каталозі дублі до єдиної назви. Без дублів — один дешевий запит. */
export async function mergeGenreAliases(db: DbOrTx): Promise<number> {
  const old = await db
    .select({ id: genres.id, name: genres.name })
    .from(genres)
    .where(inArray(sql`lower(${genres.name})`, Object.keys(GENRE_ALIASES)));
  if (old.length === 0) return 0;
  const touched = new Set<string>();
  for (const g of old) {
    const [target] = await findOrCreateGenres(db, [GENRE_ALIASES[g.name.toLowerCase()]!]);
    if (!target || target === g.id) continue;
    // Спершу додаємо нову назву, тоді видаляємо стару: якщо запуск обірветься, жодна пісня не лишиться без жанру.
    await db.execute(sql`insert into ${trackGenres} (track_id, genre_id, position)
      select track_id, ${target}, position from ${trackGenres} where genre_id = ${g.id}
      on conflict do nothing`);
    await db.delete(genres).where(eq(genres.id, g.id));
    touched.add(target);
  }
  await refreshCounts(db, [], [...touched], []);
  return old.length;
}
