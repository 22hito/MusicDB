import { endpoints, type Lyrics, type PlaybackSource } from "@musicdb/contracts";
import {
  artistFollows,
  artists,
  assets,
  type DbOrTx,
  genres,
  plays,
  releaseArtists,
  releaseSaves,
  releases,
  releaseTracks,
  slugify,
  trackArtists,
  trackGenres,
  tracks,
} from "@musicdb/db";
import {
  and,
  asc,
  count,
  countDistinct,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  lte,
  ne,
  notInArray,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import type { Deps } from "../../context";
import { offsetPage, readOffset } from "../../http/cursor";
import { implement } from "../../http/endpoint";
import { ApiError, notFound } from "../../http/errors";
import { memo } from "../../http/memo";
import { clientIp, hit } from "../../http/rate-limit";
import { viewerDay } from "../../http/zone";
import { concertsForArtist } from "../concerts/routes";
import { upcomingForArtist } from "../releases-feed/routes";
import { deezer } from "../releases-feed/sources";
import { addDays } from "../releases-feed/text";
import { loadTrackDetail } from "./detail";
import { AUDIOBOOKS, GENRE_ALIASES } from "./genre-names";
import {
  artistColumns,
  hydrateReleases,
  hydrateTracks,
  loadTracks,
  publishedTracks,
  releaseColumns,
  selectTracks,
  toArtist,
} from "./hydrate";

/** Реліз, у якому немає жодного треку-аудіокниги. */
const notAudiobook = sql`not exists (
  select 1 from ${releaseTracks} rt
  join ${trackGenres} tg on tg.track_id = rt.track_id
  join ${genres} g on g.id = tg.genre_id
  where rt.release_id = ${releases.id} and g.name = ${AUDIOBOOKS})`;

const byIdOrSlug = (idCol: AnyPgColumn, slugCol: AnyPgColumn, value: string) =>
  or(eq(idCol, value), eq(slugCol, value));

export function parseLrc(text: string | null): Lyrics["synced"] {
  if (!text) return null;
  const lines: { timeMs: number; text: string }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const stamps = [...raw.matchAll(/\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
    if (stamps.length === 0) continue;
    const content = raw.replace(/\[[^\]]*\]/g, "").trim();
    for (const m of stamps) {
      const frac = m[3] ? Number(m[3].padEnd(3, "0")) : 0;
      lines.push({ timeMs: Number(m[1]) * 60_000 + Number(m[2]) * 1000 + frac, text: content });
    }
  }
  return lines.length ? lines.sort((a, b) => a.timeMs - b.timeMs) : null;
}

const SIGNED_URL_TTL = 6 * 3600;

/**
 * Запасний варіант, коли добова квота пошуку YouTube вичерпана або кліпу немає: офіційний 30-секундний уривок
 * Deezer. Його посилання живе близько чверті години, тож запитуємо щоразу свіже (пам'ятаємо п'ять хвилин).
 */
async function deezerExcerpt(id: string | undefined, isrc: string | null): Promise<PlaybackSource | null> {
  const ref = id ?? (isrc ? `isrc:${isrc}` : null);
  if (!ref) return null;
  const url = await memo(`playback-excerpt:${ref}`, 5 * 60_000, async () => {
    const preview = (await deezer.track(ref))?.preview;
    if (!preview) throw new Error("немає уривка");
    return preview;
  }).catch(() => null);
  if (!url) return null;
  return {
    type: "file",
    url,
    mimeType: "audio/mpeg",
    expiresAt: new Date(Date.now() + 9 * 60_000).toISOString(),
    loudnessLufs: null,
    preview: true,
  };
}

export async function resolvePlayback(
  deps: Deps,
  trackId: string,
  prefer: "audio" | "youtube",
  /** Викликається перед пошуком на YouTube: він коштує квоти, спільної для всіх (ліміт частоти). */
  beforeSearch?: () => Promise<void>,
): Promise<PlaybackSource> {
  const [row] = await deps.db
    .select({
      id: tracks.id,
      title: tracks.title,
      durationMs: tracks.durationMs,
      source: tracks.source,
      status: tracks.status,
      youtubeVideoId: tracks.youtubeVideoId,
      streamKey: assets.streamKey,
      streamFormat: assets.streamFormat,
      assetStatus: assets.status,
      mimeType: assets.mimeType,
      loudness: assets.loudnessLufs,
      isrc: tracks.isrc,
      externalIds: tracks.externalIds,
    })
    .from(tracks)
    .leftJoin(assets, eq(assets.id, tracks.audioAssetId))
    .where(eq(tracks.id, trackId));
  if (row?.status !== "published") throw notFound("track");

  const audio = row.assetStatus === "ready" && row.streamKey ? row : null;
  const expiresAt = new Date(Date.now() + SIGNED_URL_TTL * 1000).toISOString();
  const audioSource = async (): Promise<PlaybackSource> => ({
    type: "file",
    url: await deps.storage.presignGet(audio!.streamKey!, {
      expiresIn: SIGNED_URL_TTL,
      contentType: audio!.mimeType ?? "audio/mpeg",
    }),
    mimeType: audio!.mimeType ?? "audio/mpeg",
    expiresAt,
    loudnessLufs: audio!.loudness,
  });

  if (audio && (prefer === "audio" || !row.youtubeVideoId)) return audioSource();
  if (row.youtubeVideoId) return { type: "youtube", videoId: row.youtubeVideoId };

  if (row.source === "catalog") {
    const credits = await deps.db
      .select({ name: artists.name })
      .from(trackArtists)
      .innerJoin(artists, eq(artists.id, trackArtists.artistId))
      .where(eq(trackArtists.trackId, trackId))
      .orderBy(asc(trackArtists.position));
    const query = `${credits.map((c) => c.name).join(" ")} ${row.title}`;
    const allowed = await (beforeSearch?.() ?? Promise.resolve()).then(
      () => true,
      (err) => {
        // Забагато пошуків від однієї людини — не помилка для слухача: нижче буде уривок.
        if (err instanceof ApiError && err.status === 429) return false;
        throw err;
      },
    );
    const videoId = allowed ? await deps.youtube.search(query, row.durationMs) : null;
    if (videoId) {
      await deps.db.update(tracks).set({ youtubeVideoId: videoId }).where(eq(tracks.id, trackId));
      return { type: "youtube", videoId };
    }
    const excerpt = await deezerExcerpt(row.externalIds?.deezer, row.isrc);
    if (excerpt) return excerpt;
  }
  throw new ApiError(404, "not_playable", "Цей трек поки неможливо відтворити");
}

const sortOrder = {
  popular: [desc(tracks.playCount), desc(tracks.ratingCount), asc(tracks.id)],
  newest: [sql`${tracks.releaseDate} desc nulls last`, desc(tracks.createdAt), asc(tracks.id)],
  oldest: [sql`${tracks.releaseDate} asc nulls last`, asc(tracks.id)],
  title: [asc(sql`lower(${tracks.title})`), asc(tracks.id)],
  rating: [
    sql`case when ${tracks.ratingCount} > 0 then ${tracks.ratingSum}::float / ${tracks.ratingCount} end desc nulls last`,
    asc(tracks.id),
  ],
  added: [desc(tracks.createdAt), asc(tracks.id)],
} as const;

/** Вирази колонок таблиці каталогу для сортування в обидва боки. */
const columnExpr = {
  title: sql`lower(${tracks.title})`,
  release: sql`${tracks.releaseDate}`,
  duration: sql`${tracks.durationMs}`,
  album: sql`lower(${releases.title})`,
  plays: sql`${tracks.playCount}`,
  rating: sql`case when ${tracks.ratingCount} > 0 then ${tracks.ratingSum}::float / ${tracks.ratingCount} end`,
  added: sql`${tracks.createdAt}`,
} as const;

/** Чи звужено таблицю чимось, крім жанру й джерела: тоді рядків мало й звичайне сортування швидке. */
const narrowed = (q: { q?: string; decade?: number; ids?: string[]; playable?: string }) =>
  !!q.q || q.decade !== undefined || !!q.ids?.length || q.playable === "audio";

/** Порядок «випадково», однаковий для того самого зерна: сторінки списку не перетинаються. */
const shuffleKey = (id: AnyPgColumn, seed: string) => sql`md5(${id} || ${seed})`;

const ofGenres = (wanted: string[]) => or(inArray(genres.slug, wanted), inArray(genres.id, wanted));

async function genreSize(db: DbOrTx, wanted: string[]) {
  const [row] = await db
    .select({ n: sql<number>`coalesce(sum(${genres.trackCount}), 0)::int` })
    .from(genres)
    .where(ofGenres(wanted));
  return row?.n ?? 0;
}

/**
 * Перемішані пісні жанру. У «хіп-хопі» їх сто тисяч: тасуємо лише id з таблиці жанрів, а самі пісні читаємо
 * тільки для потрібної сторінки. null — якщо забагато прихованих пісень і треба рахувати звичайним запитом.
 */
async function shuffledGenre(db: DbOrTx, wanted: string[], seed: string, offset: number, limit: number) {
  const need = offset + limit + 1;
  // Із запасом: пісні без вокалу приховано, і в джазі чи класиці їх багато.
  const take = need * 3 + 60;
  const key = shuffleKey(trackGenres.trackId, seed);
  const pool = await db
    .select({ id: trackGenres.trackId })
    .from(trackGenres)
    .where(inArray(trackGenres.genreId, db.select({ id: genres.id }).from(genres).where(ofGenres(wanted))))
    // Пісня з двома з обраних жанрів має бути в списку один раз.
    .groupBy(trackGenres.trackId)
    .orderBy(key)
    .limit(take);
  const ids = pool.map((r) => r.id);
  if (!ids.length) return [];
  const shown = new Set(
    (
      await db
        .select({ id: tracks.id })
        .from(tracks)
        .where(and(inArray(tracks.id, ids), publishedTracks))
    ).map((r) => r.id),
  );
  const list = ids.filter((id) => shown.has(id));
  if (list.length < need && ids.length === take) return null;
  return list.slice(offset, need);
}

/**
 * «Популярне» для всього каталогу чи великого жанру. Слухали кількасот пісень із пів мільйона, решта має нуль
 * прослуховувань, і сортувати їх усі задорого: спершу йдуть прослухані, далі — решта за id (індекс є).
 */
async function popularFirst(db: DbOrTx, where: SQL, offset: number, limit: number) {
  const need = limit + 1;
  const played = and(where, sql`${tracks.playCount} > 0`);
  const rows = await selectTracks(db)
    .where(played)
    .orderBy(...sortOrder.popular)
    .limit(need)
    .offset(offset);
  if (rows.length === need) return rows;
  let before = rows.length + offset;
  if (offset && !rows.length) {
    const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(tracks).where(played);
    before = row?.n ?? 0;
  }
  const rest = await selectTracks(db)
    .where(and(where, sql`${tracks.playCount} = 0`))
    .orderBy(asc(tracks.id))
    .limit(need - rows.length)
    .offset(Math.max(0, offset - before));
  return [...rows, ...rest];
}

/** Екранування % і _ для LIKE. */
export const likePattern = (word: string) => `%${word.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;

/** Текстовий фільтр таблиці: кожне слово має бути в назві, виконавцях або альбомі (без регістру й діакритики). */
export function trackTextFilter(q: string): SQL[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);
  return words.map((w) => {
    const pattern = likePattern(w);
    // Підзапити без прив'язки до рядка: Postgres рахує кожен один раз (за триграмним індексом), а не для кожної пісні.
    return sql`(${tracks.id} in (select sd.entity_id from search_documents sd where sd.entity_type = 'track'
        and sd.normalized like lower(immutable_unaccent(${pattern})))
      or ${tracks.primaryReleaseId} in (select r.id from releases r
        where lower(immutable_unaccent(r.title)) like lower(immutable_unaccent(${pattern}))))`;
  });
}

export const catalogRoutes = [
  implement(endpoints.tracks.browse, async ({ deps, query }) => {
    const offset = readOffset(query.cursor);
    const filters: SQL[] = [publishedTracks];
    if (query.source) filters.push(eq(tracks.source, query.source));
    if (query.playable === "audio") filters.push(eq(assets.status, "ready"));
    if (query.ids?.length) filters.push(inArray(tracks.id, query.ids));
    if (query.q) filters.push(...trackTextFilter(query.q));
    if (query.decade !== undefined) {
      filters.push(
        sql`coalesce(${tracks.releaseDate}, ${releases.releaseDate}) >= ${`${query.decade}-01-01`}
          and coalesce(${tracks.releaseDate}, ${releases.releaseDate}) < ${`${query.decade + 10}-01-01`}`,
      );
    }
    if (query.genre) {
      const wanted = query.genre.split(",");
      filters.push(
        inArray(
          tracks.id,
          deps.db
            .select({ id: trackGenres.trackId })
            .from(trackGenres)
            .innerJoin(genres, eq(genres.id, trackGenres.genreId))
            .where(or(inArray(genres.slug, wanted), inArray(genres.id, wanted))),
        ),
      );
    }
    if (query.column === "artist") {
      // За виконавцем — через з'єднання: підзапит на кожну з сотень тисяч пісень тривав би секунди.
      const name = sql`lower(${artists.name}) ${sql.raw(query.dir)} nulls last`;
      const ids = await deps.db
        .select({ id: tracks.id })
        .from(tracks)
        .leftJoin(releases, eq(releases.id, tracks.primaryReleaseId))
        .leftJoin(assets, eq(assets.id, tracks.audioAssetId))
        .leftJoin(trackArtists, and(eq(trackArtists.trackId, tracks.id), eq(trackArtists.position, 0)))
        .leftJoin(artists, eq(artists.id, trackArtists.artistId))
        .where(and(...filters))
        .orderBy(name, asc(tracks.id))
        .limit(query.limit + 1)
        .offset(offset);
      const page = offsetPage(ids, offset, query.limit);
      return {
        items: await loadTracks(deps.db, [...new Set(page.items.map((r) => r.id))]),
        nextCursor: page.nextCursor,
      };
    }
    if (!query.column && query.genre && query.sort === "random" && !query.source && !narrowed(query)) {
      const items = await shuffledGenre(
        deps.db,
        query.genre.split(","),
        query.seed ?? "0",
        offset,
        query.limit,
      );
      if (items) {
        const page = offsetPage(items, offset, query.limit);
        return { items: await loadTracks(deps.db, page.items), nextCursor: page.nextCursor };
      }
    }
    if (!query.column && query.sort === "popular" && query.source !== "community" && !narrowed(query)) {
      const wide = !query.genre || (await genreSize(deps.db, query.genre.split(","))) > 5000;
      if (wide) {
        const rows = await popularFirst(deps.db, and(...filters)!, offset, query.limit);
        const page = offsetPage(rows, offset, query.limit);
        return { items: await hydrateTracks(deps.db, page.items), nextCursor: page.nextCursor };
      }
    }
    const order = query.column
      ? [sql`${columnExpr[query.column]} ${sql.raw(query.dir)} nulls last`, asc(tracks.id)]
      : query.sort === "random"
        ? [shuffleKey(tracks.id, query.seed ?? "0")]
        : sortOrder[query.sort];
    const rows = await selectTracks(deps.db)
      .where(and(...filters))
      .orderBy(...order)
      .limit(query.limit + 1)
      .offset(offset);
    const page = offsetPage(rows, offset, query.limit);
    return { items: await hydrateTracks(deps.db, page.items), nextCursor: page.nextCursor };
  }),

  implement(endpoints.tracks.get, async ({ deps, params, user }) => loadTrackDetail(deps, params.id, user)),

  implement(endpoints.tracks.lyrics, async ({ deps, params }) => {
    const [row] = await deps.db
      .select({ lyrics: tracks.lyrics, synced: tracks.lyricsSynced })
      .from(tracks)
      .where(and(eq(tracks.id, params.id), publishedTracks));
    if (!row) throw notFound("track");
    const synced = parseLrc(row.synced);
    const plain = row.lyrics ?? (synced ? synced.map((l) => l.text).join("\n") : null);
    return { trackId: params.id, plain, synced };
  }),

  implement(endpoints.tracks.playback, async ({ c, deps, user, params, query }) =>
    resolvePlayback(deps, params.id, query.prefer, async () => {
      const who = user ? `u:${user.id}` : clientIp(c) ? `ip:${clientIp(c)}` : null;
      if (who) await hit(deps, c, `youtube-search:${who}`, { max: 40, windowSeconds: 3600 });
    }),
  ),

  implement(endpoints.tracks.radio, async ({ deps, params, query }) => {
    const exclude = [params.id, ...(query.exclude ?? [])];
    const seedArtists = deps.db
      .select({ id: trackArtists.artistId })
      .from(trackArtists)
      .where(eq(trackArtists.trackId, params.id));
    const seedGenres = deps.db
      .select({ id: trackGenres.genreId })
      .from(trackGenres)
      .where(eq(trackGenres.trackId, params.id));
    const playable = deps.env.youtubeKeys.length
      ? sql`true`
      : sql`(${tracks.youtubeVideoId} is not null or coalesce(${assets.status} = 'ready', false))`;

    // Кандидати: спільні жанри (вага за кількістю збігів) + той самий виконавець; трохи випадковості.
    const scored = await deps.db
      .select({
        id: tracks.id,
        score: sql<number>`(
          (select count(*) from ${trackGenres} g where g.track_id = ${tracks.id} and g.genre_id in (${seedGenres})) * 2
          + case when exists (select 1 from ${trackArtists} a where a.track_id = ${tracks.id} and a.artist_id in (${seedArtists})) then 2 else 0 end
          + ln(1 + ${tracks.playCount}) * 0.2
          + random() * 1.5
        )`.as("score"),
      })
      .from(tracks)
      .leftJoin(assets, eq(assets.id, tracks.audioAssetId))
      .where(
        and(
          publishedTracks,
          notInArray(tracks.id, exclude),
          playable,
          or(
            inArray(
              tracks.id,
              // Випадкова вибірка жанру: у великому каталозі «рок» — сотня тисяч пісень, оцінювати всі зайве.
              sql`(select track_id from ${trackGenres} where genre_id in (${seedGenres}) order by random() limit 3000)`,
            ),
            inArray(
              tracks.id,
              deps.db
                .select({ id: trackArtists.trackId })
                .from(trackArtists)
                .where(inArray(trackArtists.artistId, seedArtists)),
            ),
          ),
        ),
      )
      .orderBy(desc(sql`score`))
      .limit(query.limit * 3);

    // Не більше двох поспіль від одного виконавця — щоб радіо не перетворювалось на дискографію.
    const items = await loadTracks(
      deps.db,
      scored.map((s) => s.id),
    );
    const result: typeof items = [];
    const perArtist = new Map<string, number>();
    for (const t of items) {
      const main = t.artists[0]?.id ?? "";
      const n = perArtist.get(main) ?? 0;
      if (n >= 3) continue;
      perArtist.set(main, n + 1);
      result.push(t);
      if (result.length >= query.limit) break;
    }
    return { items: result };
  }),

  // ─── Виконавці ──────────────────────────────────────────────────────────

  implement(endpoints.artists.list, async ({ deps, query }) => {
    const offset = readOffset(query.cursor);
    // Слухали малу частину каталогу — рахуємо від прослуханих пісень, а не для кожного з тисяч виконавців.
    const played = deps.db
      .select({
        artistId: trackArtists.artistId,
        plays: sql<number>`sum(${tracks.playCount})`.as("artist_plays"),
      })
      .from(tracks)
      .innerJoin(trackArtists, eq(trackArtists.trackId, tracks.id))
      .where(sql`${tracks.playCount} > 0`)
      .groupBy(trackArtists.artistId)
      .as("played");
    const artistPlays = sql`coalesce(${played.plays}, 0)`;
    const order = {
      popular: [desc(artistPlays), desc(artists.followerCount), desc(artists.trackCount)],
      tracks: [desc(artists.trackCount), desc(artists.followerCount)],
      followers: [desc(artists.followerCount), desc(artists.trackCount)],
      name: [asc(sql`lower(${artists.name})`)],
      name_desc: [desc(sql`lower(${artists.name})`)],
      newest: [desc(artists.createdAt)],
    }[query.sort];
    const rows = await deps.db
      .select(artistColumns)
      .from(artists)
      .leftJoin(played, eq(played.artistId, artists.id))
      .where(
        and(
          sql`${artists.trackCount} > 0`,
          query.q
            ? sql`lower(immutable_unaccent(${artists.name})) like lower(immutable_unaccent(${likePattern(query.q)}))`
            : undefined,
        ),
      )
      .orderBy(...order, asc(artists.id))
      .limit(query.limit + 1)
      .offset(offset);
    const page = offsetPage(rows, offset, query.limit);
    return { items: page.items.map(toArtist), nextCursor: page.nextCursor };
  }),

  implement(endpoints.artists.get, async ({ c, deps, params, user }) => {
    const [artist] = await deps.db
      .select({
        ...artistColumns,
        bio: artists.bio,
        bioSource: artists.bioSource,
        links: artists.links,
        country: artists.country,
        beginYear: artists.beginYear,
        artistType: artists.artistType,
      })
      .from(artists)
      .where(byIdOrSlug(artists.id, artists.slug, params.id));
    if (!artist) throw notFound("artist");
    const id = artist.id;
    const db = deps.db;
    const since = new Date(Date.now() - 28 * 86400_000);

    const [topRows, ownReleases, appears, genreRows, listeners, following] = await Promise.all([
      selectTracks(db)
        .where(
          and(
            publishedTracks,
            inArray(
              tracks.id,
              db.select({ id: trackArtists.trackId }).from(trackArtists).where(eq(trackArtists.artistId, id)),
            ),
          ),
        )
        .orderBy(
          desc(tracks.playCount),
          desc(tracks.ratingCount),
          sql`${tracks.youtubeVideoId} is null`,
          desc(tracks.releaseDate),
        )
        .limit(10),
      db
        .select(releaseColumns)
        .from(releaseArtists)
        .innerJoin(releases, eq(releases.id, releaseArtists.releaseId))
        .where(and(eq(releaseArtists.artistId, id), sql`${releases.trackCount} > 0`))
        .orderBy(sql`${releases.releaseDate} desc nulls last`),
      db
        .selectDistinct(releaseColumns)
        .from(trackArtists)
        .innerJoin(releaseTracks, eq(releaseTracks.trackId, trackArtists.trackId))
        .innerJoin(releases, eq(releases.id, releaseTracks.releaseId))
        .where(
          and(
            eq(trackArtists.artistId, id),
            notInArray(
              releases.id,
              db
                .select({ id: releaseArtists.releaseId })
                .from(releaseArtists)
                .where(eq(releaseArtists.artistId, id)),
            ),
          ),
        )
        .limit(20),
      db
        .select({ id: genres.id, name: genres.name, slug: genres.slug, n: count() })
        .from(trackArtists)
        .innerJoin(trackGenres, eq(trackGenres.trackId, trackArtists.trackId))
        .innerJoin(genres, eq(genres.id, trackGenres.genreId))
        .where(eq(trackArtists.artistId, id))
        .groupBy(genres.id)
        .orderBy(desc(count()))
        .limit(6),
      db
        .select({ n: countDistinct(plays.userId) })
        .from(plays)
        .innerJoin(trackArtists, eq(trackArtists.trackId, plays.trackId))
        .where(and(eq(trackArtists.artistId, id), gte(plays.playedAt, since))),
      user
        ? db
            .select({ one: sql<number>`1` })
            .from(artistFollows)
            .where(and(eq(artistFollows.userId, user.id), eq(artistFollows.artistId, id)))
        : Promise.resolve([]),
    ]);

    // Схожі виконавці — за кількістю спільних жанрів, з урахуванням популярності.
    const genreIds = genreRows.map((g) => g.id);
    const related = genreIds.length
      ? await db
          .select({ ...artistColumns, shared: countDistinct(trackGenres.genreId) })
          .from(trackGenres)
          .innerJoin(trackArtists, eq(trackArtists.trackId, trackGenres.trackId))
          .innerJoin(artists, eq(artists.id, trackArtists.artistId))
          .where(
            and(inArray(trackGenres.genreId, genreIds), ne(artists.id, id), sql`${artists.trackCount} >= 3`),
          )
          .groupBy(artists.id)
          .orderBy(desc(countDistinct(trackGenres.genreId)), desc(artists.trackCount))
          .limit(12)
      : [];

    const [topTracks, releaseList, appearsOn] = await Promise.all([
      hydrateTracks(db, topRows),
      hydrateReleases(db, ownReleases),
      hydrateReleases(db, appears),
    ]);
    return {
      ...toArtist(artist),
      bio: artist.bio ?? null,
      bioSource: artist.bioSource ?? null,
      links: artist.links ?? [],
      country: artist.country ?? null,
      beginYear: artist.beginYear ?? null,
      artistType: artist.artistType ?? null,
      genres: genreRows.map(({ id: gid, name, slug }) => ({ id: gid, name, slug })),
      topTracks,
      releases: releaseList,
      appearsOn,
      related: related.map(toArtist),
      upcoming: await upcomingForArtist(db, id, user?.id ?? null, viewerDay(c)),
      concerts: await concertsForArtist(db, id, viewerDay(c)),
      monthlyListeners: listeners[0]?.n ?? 0,
      viewer: user ? { following: following.length > 0 } : null,
    };
  }),

  implement(endpoints.artists.tracks, async ({ deps, params, query }) => {
    const [artist] = await deps.db
      .select({ id: artists.id })
      .from(artists)
      .where(byIdOrSlug(artists.id, artists.slug, params.id));
    if (!artist) throw notFound("artist");
    const offset = readOffset(query.cursor);
    const rows = await selectTracks(deps.db)
      .where(
        and(
          publishedTracks,
          inArray(
            tracks.id,
            deps.db
              .select({ id: trackArtists.trackId })
              .from(trackArtists)
              .where(eq(trackArtists.artistId, artist.id)),
          ),
        ),
      )
      .orderBy(...sortOrder[query.sort])
      .limit(query.limit + 1)
      .offset(offset);
    const page = offsetPage(rows, offset, query.limit);
    return { items: await hydrateTracks(deps.db, page.items), nextCursor: page.nextCursor };
  }),

  // ─── Релізи ─────────────────────────────────────────────────────────────

  implement(endpoints.releases.get, async ({ deps, params, user }) => {
    const db = deps.db;
    const [row] = await db
      .select({ ...releaseColumns, label: releases.label })
      .from(releases)
      .where(eq(releases.id, params.id));
    if (!row) throw notFound("release");
    const [[release], trackRows, saved] = await Promise.all([
      hydrateReleases(db, [row]),
      selectTracks(db)
        .innerJoin(
          releaseTracks,
          and(eq(releaseTracks.trackId, tracks.id), eq(releaseTracks.releaseId, params.id)),
        )
        .where(publishedTracks)
        .orderBy(asc(releaseTracks.disc), asc(releaseTracks.position), asc(tracks.title)),
      user
        ? db
            .select({ one: sql<number>`1` })
            .from(releaseSaves)
            .where(and(eq(releaseSaves.userId, user.id), eq(releaseSaves.releaseId, params.id)))
        : Promise.resolve([]),
    ]);
    const mainArtist = release!.artists[0]?.id;
    const more = mainArtist
      ? await db
          .select(releaseColumns)
          .from(releaseArtists)
          .innerJoin(releases, eq(releases.id, releaseArtists.releaseId))
          .where(
            and(
              eq(releaseArtists.artistId, mainArtist),
              ne(releases.id, params.id),
              sql`${releases.trackCount} > 0`,
            ),
          )
          .orderBy(sql`${releases.releaseDate} desc nulls last`)
          .limit(12)
      : [];
    return {
      ...release!,
      label: row.label,
      tracks: await hydrateTracks(db, trackRows),
      moreByArtist: await hydrateReleases(db, more),
      viewer: user ? { saved: saved.length > 0 } : null,
    };
  }),

  implement(endpoints.releases.newReleases, async ({ c, deps, query }) => {
    const today = viewerDay(c);
    const offset = readOffset(query.cursor);
    const rows = await deps.db
      .select(releaseColumns)
      .from(releases)
      .where(
        and(
          isNotNull(releases.releaseDate),
          sql`${releases.trackCount} > 0`,
          notAudiobook,
          lte(releases.releaseDate, today),
          query.type ? eq(releases.type, query.type) : undefined,
          query.days ? gte(releases.releaseDate, addDays(today, -query.days)) : undefined,
        ),
      )
      .orderBy(desc(releases.releaseDate), asc(releases.id))
      .limit(query.limit + 1)
      .offset(offset);
    const page = offsetPage(rows, offset, query.limit);
    return { items: await hydrateReleases(deps.db, page.items), nextCursor: page.nextCursor };
  }),

  // ─── Жанри ──────────────────────────────────────────────────────────────

  implement(endpoints.genres.list, async ({ deps }) => {
    const rows = await deps.db
      .select({ id: genres.id, name: genres.name, slug: genres.slug, trackCount: genres.trackCount })
      .from(genres)
      .where(sql`${genres.trackCount} > 0`)
      .orderBy(desc(genres.trackCount), asc(genres.name));
    return { items: rows };
  }),

  implement(endpoints.genres.get, async ({ deps, params }) => {
    const db = deps.db;
    const find = async (id: string) =>
      (
        await db
          .select({ id: genres.id, name: genres.name, slug: genres.slug, trackCount: genres.trackCount })
          .from(genres)
          .where(byIdOrSlug(genres.id, genres.slug, id))
      )[0];
    // Старі адреси («/genre/klassik») ведуть до жанру під його нинішньою назвою.
    const renamed = Object.entries(GENRE_ALIASES).find(([old]) => slugify(old) === params.id)?.[1];
    const genre = (await find(params.id)) ?? (renamed ? await find(slugify(renamed)) : undefined);
    if (!genre) throw notFound("genre");
    const genreTracks = db
      .select({ id: trackGenres.trackId })
      .from(trackGenres)
      .where(eq(trackGenres.genreId, genre.id));
    const [topArtists, related] = await Promise.all([
      db
        .select({ ...artistColumns, n: count() })
        .from(trackArtists)
        .innerJoin(artists, eq(artists.id, trackArtists.artistId))
        .where(inArray(trackArtists.trackId, genreTracks))
        .groupBy(artists.id)
        .orderBy(desc(count()), desc(artists.followerCount))
        .limit(12),
      db
        .select({
          id: genres.id,
          name: genres.name,
          slug: genres.slug,
          trackCount: genres.trackCount,
          n: count(),
        })
        .from(trackGenres)
        .innerJoin(genres, eq(genres.id, trackGenres.genreId))
        .where(and(inArray(trackGenres.trackId, genreTracks), ne(genres.id, genre.id)))
        .groupBy(genres.id)
        .orderBy(desc(count()))
        .limit(10),
    ]);
    return {
      ...genre,
      topArtists: topArtists.map(toArtist),
      related: related.map(({ id, name, slug, trackCount }) => ({ id, name, slug, trackCount })),
    };
  }),
];
