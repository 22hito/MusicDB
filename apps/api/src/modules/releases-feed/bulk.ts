/**
 * Пакетний запис альбомів Deezer у каталог: виконавці, релізи, треки, жанри й пошук — кількома запитами на
 * весь пакет, а не кількома на кожен трек. Правила ті самі, що й у importer.ts: виконавець — за id Deezer,
 * інакше за назвою; трек із відомим ISRC не дублюється, а лише додається до релізу.
 */
import {
  artists,
  type Database,
  type DbOrTx,
  indexEntities,
  newId,
  normalizeName,
  releaseArtists,
  releases,
  releaseTracks,
  slugify,
  trackArtists,
  trackGenres,
  tracks,
  uniqueSlug,
} from "@musicdb/db";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { findOrCreateGenres, refreshCounts } from "../catalog/write";
import { type DeezerAlbum, type DeezerTrack, deezerPicture, deezerType } from "./sources";

export type AlbumBundle = { album: DeezerAlbum; tracks: DeezerTrack[] };
export type BulkResult = { releases: number; tracks: number; artists: number; genreIds: string[] };

const CHUNK = 400;
async function chunked<T>(rows: T[], insert: (part: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += CHUNK) await insert(rows.slice(i, i + CHUNK));
}

const deezerIdOf = sql<string>`${artists.externalIds}->>'deezer'`;
type RawArtist = { id: number; name: string; picture_xl?: string };

/** Виконавці пакета → id каталогу; відсутні створюються. */
async function resolveArtists(db: DbOrTx, raw: RawArtist[]) {
  const wanted = new Map<string, RawArtist>();
  for (const a of raw) {
    const known = wanted.get(String(a.id));
    if (!known || (!known.picture_xl && a.picture_xl)) wanted.set(String(a.id), a);
  }
  const ids = new Map<string, string>();
  if (wanted.size === 0) return { ids, created: 0 };
  const byDeezer = await db
    .select({ id: artists.id, deezer: deezerIdOf })
    .from(artists)
    .where(inArray(deezerIdOf, [...wanted.keys()]));
  for (const r of byDeezer) ids.set(r.deezer, r.id);

  let missing = [...wanted].filter(([id]) => !ids.has(id));
  if (missing.length) {
    const byName = await db
      .select({
        id: artists.id,
        name: artists.normalizedName,
        ext: artists.externalIds,
        image: artists.imageUrl,
      })
      .from(artists)
      .where(
        and(
          inArray(
            artists.normalizedName,
            missing.map(([, a]) => normalizeName(a.name)),
          ),
          sql`coalesce(${deezerIdOf}, '') = ''`,
        ),
      );
    const free = new Map(byName.map((r) => [r.name, r]));
    for (const [deezerId, a] of missing) {
      const hit = free.get(normalizeName(a.name));
      if (!hit) continue;
      free.delete(hit.name);
      await db
        .update(artists)
        .set({
          externalIds: { ...(hit.ext ?? {}), deezer: deezerId },
          imageUrl: hit.image ?? deezerPicture(a.picture_xl),
        })
        .where(sql`${artists.id} = ${hit.id}`);
      ids.set(deezerId, hit.id);
    }
    missing = missing.filter(([id]) => !ids.has(id));
  }
  if (missing.length) {
    const bases = missing.map(([, a]) => slugify(a.name));
    const taken = new Set(
      (
        await db
          .select({ slug: artists.slug })
          .from(artists)
          .where(
            or(
              inArray(artists.slug, bases),
              inArray(sql`regexp_replace(${artists.slug}, '-[0-9]+$', '')`, bases),
            ),
          )
      ).map((r) => r.slug),
    );
    const rows = missing.map(([deezerId, a]) => {
      const slug = uniqueSlug(a.name, taken);
      const id = newId();
      ids.set(deezerId, id);
      return {
        id,
        slug,
        name: a.name.trim(),
        normalizedName: normalizeName(a.name),
        imageUrl: deezerPicture(a.picture_xl),
        externalIds: { deezer: deezerId },
      };
    });
    await chunked(rows, (part) => db.insert(artists).values(part));
  }
  return { ids, created: missing.length };
}

