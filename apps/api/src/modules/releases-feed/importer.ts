/**
 * Імпорт релізу з Deezer у каталог: виконавці (за id Deezer, інакше за назвою, інакше новий), реліз з
 * обкладинкою, лейблом і UPC, треки з ISRC і позиціями. Трек, що вже є (той самий ISRC), лише додається
 * до релізу. Відтворення — через YouTube, відео знаходиться під час першого прослуховування.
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
  trackArtists,
  trackGenres,
  tracks,
} from "@musicdb/db";
import { and, eq, sql } from "drizzle-orm";
import { isAudiobook } from "../catalog/genre-names";
import { findOrCreateGenres, refreshCounts, uniqueArtistSlug } from "../catalog/write";
import { type DeezerAlbum, type DeezerTrack, deezer, deezerPicture, deezerType } from "./sources";
import { dedupeKey } from "./text";
import { isInstrumentalTitle, vocalTracks } from "./vocals";

export type ImportedRelease = {
  releaseId: string;
  created: boolean;
  title: string;
  artist: string;
  artistIds: string[];
  releaseDate: string | null;
  tracks: number;
  artistsCreated: number;
  dedupeKey: string;
};

type DeezerArtistInput = { id: number; name: string; picture_xl?: string };

/** Виконавець каталогу для виконавця Deezer: id Deezer → нормалізована назва → новий запис. */
export async function resolveDeezerArtist(
  db: DbOrTx,
  a: DeezerArtistInput,
  extra: { musicbrainz?: string } = {},
): Promise<{ id: string; created: boolean }> {
  const deezerId = String(a.id);
  const [byId] = await db
    .select({ id: artists.id })
    .from(artists)
    .where(sql`${artists.externalIds}->>'deezer' = ${deezerId}`)
    .limit(1);
  if (byId) return { id: byId.id, created: false };
  const [byName] = await db
    .select({ id: artists.id, externalIds: artists.externalIds, imageUrl: artists.imageUrl })
    .from(artists)
    .where(
      and(
        eq(artists.normalizedName, normalizeName(a.name)),
        sql`coalesce(${artists.externalIds}->>'deezer', '') = ''`,
      ),
    )
    .limit(1);
  if (byName) {
    await db
      .update(artists)
      .set({
        externalIds: { ...(byName.externalIds ?? {}), deezer: deezerId, ...extra },
        imageUrl: byName.imageUrl ?? deezerPicture(a.picture_xl),
      })
      .where(eq(artists.id, byName.id));
    return { id: byName.id, created: false };
  }
  const [created] = await db
    .insert(artists)
    .values({
      id: newId(),
      name: a.name.trim(),
      normalizedName: normalizeName(a.name),
      slug: await uniqueArtistSlug(db, a.name),
      imageUrl: deezerPicture(a.picture_xl),
      externalIds: { deezer: deezerId, ...extra },
    })
    .returning({ id: artists.id });
  return { id: created!.id, created: true };
}

function mainArtists(album: DeezerAlbum): DeezerArtistInput[] {
  const main = (album.contributors ?? []).filter((c) => !c.role || c.role === "Main");
  return main.length ? main : [album.artist];
}

