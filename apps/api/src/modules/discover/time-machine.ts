/**
 * «Машина часу»: каталог за роками релізу. Рік пісні — дата релізу треку, а якщо її немає — основного релізу.
 * Шкала — кількість пісень у кожному році й десятилітті; «епоха» — головне за рік чи десятиліття.
 */
import type { Era, Timeline } from "@musicdb/contracts";
import { artists, type DbOrTx, genres, releases } from "@musicdb/db";
import { inArray, sql } from "drizzle-orm";
import { badRequest } from "../../http/errors";
import {
  artistColumns,
  hydrateReleases,
  loadTracks,
  releaseColumns,
  rowsOf,
  toArtist,
} from "../catalog/hydrate";

/** Рік пісні як SQL-вираз (аліаси: t — tracks, r — основний реліз). */
const yearOf = sql`extract(year from coalesce(t.release_date, r.release_date))::int`;
const base = sql`from tracks t left join releases r on r.id = t.primary_release_id where t.status = 'published'`;

export async function timeline(db: DbOrTx, genre?: string): Promise<Timeline> {
  const only = genre
    ? sql` and t.id in (select tg.track_id from track_genres tg join genres g on g.id = tg.genre_id where g.slug in (${sql.join(
        genre.split(",").map((g) => sql`${g}`),
        sql`, `,
      )}))`
    : sql``;
  const rows = rowsOf<{ year: number | null; n: number }>(
    await db.execute(sql`
      select year, count(*)::int n from (select ${yearOf} as year ${base}${only}) y
      group by year order by year`),
  );
  const decades = new Map<
    number,
    { decade: number; tracks: number; years: { year: number; tracks: number }[] }
  >();
  let total = 0;
  for (const r of rows) {
    total += r.n;
    // Рік 1900 пропускаємо: Deezer ставить 1900-01-01, коли дати не знає.
    if (r.year === null || r.year <= 1900 || r.year > new Date().getFullYear() + 1) continue;
    const decade = Math.floor(r.year / 10) * 10;
    const d = decades.get(decade) ?? { decade, tracks: 0, years: [] };
    d.tracks += r.n;
    d.years.push({ year: r.year, tracks: r.n });
    decades.set(decade, d);
  }
  return { total, decades: [...decades.values()] };
}

export async function era(db: DbOrTx, from: number, to: number): Promise<Era> {
  if (to < from || to - from > 9)
    throw badRequest("invalid_range", "Діапазон — один рік або одне десятиліття");
  // Усе за один прохід каталогом: вибірка епохи рахується раз (materialized), а підсумки — вже з неї.
  // П'ять окремих запитів, кожен зі своїм проходом, на 400 тис. пісень тривали 3–4 секунди.
  const [found] = rowsOf<{
    n: number;
    tracks: string[] | null;
    releases: string[] | null;
    artists: { id: string; n: number }[] | null;
    genres: { id: string; n: number }[] | null;
  }>(
    await db.execute(sql`
      with era as materialized (
        select t.id, t.primary_release_id rid, t.play_count plays, t.rating_count ratings,
          r.cover_url is null bare, r.type, r.track_count size
        from tracks t left join releases r on r.id = t.primary_release_id
        where t.status = 'published'
          and coalesce(t.release_date, r.release_date) between ${`${from}-01-01`}::date and ${`${to}-12-31`}::date
      )
      select (select count(*)::int from era) n,
        -- Головні пісні: прослуховування, оцінки, з обкладинкою; далі — стабільно-випадково, не за алфавітом.
        (select json_agg(id) from (
          select id from era order by plays desc, ratings desc, bare, md5(id || ${String(from)}) limit 40) x) tracks,
        (select json_agg(rid) from (
          select rid from era where rid is not null group by rid, type, size
          order by sum(plays) desc, (type = 'album') desc, size desc, md5(rid) limit 12) x) releases,
        (select json_agg(x) from (
          select ta.artist_id id, count(*)::int n from era join track_artists ta on ta.track_id = era.id
          group by 1 order by 2 desc, 1 limit 10) x) artists,
        (select json_agg(x) from (
          select tg.genre_id id, count(*)::int n from era join track_genres tg on tg.track_id = era.id
          group by 1 order by 2 desc, 1 limit 10) x) genres`),
  );
  const trackIds = found?.tracks ?? [];
  const releaseIds = found?.releases ?? [];
  const artistCounts = found?.artists ?? [];
  const genreCounts = found?.genres ?? [];

  const [tracksOut, releaseList, artistList, genreList] = await Promise.all([
    loadTracks(db, trackIds),
    releaseIds.length ? db.select(releaseColumns).from(releases).where(inArray(releases.id, releaseIds)) : [],
    artistCounts.length
      ? db
          .select(artistColumns)
          .from(artists)
          .where(
            inArray(
              artists.id,
              artistCounts.map((a) => a.id),
            ),
          )
      : [],
    genreCounts.length
      ? db
          .select({ id: genres.id, name: genres.name, slug: genres.slug })
          .from(genres)
          .where(
            inArray(
              genres.id,
              genreCounts.map((g) => g.id),
            ),
          )
      : [],
  ]);
  const order = <T extends { id: string }>(ids: string[], list: T[]) =>
    ids.flatMap((id) => list.filter((x) => x.id === id));
  return {
    from,
    to,
    trackCount: found?.n ?? 0,
    tracks: tracksOut,
    releases: await hydrateReleases(db, order(releaseIds, releaseList)),
    artists: order(
      artistCounts.map((a) => a.id),
      artistList,
    ).map((a) => ({ ...toArtist(a), eraTracks: artistCounts.find((x) => x.id === a.id)?.n ?? 0 })),
    genres: order(
      genreCounts.map((g) => g.id),
      genreList,
    ).map((g) => ({ ...g, tracks: genreCounts.find((x) => x.id === g.id)?.n ?? 0 })),
  };
}
