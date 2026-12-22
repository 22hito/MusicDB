/**
 * Наповнення каталогу до цілі: черга виконавців (catalog_growth) → по кілька найпопулярніших альбомів кожного
 * → схожі виконавці в кінець черги. Один запуск обмежений часом (функція Vercel живе 60 с), далі — з того ж
 * місця. Збірки, караоке, концертні й повторні видання пропускаються.
 */
import { artists, catalogGrowth, catalogSyncRuns, releaseArtists, releases, tracks } from "@musicdb/db";
import { and, asc, desc, eq, gt, inArray, sql } from "drizzle-orm";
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

const ALBUMS_PER_PASS = 3;
const MAX_PASSES = 4;
const MAX_TRACKS_PER_ALBUM = 40;
const BATCH = 6;
/** Від скількох шанувальників схожий виконавець потрапляє в чергу. */
const MIN_FANS = 20_000;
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
  const [list, related] = await Promise.all([
    getJson<{ data?: DeezerAlbumHit[] }>(`https://api.deezer.com/artist/${row.deezerId}/albums?limit=100`),
    row.passes === 0 ? deezer.related(row.deezerId) : Promise.resolve([]),
  ]);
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
      return { album, tracks: playable };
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
  const rows = await deps.db
    .select()
    .from(catalogGrowth)
    .where(
      and(
        eq(catalogGrowth.done, false),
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
    .limit(BATCH);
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

  // Разом із синхронізацією релізів не працюємо: обидві могли б створити того самого виконавця двічі.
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
  if (running) return status("busy");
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

/** Імпорт названих альбомів поза чергою. */
export async function growAlbums(deps: Deps, target: number, ids: number[]) {
  const bundles = await Promise.all(
    ids.map(async (id): Promise<AlbumBundle | null> => {
      const [album, list] = await Promise.all([deezer.album(id), deezer.albumTracks(id)]);
      const playable = list.filter((t) => t.duration >= 30 && t.artist);
      return album?.title && album.artist && playable.length ? { album, tracks: playable } : null;
    }),
  );
  const { genreIds, ...added } = await importBundles(
    deps.db,
    bundles.filter((b): b is AlbumBundle => !!b),
    new Map(),
  );
  if (genreIds.length) await refreshCounts(deps.db, [], genreIds, []);
  clearMemo();
  return { ...(await measure(deps)), target, added, stopped: null as Stopped };
}
