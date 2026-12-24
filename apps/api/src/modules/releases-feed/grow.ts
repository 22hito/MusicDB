/**
 * Наповнення каталогу до цілі: черга виконавців (catalog_growth) → по кілька найпопулярніших альбомів кожного
 * → схожі виконавці в кінець черги. Один запуск обмежений часом (функція Vercel живе 60 с), далі — з того ж
 * місця. Збірки, караоке, концертні й повторні видання пропускаються, музика без вокалу — теж (vocals.ts).
 */
import { artists, catalogGrowth, catalogSyncRuns, releaseArtists, releases, tracks } from "@musicdb/db";
import { and, asc, desc, eq, gt, gte, inArray, lt, type SQL, sql } from "drizzle-orm";
import type { Deps } from "../../context";
import { clearMemo } from "../../http/memo";
import { mergeGenreAliases } from "../catalog/genre-merge";
import { isAudiobook } from "../catalog/genre-names";
import { rowsOf } from "../catalog/hydrate";
import { refreshCounts } from "../catalog/write";
import { type AlbumBundle, importBundles } from "./bulk";
import { GROWTH_SEEDS } from "./seeds";
import { type DeezerAlbumHit, type DeezerArtist, deezer, getJson } from "./sources";
import { normalizeName } from "./text";
import { dropInstrumentals, isInstrumentalTitle, SILENT, SINGS, vocalShare } from "./vocals";

const ALBUMS_PER_PASS = 3;
const MAX_PASSES = 4;
const MAX_TRACKS_PER_ALBUM = 40;
const BATCH = 6;
/**
 * Від скількох шанувальників на Deezer схожий виконавець потрапляє в чергу. Тисяча там — це вже кілька десятків
 * тисяч слухачів загалом: маловідомий, але не «на один двір».
 */
const MIN_FANS = 1000;
/** Від скількох виконавець — відомий. Половина кожного пакета — відомі, половина — менш відомі. */
const FAMOUS_FANS = 20_000;
/** Neon Free дає 1 ГБ на проєкт; далі записи падають, тож лишаємо запас на прослуховування й акаунти. */
const MAX_DATABASE_MB = 850;

const SKIP_ARTIST =
  /karaoke|tribute|lullab|white noise|sleep (music|sounds)|rain sounds|nature sounds|cover (band|version)|various artists|meditation|ringtone/i;
const SKIP_TITLE =
  /karaoke|tribute|instrumentals?\b|commentary|\blive\b|en vivo|en directo|ao vivo|\bremix(es|ed)?\b|greatest hits|best of|the essential|anthology|collection|sped up|slowed|a cappella|acapella|drumless|demos?\b/i;

/** Назва без приміток видання: «Album (Deluxe Edition)» і «Album (20th Anniversary)» — той самий альбом. */
export function albumCore(title: string): string {
  return normalizeName(
    title
      .replace(/\s*[([][^)\]]*[)\]]/g, "")
      .replace(/\s+-\s+.*(edition|version|remaster(ed)?|deluxe|anniversary).*$/i, ""),
  );
}

/** Найпопулярніші студійні альбоми, яких ще немає. */
export function pickAlbums(list: DeezerAlbumHit[], have: Set<string>, limit: number): DeezerAlbumHit[] {
  const seen = new Set(have);
  const out: DeezerAlbumHit[] = [];
  for (const a of [...list].sort((x, y) => (y.fans ?? 0) - (x.fans ?? 0))) {
    if (a.record_type !== "album" && a.record_type !== "ep") continue;
    if (SKIP_TITLE.test(a.title)) continue;
    const core = albumCore(a.title) || normalizeName(a.title);
    if (seen.has(core)) continue;
    seen.add(core);
    out.push(a);
    if (out.length >= limit) break;
  }
  return out;
}

async function measure(deps: Deps) {
  const [row] = rowsOf<{ tracks: number; mb: number; queued: number }>(
    await deps.db.execute(sql`select
      (select count(*)::int from ${tracks} where status = 'published') as tracks,
      (pg_database_size(current_database()) / 1048576.0)::float as mb,
      (select count(*)::int from ${catalogGrowth} where not done) as queued`),
  );
  return {
    tracks: Number(row!.tracks),
    databaseMb: Math.round(Number(row!.mb)),
    queued: Number(row!.queued),
  };
}

type Stopped = "target" | "storage" | "empty" | "busy" | null;
const nothing = { tracks: 0, releases: 0, artists: 0 };

export async function growthStatus(deps: Deps, target: number) {
  return { ...(await measure(deps)), target, added: nothing, stopped: null as Stopped };
}

