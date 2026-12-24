/** Жанри каталогу, яких немає серед ключових слів атласу, але чия родина очевидна. */
const ALSO: Record<string, string[]> = {
  rock: ["alternative"],
  electronic: ["dance"],
  latin: ["brazil", "mexican", "sertanejo", "mpb"],
  world: ["asian", "african", "indian", "arab", "bollywood", "turkish"],
  "country-folk": ["singer-songwriter"],
  pop: ["schlager", "chanson"],
};

/** До якої родини атласу належить жанр каталогу: перемагає найдовше ключове слово («reggaeton» — не «reggae»). */
export function familyOf<F extends { slug: string; keywords: readonly string[] }>(
  genre: { slug: string; name: string },
  families: readonly F[],
): F | null {
  const name = genre.name.toLowerCase();
  let best: F | null = null;
  let length = 0;
  for (const f of families)
    for (const k of [...f.keywords, ...(ALSO[f.slug] ?? [])])
      if (k.length > length && (genre.slug.includes(k) || name.includes(k))) {
        best = f;
        length = k.length;
      }
  return best;
}
