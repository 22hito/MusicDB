/**
 * Адреси публічних сторінок для sitemap.xml. Лише те, що бачить гість: опубліковані пісні, виконавці й альбоми,
 * у яких є такі пісні, публічні плейлисти, жанри з піснями. Порядок стабільний (за id), тож сторінки
 * sitemap не «перемішуються» між запитами.
 */
import type { SitemapKind } from "@musicdb/contracts";
import {
  artists,
  type DbOrTx,
  genres,
  playlists,
  releases,
  releaseTracks,
  trackArtists,
  trackGenres,
  tracks,
} from "@musicdb/db";
import { and, asc, count, eq, type SQL, sql } from "drizzle-orm";
import { publishedTracks } from "../catalog/hydrate";

type Row = { key: string; updatedAt: Date | string | null };

const iso = (d: Date | string | null) => (d == null ? null : new Date(d).toISOString());

function filterFor(kind: SitemapKind): SQL | undefined {
  switch (kind) {
    case "tracks":
      return publishedTracks;
    case "artists":
      return sql`exists (select 1 from ${trackArtists} join ${tracks} on ${tracks.id} = ${trackArtists.trackId}
            where ${trackArtists.artistId} = ${artists.id} and ${tracks.status} = 'published')`;
    case "albums":
      return sql`exists (select 1 from ${releaseTracks} join ${tracks} on ${tracks.id} = ${releaseTracks.trackId}
            where ${releaseTracks.releaseId} = ${releases.id} and ${tracks.status} = 'published')`;
    case "playlists":
      return and(eq(playlists.visibility, "public"), sql`${playlists.trackCount} > 0`);
    case "genres":
      return sql`exists (select 1 from ${trackGenres} join ${tracks} on ${tracks.id} = ${trackGenres.trackId}
            where ${trackGenres.genreId} = ${genres.id} and ${tracks.status} = 'published')`;
  }
}

export async function sitemapEntries(
  db: DbOrTx,
  kind: SitemapKind,
  offset: number,
  limit: number,
): Promise<{ total: number; items: { key: string; updatedAt: string | null }[] }> {
  const where = filterFor(kind);
  let rows: Row[];
  let total: number;
  switch (kind) {
    case "tracks": {
      [{ n: total }] = (await db.select({ n: count() }).from(tracks).where(where)) as [{ n: number }];
      rows = await db
        .select({ key: tracks.id, updatedAt: tracks.updatedAt })
        .from(tracks)
        .where(where)
        .orderBy(asc(tracks.id))
        .offset(offset)
        .limit(limit);
      break;
    }
    case "artists": {
      [{ n: total }] = (await db.select({ n: count() }).from(artists).where(where)) as [{ n: number }];
      rows = await db
        .select({ key: artists.slug, updatedAt: artists.updatedAt })
        .from(artists)
        .where(where)
        .orderBy(asc(artists.id))
        .offset(offset)
        .limit(limit);
      break;
    }
    case "albums": {
      [{ n: total }] = (await db.select({ n: count() }).from(releases).where(where)) as [{ n: number }];
      rows = await db
        .select({ key: releases.id, updatedAt: releases.updatedAt })
        .from(releases)
        .where(where)
        .orderBy(asc(releases.id))
        .offset(offset)
        .limit(limit);
      break;
    }
    case "playlists": {
      [{ n: total }] = (await db.select({ n: count() }).from(playlists).where(where)) as [{ n: number }];
      rows = await db
        .select({ key: playlists.id, updatedAt: playlists.updatedAt })
        .from(playlists)
        .where(where)
        .orderBy(asc(playlists.id))
        .offset(offset)
        .limit(limit);
      break;
    }
    case "genres": {
      [{ n: total }] = (await db.select({ n: count() }).from(genres).where(where)) as [{ n: number }];
      rows = await db
        .select({ key: genres.slug, updatedAt: sql<null>`null` })
        .from(genres)
        .where(where)
        .orderBy(asc(genres.id))
        .offset(offset)
        .limit(limit);
      break;
    }
  }
  return { total: Number(total), items: rows.map((r) => ({ key: r.key, updatedAt: iso(r.updatedAt) })) };
}