/** Перший запуск: кураторський список і головні виконавці каталогу. */
async function seedQueue(deps: Deps) {
  const own = await deps.db
    .selectDistinct({ deezerId: sql<string>`${artists.externalIds}->>'deezer'`, name: artists.name })
    .from(artists)
    .innerJoin(releaseArtists, eq(releaseArtists.artistId, artists.id))
    .where(sql`${artists.externalIds}->>'deezer' is not null`);
  const rows = own
    .filter((a) => !SKIP_ARTIST.test(a.name))
    .map((a) => ({ deezerId: a.deezerId, name: a.name, depth: 1, fans: 500_000 }));
  for (let i = 0; i < rows.length; i += 1000)
    await deps.db
      .insert(catalogGrowth)
      .values(rows.slice(i, i + 1000))
      .onConflictDoNothing();
  const found = await Promise.all(
    [...new Set(GROWTH_SEEDS)].map(async (name) => {
      const want = normalizeName(name);
      return (await deezer.searchArtist(name))
        .filter((a) => normalizeName(a.name) === want)
        .sort((a, b) => (b.nb_fan ?? 0) - (a.nb_fan ?? 0))[0];
    }),
  );
  const seeds = found.flatMap((a) =>
    a ? [{ deezerId: String(a.id), name: a.name, fans: a.nb_fan ?? 0, depth: 0 }] : [],
  );
  if (seeds.length)
    await deps.db
      .insert(catalogGrowth)
      .values(seeds)
      .onConflictDoUpdate({ target: catalogGrowth.deezerId, set: { depth: 0 } });
}

type QueueRow = typeof catalogGrowth.$inferSelect;
type Visit = { row: QueueRow; bundles: AlbumBundle[]; related: DeezerArtist[]; more: boolean };

/** Мережева частина: дискографія, альбоми з треками, схожі виконавці. */
async function visit(row: QueueRow, have: Set<string>): Promise<Visit> {
  const [list, related, share] = await Promise.all([
    getJson<{ data?: DeezerAlbumHit[] }>(`https://api.deezer.com/artist/${row.deezerId}/albums?limit=100`),
    row.passes === 0 ? deezer.related(row.deezerId) : Promise.resolve([]),
    vocalShare(row.name),
  ]);
  // LRCLIB не відповів — повернемося до виконавця наступним колом.
  if (share === undefined) return { row, related, bundles: [], more: true };
  // Музика без слів або ніхто не знає жодного тексту — далі, до схожих.
  if (share === null || share < SILENT) return { row, related, bundles: [], more: false };
  const picks = pickAlbums(list?.data ?? [], have, ALBUMS_PER_PASS + 1);
  let skipped = 0;
  const bundles = await Promise.all(
    picks.slice(0, ALBUMS_PER_PASS).map(async (a): Promise<AlbumBundle | null> => {
      const [album, all] = await Promise.all([deezer.album(a.id), deezer.albumTracks(a.id)]);
      if (isAudiobook((album?.genres?.data ?? []).map((g) => g.name))) {
        skipped++;
        return null;
      }
      const playable = all.filter((t) => t.readable !== false && t.duration >= 30 && t.artist);
      if (!album?.title || !album.artist || playable.length === 0) return null;
      if (playable.length > MAX_TRACKS_PER_ALBUM) return null;
      const voiced =
        share >= SINGS
          ? playable.filter((t) => !isInstrumentalTitle(t.title))
          : await dropInstrumentals(album, playable);
      if (voiced.length === 0) {
        skipped++;
        return null;
      }
      return { album, tracks: voiced };
    }),
  );
  return {
    row,
    related,
    bundles: bundles.filter((b): b is AlbumBundle => !!b),
    // Deezer не відповів — повернемося до виконавця наступним колом.
    more: !list || picks.length > ALBUMS_PER_PASS || bundles.filter((b) => !b).length > skipped,
  };
}

async function nextBatch(deps: Deps, skip: string[]): Promise<{ row: QueueRow; have: Set<string> }[]> {
  const take = (tier: SQL | undefined, limit: number) =>
    deps.db
      .select()
      .from(catalogGrowth)
      .where(
        and(
          eq(catalogGrowth.done, false),
          tier,
          skip.length
            ? sql`${catalogGrowth.deezerId} not in (${sql.join(
                skip.map((s) => sql`${s}`),
                sql`, `,
              )})`
            : undefined,
        ),
      )
      .orderBy(
        asc(catalogGrowth.passes),
        asc(catalogGrowth.depth),
        desc(catalogGrowth.fans),
        asc(catalogGrowth.deezerId),
      )
      .limit(limit);
  const famous = await take(gte(catalogGrowth.fans, FAMOUS_FANS), BATCH);
  const lesser = await take(lt(catalogGrowth.fans, FAMOUS_FANS), BATCH);
  const half = Math.max(BATCH / 2, BATCH - lesser.length);
  const first = famous.slice(0, half);
  const rows = [...first, ...lesser.slice(0, BATCH - first.length)];
  if (rows.length === 0) return [];
  const deezerId = sql<string>`${artists.externalIds}->>'deezer'`;
  const titles = await deps.db
    .select({ deezer: deezerId, title: releases.title })
    .from(artists)
    .innerJoin(releaseArtists, eq(releaseArtists.artistId, artists.id))
    .innerJoin(releases, eq(releases.id, releaseArtists.releaseId))
    .where(
      inArray(
        deezerId,
        rows.map((r) => r.deezerId),
      ),
    );
  return rows.map((row) => ({
    row,
    have: new Set(
      titles
        .filter((x) => x.deezer === row.deezerId)
        .map((x) => albumCore(x.title) || normalizeName(x.title)),
    ),
  }));
}

