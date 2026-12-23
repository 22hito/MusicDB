/**
 * Уривки для «Жанру на слух» і лабораторії біту. Сайт не зберігає чужих записів: сервер лише просить у Deezer
 * свіже посилання на офіційний 30-секундний уривок (воно діє близько чверті години) і знаходить цю пісню в
 * каталозі, щоб її можна було послухати цілою. Список пісень закритий — packages/groove/src/ear.ts.
 */
import { endpoints } from "@musicdb/contracts";
import { artists, type Database, trackArtists, tracks } from "@musicdb/db";
import { EAR_SONG_IDS } from "@musicdb/groove";
import { and, eq, inArray, sql } from "drizzle-orm";
import { implement } from "../../http/endpoint";
import { memo } from "../../http/memo";
import { loadTracks } from "../catalog/hydrate";
import { type DeezerTrack, deezer } from "../releases-feed/sources";

/** Менше за строк життя підпису, щоб людина встигла дослухати пару. */
const TTL_MS = 5 * 60_000;

/** Пісня каталогу: той самий запис (ISRC), інакше та сама назва в того самого виконавця. */
export async function inCatalog(db: Database, t: DeezerTrack): Promise<string | null> {
  if (t.isrc) {
    const [hit] = await db
      .select({ id: tracks.id })
      .from(tracks)
      .where(and(eq(tracks.isrc, t.isrc), eq(tracks.status, "published")))
      .limit(1);
    if (hit) return hit.id;
  }
  const titles = [...new Set([t.title, t.title_short ?? t.title].map((s) => s.toLowerCase()))];
  const [hit] = await db
    .select({ id: tracks.id })
    .from(artists)
    .innerJoin(trackArtists, eq(trackArtists.artistId, artists.id))
    .innerJoin(tracks, eq(tracks.id, trackArtists.trackId))
    .where(
      and(
        sql`${artists.externalIds}->>'deezer' = ${String(t.artist.id)}`,
        inArray(sql`lower(${tracks.title})`, titles),
        eq(tracks.status, "published"),
      ),
    )
    .limit(1);
  return hit?.id ?? null;
}

export const labRoutes = [
  implement(endpoints.lab.excerpts, async ({ deps, query }) => {
    const ids = query.ids.filter((id) => EAR_SONG_IDS.has(id));
    const found = await Promise.all(
      ids.map((id) =>
        memo(`excerpt:${id}`, TTL_MS, async () => {
          const t = await deezer.track(id);
          // Порожню відповідь не запам'ятовуємо: Deezer міг лише перевантажитися.
          if (!t?.preview) throw new Error(`excerpt ${id}: немає уривка`);
          return {
            id,
            url: t.preview,
            coverUrl: t.album?.cover_big ?? null,
            trackId: await inCatalog(deps.db, t),
          };
        }).catch((err) => {
          deps.log.warn({ err }, "excerpt unavailable");
          return null;
        }),
      ),
    );
    const ok = found.filter((x) => x !== null);
    const list = await loadTracks(
      deps.db,
      ok.flatMap((x) => x.trackId ?? []),
    );
    const byId = new Map(list.map((t) => [t.id, t]));
    return {
      items: ok.map(({ trackId, ...x }) => ({ ...x, track: (trackId && byId.get(trackId)) || null })),
    };
  }),
];