const cleanDate = (d: string | undefined) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d > "1000" ? d : null);

export async function importBundles(
  db: Database,
  bundles: AlbumBundle[],
  genreCache: Map<string, string>,
): Promise<BulkResult> {
  const none = { releases: 0, tracks: 0, artists: 0, genreIds: [] };
  if (bundles.length === 0) return none;
  return db.transaction(async (tx) => {
    const deezerRelease = sql<string>`${releases.externalIds}->>'deezer'`;
    const known = new Set(
      (
        await tx
          .select({ id: deezerRelease })
          .from(releases)
          .where(
            inArray(
              deezerRelease,
              bundles.map((b) => String(b.album.id)),
            ),
          )
      ).map((r) => r.id),
    );
    const fresh = bundles.filter((b) => !known.has(String(b.album.id)) && b.tracks.length > 0);
    if (fresh.length === 0) return none;

    const mainOf = (a: DeezerAlbum): RawArtist[] => {
      const main = (a.contributors ?? []).filter((c) => !c.role || c.role === "Main").slice(0, 5);
      return main.length ? main : [a.artist];
    };
    const people = await resolveArtists(
      tx,
      fresh.flatMap((b) => [...mainOf(b.album), ...b.tracks.map((t) => t.artist)]),
    );
    const artistId = (a: RawArtist) => people.ids.get(String(a.id))!;

    const genreNames = [
      ...new Set(
        fresh
          .flatMap((b) => (b.album.genres?.data ?? []).map((g) => g.name))
          .filter((n) => n && n !== "Films/Games"),
      ),
    ];
    for (const name of genreNames)
      if (!genreCache.has(name)) {
        const [id] = await findOrCreateGenres(tx, [name]);
        if (id) genreCache.set(name, id);
      }

    const isrcs = [...new Set(fresh.flatMap((b) => b.tracks.flatMap((t) => t.isrc ?? [])))];
    const byIsrc = new Map<string, string>();
    for (let i = 0; i < isrcs.length; i += 1000)
      for (const r of await tx
        .select({ id: tracks.id, isrc: tracks.isrc })
        .from(tracks)
        .where(inArray(tracks.isrc, isrcs.slice(i, i + 1000))))
        byIsrc.set(r.isrc!, r.id);

    // Та сама пісня під іншим ISRC (сингл → альбом → перевидання): збіг виконавця, назви й тривалості.
    const byTitle = new Map<string, { id: string; ms: number }[]>();
    const titleKey = (artist: string, title: string) => `${artist}|${normalizeName(title)}`;
    const remember = (key: string, id: string, ms: number) =>
      byTitle.set(key, [...(byTitle.get(key) ?? []), { id, ms }]);
    const mainIds = [...new Set(fresh.flatMap((b) => b.tracks.map((t) => artistId(t.artist))))];
    for (const r of await tx
      .select({ id: tracks.id, title: tracks.title, ms: tracks.durationMs, artist: trackArtists.artistId })
      .from(trackArtists)
      .innerJoin(tracks, eq(tracks.id, trackArtists.trackId))
      .where(
        and(
          inArray(trackArtists.artistId, mainIds),
          eq(trackArtists.position, 0),
          eq(tracks.status, "published"),
          eq(tracks.source, "catalog"),
        ),
      ))
      remember(titleKey(r.artist, r.title), r.id, r.ms);
    const sameSong = (key: string, ms: number) =>
      byTitle.get(key)?.find((x) => !x.ms || Math.abs(x.ms - ms) <= 4000)?.id;

    const rows = {
      releases: [] as (typeof releases.$inferInsert)[],
      releaseArtists: [] as (typeof releaseArtists.$inferInsert)[],
      tracks: [] as (typeof tracks.$inferInsert)[],
      trackArtists: [] as (typeof trackArtists.$inferInsert)[],
      trackGenres: [] as (typeof trackGenres.$inferInsert)[],
      releaseTracks: [] as (typeof releaseTracks.$inferInsert)[],
    };
    const touched = new Set<string>();
    const usedGenres = new Set<string>();
    for (const { album, tracks: list } of fresh) {
      const releaseId = newId();
      const releaseDate = cleanDate(album.release_date);
      const credited = [...new Set(mainOf(album).map(artistId))];
      const genreIds = [
        ...new Set((album.genres?.data ?? []).flatMap((g) => genreCache.get(g.name) ?? [])),
      ].slice(0, 3);
      rows.releases.push({
        id: releaseId,
        title: album.title.trim(),
        type: deezerType(album.record_type, album.title),
        releaseDate,
        coverUrl: album.cover_xl ?? album.cover_big ?? null,
        label: album.label ?? null,
        upc: album.upc ?? null,
        externalIds: { deezer: String(album.id) },
      });
      for (const [position, id] of credited.entries()) {
        rows.releaseArtists.push({ releaseId, artistId: id, position });
        touched.add(id);
      }
      for (const g of genreIds) usedGenres.add(g);
      const onRelease = new Set<string>();
      for (const [i, t] of list.entries()) {
        const position = t.track_position ?? i + 1;
        const own = artistId(t.artist);
        const key = titleKey(own, t.title);
        let trackId = (t.isrc ? byIsrc.get(t.isrc) : undefined) ?? sameSong(key, t.duration * 1000);
        if (!trackId) {
          trackId = newId();
          if (t.isrc) byIsrc.set(t.isrc, trackId);
          rows.tracks.push({
            id: trackId,
            title: t.title.trim(),
            durationMs: t.duration * 1000,
            explicit: !!t.explicit_lyrics,
            isrc: t.isrc ?? null,
            releaseDate,
            primaryReleaseId: releaseId,
            trackNumber: position,
            discNumber: t.disk_number ?? 1,
            source: "catalog",
            status: "published",
            externalIds: { deezer: String(t.id) },
          });
          remember(key, trackId, t.duration * 1000);
          touched.add(own);
          for (const [n, id] of [own, ...credited.filter((c) => c !== own)].entries())
            rows.trackArtists.push({
              trackId,
              artistId: id,
              position: n,
              role: n === 0 ? "main" : "featured",
            });
          for (const [n, genreId] of genreIds.entries())
            rows.trackGenres.push({ trackId, genreId, position: n });
        }
        if (onRelease.has(trackId)) continue;
        onRelease.add(trackId);
        rows.releaseTracks.push({ releaseId, trackId, position, disc: t.disk_number ?? 1 });
      }
    }

    await chunked(rows.releases, (p) => tx.insert(releases).values(p));
    await chunked(rows.releaseArtists, (p) => tx.insert(releaseArtists).values(p));
    await chunked(rows.tracks, (p) => tx.insert(tracks).values(p));
    await chunked(rows.trackArtists, (p) => tx.insert(trackArtists).values(p));
    await chunked(rows.trackGenres, (p) => tx.insert(trackGenres).values(p));
    await chunked(rows.releaseTracks, (p) => tx.insert(releaseTracks).values(p).onConflictDoNothing());

    const releaseIds = rows.releases.map((r) => r.id!);
    await refreshCounts(tx, [...touched], [], releaseIds);
    await indexEntities(
      tx,
      "track",
      rows.tracks.map((t) => t.id!),
    );
    await indexEntities(tx, "artist", [...touched]);
    await indexEntities(tx, "release", releaseIds);
    return {
      releases: rows.releases.length,
      tracks: rows.tracks.length,
      artists: people.created,
      genreIds: [...usedGenres],
    };
  });
}