/** Разом із синхронізацією релізів не працюємо: обидві могли б створити того самого виконавця двічі. */
async function syncRunning({ db }: Deps) {
  const [running] = await db
    .select({ id: catalogSyncRuns.id })
    .from(catalogSyncRuns)
    .where(
      and(
        eq(catalogSyncRuns.status, "running"),
        gt(catalogSyncRuns.startedAt, new Date(Date.now() - 90_000)),
      ),
    )
    .limit(1);
  return !!running;
}

export async function growCatalog(deps: Deps, opts: { target: number; budgetMs?: number }) {
  const { db } = deps;
  const deadline = Date.now() + (opts.budgetMs ?? 42_000);
  const before = await measure(deps);
  const status = (stopped: Stopped, now = before, added = nothing) => ({
    ...now,
    target: opts.target,
    added,
    stopped,
  });
  if (before.tracks >= opts.target) return status("target");
  if (before.databaseMb >= MAX_DATABASE_MB) return status("storage");

  if (await syncRunning(deps)) return status("busy");
  const [run] = await db.insert(catalogSyncRuns).values({ trigger: "growth" }).returning();

  await mergeGenreAliases(db);
  const added = { tracks: 0, releases: 0, artists: 0 };
  const genreCache = new Map<string, string>();
  const usedGenres = new Set<string>();
  let errors = 0;
  let visited = 0;
  try {
    const [any] = await db.select({ id: catalogGrowth.deezerId }).from(catalogGrowth).limit(1);
    if (!any) await seedQueue(deps);
    const load = async (skip: string[]) => {
      const batch = await nextBatch(deps, skip);
      return Promise.all(batch.map((b) => visit(b.row, b.have)));
    };
    // Поки пакет пишеться в базу, наступний уже завантажується.
    let current = await load([]);
    while (current.length) {
      const enough =
        before.tracks +
          added.tracks +
          current.reduce((n, v) => n + v.bundles.reduce((k, b) => k + b.tracks.length, 0), 0) >=
        opts.target;
      const goOn = !enough && Date.now() < deadline;
      const ahead = goOn ? load(current.map((v) => v.row.deezerId)) : null;
      try {
        const r = await importBundles(
          db,
          current.flatMap((v) => v.bundles),
          genreCache,
        );
        added.tracks += r.tracks;
        added.releases += r.releases;
        added.artists += r.artists;
        for (const g of r.genreIds) usedGenres.add(g);
      } catch (err) {
        errors++;
        genreCache.clear();
        deps.log.warn({ err, artists: current.map((v) => v.row.name) }, "growth batch failed");
      }
      visited += current.length;
      const related = current.flatMap((v) =>
        v.related
          .filter((a) => (a.nb_fan ?? 0) >= MIN_FANS && !SKIP_ARTIST.test(a.name))
          .map((a) => ({
            deezerId: String(a.id),
            name: a.name,
            fans: a.nb_fan ?? 0,
            depth: v.row.depth + 1,
          })),
      );
      const unique = [...new Map(related.map((r) => [r.deezerId, r])).values()];
      if (unique.length) await db.insert(catalogGrowth).values(unique).onConflictDoNothing();
      for (const v of current)
        await db
          .update(catalogGrowth)
          .set({
            passes: v.row.passes + 1,
            done: !v.more || v.row.passes + 1 >= MAX_PASSES,
            updatedAt: new Date(),
          })
          .where(eq(catalogGrowth.deezerId, v.row.deezerId));
      if (enough || !ahead) break;
      current = await ahead;
    }
  } finally {
    if (usedGenres.size) await refreshCounts(db, [], [...usedGenres], []);
    await db
      .update(catalogSyncRuns)
      .set({
        status: "done",
        finishedAt: new Date(),
        stats: {
          artistsChecked: visited,
          releasesImported: added.releases,
          tracksImported: added.tracks,
          artistsCreated: added.artists,
          announcementsCreated: 0,
          announcementsReleased: 0,
          notificationsSent: 0,
          errors,
        },
      })
      .where(eq(catalogSyncRuns.id, run!.id));
    clearMemo();
  }
  const now = await measure(deps);
  return status(now.tracks >= opts.target ? "target" : now.queued === 0 ? "empty" : null, now, added);
}