/** Треки альбому → каталог; трек з тим самим ISRC лише додається до релізу. */
async function insertTracks(
  tx: DbOrTx,
  r: {
    releaseId: string;
    releaseDate: string | null;
    credited: { id: string; name: string }[];
    genreIds: string[];
    list: DeezerTrack[];
  },
) {
  const trackIds: string[] = [];
  const touched = new Set<string>();
  let artistsCreated = 0;
  for (const [i, t] of r.list.entries()) {
    const position = t.track_position ?? i + 1;
    const disc = t.disk_number ?? 1;
    const [same] = t.isrc
      ? await tx.select({ id: tracks.id }).from(tracks).where(eq(tracks.isrc, t.isrc)).limit(1)
      : [];
    let trackId = same?.id;
    if (!trackId) {
      const [row] = await tx
        .insert(tracks)
        .values({
          title: t.title.trim(),
          durationMs: t.duration * 1000,
          explicit: !!t.explicit_lyrics,
          isrc: t.isrc ?? null,
          releaseDate: r.releaseDate,
          primaryReleaseId: r.releaseId,
          trackNumber: position,
          discNumber: disc,
          source: "catalog",
          status: "published",
          externalIds: { deezer: String(t.id) },
        })
        .returning({ id: tracks.id });
      trackId = row!.id;
      // Виконавець треку (якщо інший, ніж у релізу) — першим, решта виконавців релізу — після.
      const trackArtist = await resolveDeezerArtist(tx, t.artist);
      if (trackArtist.created) artistsCreated++;
      touched.add(trackArtist.id);
      const order = [trackArtist.id, ...r.credited.map((c) => c.id).filter((a) => a !== trackArtist.id)];
      await tx.insert(trackArtists).values(
        order.map((artistId, n) => ({
          trackId: trackId!,
          artistId,
          position: n,
          role: n === 0 ? ("main" as const) : ("featured" as const),
        })),
      );
      if (r.genreIds.length)
        await tx
          .insert(trackGenres)
          .values(r.genreIds.map((g, n) => ({ trackId: trackId!, genreId: g, position: n })));
      trackIds.push(trackId);
    }
    await tx
      .insert(releaseTracks)
      .values({ releaseId: r.releaseId, trackId, position, disc })
      .onConflictDoNothing();
  }
  return { trackIds, touched: [...touched], artistsCreated };
}

/**
 * Імпортує альбом Deezer. Якщо реліз уже є (той самий id Deezer або та сама назва в того ж виконавця з
 * треками) — нічого не створює й повертає наявний.
 */