/** Імпорт названих альбомів поза чергою; skip — треки Deezer, які не брати (інструментали). */
export async function growAlbums(deps: Deps, target: number, ids: number[], skip: number[] = []) {
  const before = await measure(deps);
  const idle = (stopped: Stopped) => ({ ...before, target, added: nothing, stopped });
  if (before.databaseMb >= MAX_DATABASE_MB) return idle("storage");
  if (await syncRunning(deps)) return idle("busy");
  const leave = new Set(skip);
  const bundles = await Promise.all(
    ids.map(async (id): Promise<AlbumBundle | null> => {
      const [album, list] = await Promise.all([deezer.album(id), deezer.albumTracks(id)]);
      const playable = list.filter(
        (t) => t.duration >= 30 && t.artist && !leave.has(t.id) && !isInstrumentalTitle(t.title),
      );
      return album?.title && album.artist && playable.length ? { album, tracks: playable } : null;
    }),
  );
  const ready = bundles.filter((b): b is AlbumBundle => !!b);
  const cache = new Map<string, string>();
  const usedGenres = new Set<string>();
  const added = { tracks: 0, releases: 0, artists: 0 };
  // Малими частинами: довга транзакція тримала б замки на рядках виконавців.
  for (let i = 0; i < ready.length; i += 15) {
    const { genreIds, ...r } = await importBundles(deps.db, ready.slice(i, i + 15), cache);
    added.tracks += r.tracks;
    added.releases += r.releases;
    added.artists += r.artists;
    for (const g of genreIds) usedGenres.add(g);
  }
  if (usedGenres.size) await refreshCounts(deps.db, [], [...usedGenres], []);
  clearMemo();
  return { ...(await measure(deps)), target, added, stopped: null as Stopped };
}

/**
 * Ховає пісні без вокалу: вони зникають із сайту, але лишаються в базі, тож повернути можна будь-коли.
 * Не чіпаємо того, що люди вподобали, додали до плейлистів чи батлів, і власних аудіофайлів.
 */
export async function hideInstrumentals(deps: Deps, ids: string[]) {
  const list = sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  );
  return deps.db.transaction(async (tx) => {
    const hidden = rowsOf<{ id: string }>(
      await tx.execute(sql`update tracks t set status = 'hidden', updated_at = now()
        where t.id in (${list}) and t.source = 'catalog' and t.status = 'published' and t.audio_asset_id is null
          and not exists (select 1 from track_likes x where x.track_id = t.id)
          and not exists (select 1 from playlist_items x where x.track_id = t.id)
          and not exists (select 1 from battle_tracks x where x.track_id = t.id)
        returning t.id`),
    ).map((r) => r.id);
    if (hidden.length === 0) return 0;
    const done = sql.join(
      hidden.map((id) => sql`${id}`),
      sql`, `,
    );
    await tx.execute(
      sql`delete from search_documents where entity_type = 'track' and entity_id in (${done})`,
    );
    const people = rowsOf<{ id: string }>(
      await tx.execute(sql`select distinct artist_id as id from track_artists where track_id in (${done})`),
    ).map((r) => r.id);
    const albums = rowsOf<{ id: string }>(
      await tx.execute(sql`select distinct release_id as id from release_tracks where track_id in (${done})`),
    ).map((r) => r.id);
    await refreshCounts(tx, people, [], albums);
    // Виконавець чи альбом, від якого нічого не лишилося, не має траплятися в пошуку.
    await tx.execute(sql`delete from search_documents d using artists a
      where d.entity_type = 'artist' and d.entity_id = a.id and a.track_count = 0
        and a.id in (select distinct artist_id from track_artists where track_id in (${done}))`);
    await tx.execute(sql`delete from search_documents d using releases r
      where d.entity_type = 'release' and d.entity_id = r.id and r.track_count = 0
        and r.id in (select distinct release_id from release_tracks where track_id in (${done}))`);
    return hidden.length;
  });
}

/** Лічильники всіх жанрів — після останньої частини прихованих пісень. */
export async function recountGenres(deps: Deps) {
  await deps.db.execute(sql`update genres g set track_count = coalesce(c.n, 0)
    from genres g2 left join (
      select tg.genre_id, count(*)::int as n from track_genres tg
        join tracks t on t.id = tg.track_id and t.status = 'published' group by tg.genre_id
    ) c on c.genre_id = g2.id
    where g2.id = g.id`);
  clearMemo();
}