export async function importDeezerAlbum(
  db: Database,
  albumId: string | number,
  prefetched?: { album?: DeezerAlbum | null; tracks?: DeezerTrack[] },
  opts: { refresh?: boolean } = {},
): Promise<ImportedRelease | null> {
  const id = String(albumId);
  const [existing] = await db
    .select({ id: releases.id, title: releases.title, releaseDate: releases.releaseDate })
    .from(releases)
    .where(sql`${releases.externalIds}->>'deezer' = ${id}`)
    .limit(1);
  if (existing) {
    // Передзамовлення на Deezer відкривається частинами: дописуємо треки, що з'явилися.
    let addedTracks = 0;
    if (opts.refresh) {
      const [{ n } = { n: 0 }] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(releaseTracks)
        .where(eq(releaseTracks.releaseId, existing.id));
      const list = (prefetched?.tracks ?? (await deezer.albumTracks(id))).filter(
        (t) => t.readable !== false && !isInstrumentalTitle(t.title),
      );
      if (list.length > n) {
        addedTracks = await db.transaction(async (tx) => {
          const owners = await tx
            .select({ id: artists.id, name: artists.name })
            .from(releaseArtists)
            .innerJoin(artists, eq(artists.id, releaseArtists.artistId))
            .where(eq(releaseArtists.releaseId, existing.id));
          const added = await insertTracks(tx, {
            releaseId: existing.id,
            releaseDate: existing.releaseDate,
            credited: owners,
            genreIds: [],
            list,
          });
          await refreshCounts(tx, [...owners.map((o) => o.id), ...added.touched], [], [existing.id]);
          if (added.trackIds.length) await indexEntities(tx, "track", added.trackIds);
          return added.trackIds.length;
        });
      }
    }
    const credit = await db
      .select({ id: artists.id, name: artists.name })
      .from(releaseArtists)
      .innerJoin(artists, eq(artists.id, releaseArtists.artistId))
      .where(eq(releaseArtists.releaseId, existing.id))
      .orderBy(releaseArtists.position);
    const artistName = credit.map((c) => c.name).join(", ");
    return {
      releaseId: existing.id,
      created: false,
      title: existing.title,
      artist: artistName,
      artistIds: credit.map((c) => c.id),
      releaseDate: existing.releaseDate,
      tracks: addedTracks,
      artistsCreated: 0,
      dedupeKey: dedupeKey(credit[0]?.name ?? "", existing.title),
    };
  }

  const album = prefetched?.album ?? (await deezer.album(id));
  if (!album?.title || isAudiobook((album.genres?.data ?? []).map((g) => g.name))) return null;
  const all = (prefetched?.tracks ?? (await deezer.albumTracks(id))).filter((t) => t.readable !== false);
  if (all.length === 0) return null;
  const list = await vocalTracks(db, album, all);
  if (list.length === 0) return null;

  return db.transaction(async (tx) => {
    let artistsCreated = 0;
    const credited: { id: string; name: string }[] = [];
    for (const a of mainArtists(album)) {
      const r = await resolveDeezerArtist(tx, a);
      if (r.created) artistsCreated++;
      if (!credited.some((c) => c.id === r.id)) credited.push({ id: r.id, name: a.name });
    }
    const main = credited[0]!;

    // Реліз з такою ж назвою в того ж виконавця (додали вручну чи з іншого джерела) — лише позначаємо id Deezer.
    const [sameTitle] = await tx
      .select({ id: releases.id, externalIds: releases.externalIds, trackCount: releases.trackCount })
      .from(releases)
      .innerJoin(releaseArtists, eq(releaseArtists.releaseId, releases.id))
      .where(
        and(
          eq(releaseArtists.artistId, main.id),
          sql`lower(${releases.title}) = ${album.title.trim().toLowerCase()}`,
        ),
      )
      .limit(1);
    if (sameTitle && sameTitle.trackCount > 0) {
      await tx
        .update(releases)
        .set({ externalIds: { ...(sameTitle.externalIds ?? {}), deezer: id } })
        .where(eq(releases.id, sameTitle.id));
      return {
        releaseId: sameTitle.id,
        created: false,
        title: album.title,
        artist: credited.map((c) => c.name).join(", "),
        artistIds: credited.map((c) => c.id),
        releaseDate: album.release_date ?? null,
        tracks: 0,
        artistsCreated,
        dedupeKey: dedupeKey(main.name, album.title),
      };
    }

    const releaseDate = album.release_date && album.release_date !== "0000-00-00" ? album.release_date : null;
    const [release] = await tx
      .insert(releases)
      .values({
        title: album.title.trim(),
        type: deezerType(album.record_type, album.title),
        releaseDate,
        coverUrl: album.cover_xl ?? album.cover_big ?? null,
        label: album.label ?? null,
        upc: album.upc ?? null,
        externalIds: { deezer: id },
      })
      .returning({ id: releases.id });
    const releaseId = release!.id;
    await tx
      .insert(releaseArtists)
      .values(credited.map((a, i) => ({ releaseId, artistId: a.id, position: i })));

    const genreIds = await findOrCreateGenres(
      tx,
      (album.genres?.data ?? []).map((g) => g.name).filter(Boolean),
    );

    const added = await insertTracks(tx, { releaseId, releaseDate, credited, genreIds, list });
    artistsCreated += added.artistsCreated;
    const touchedArtists = new Set([...credited.map((c) => c.id), ...added.touched]);
    const trackIds = added.trackIds;
    await refreshCounts(tx, [...touchedArtists], genreIds, [releaseId]);
    if (trackIds.length) await indexEntities(tx, "track", trackIds);
    await indexEntities(tx, "artist", [...touchedArtists]);
    await indexEntities(tx, "release", [releaseId]);

    return {
      releaseId,
      created: true,
      title: album.title,
      artist: credited.map((c) => c.name).join(", "),
      artistIds: credited.map((c) => c.id),
      releaseDate,
      tracks: trackIds.length,
      artistsCreated,
      dedupeKey: dedupeKey(main.name, album.title),
    };
  });
}
