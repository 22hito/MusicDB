/**
 * Перенесення плейлиста з іншого сервісу. YouTube, YouTube Music і Deezer читаємо за посиланням через їхні
 * офіційні API. Spotify чужим сайтам списків не віддає, тож звідти людина приносить файл або текст — їх розбирає
 * браузер (apps/web/src/lib/playlist-file.ts), а сюди приходять готові пари «виконавець — назва».
 */
import { endpoints, type ImportSong } from "@musicdb/contracts";
import { type Database, tracks } from "@musicdb/db";
import { sql } from "drizzle-orm";
import { implement } from "../../http/endpoint";
import { ApiError, badRequest } from "../../http/errors";
import type { PlaylistVideo } from "../../services/youtube";
import { loadTracks } from "../catalog/hydrate";
import { getJson } from "../releases-feed/sources";
import { matchSongs } from "./match";

const MAX = 500;

type Source = { kind: "youtube" | "deezer"; id: string } | { kind: "spotify" } | null;

export function parseLink(raw: string): Source {
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m|music|open)\./, "");
  if (host === "youtube.com" || host === "youtu.be") {
    const id = url.searchParams.get("list");
    return id && /^[\w-]{10,80}$/.test(id) ? { kind: "youtube", id } : null;
  }
  if (host === "deezer.com") {
    const id = /\/playlist\/(\d{1,15})/.exec(url.pathname)?.[1];
    return id ? { kind: "deezer", id } : null;
  }
  return /(^|\.)spotify\.(com|link)$/.test(url.hostname) ? { kind: "spotify" } : null;
}

/** «Artist - Topic» — офіційний автоканал: назва відео і є назвою пісні. Інакше виконавець стоїть у назві. */
export function videoToSong(v: PlaylistVideo): ImportSong {
  const topic = / - topic$/i.test(v.channel);
  const split = /^(.{1,120}?)\s+[-–—|]\s+(.+)$/.exec(v.title);
  if (topic || !split)
    return { artist: v.channel.replace(/ - topic$/i, "").replace(/VEVO$/, ""), title: v.title };
  return { artist: split[1]!, title: split[2]! };
}

/**
 * Відео з офіційних автоканалів запам'ятовуємо для пісень, у яких його ще немає: перше відтворення тоді не
 * забирає пошук із добової квоти, спільної для всіх.
 */
async function learnVideos(db: Database, videos: PlaylistVideo[]) {
  const official = videos.filter((v) => / - topic$/i.test(v.channel));
  if (!official.length) return;
  const ids = await matchSongs(db, official.map(videoToSong));
  const pairs = new Map(ids.flatMap((id, i) => (id ? [[id, official[i]!.id] as const] : [])));
  if (!pairs.size) return;
  await db.execute(sql`
    update ${tracks} t set youtube_video_id = v.video
    from (values ${sql.join(
      [...pairs].map(([id, video]) => sql`(${id}, ${video})`),
      sql`, `,
    )}) as v(id, video)
    where t.id = v.id and t.youtube_video_id is null`);
}

type DeezerList = {
  title?: string;
  tracks?: { data?: { title: string; artist: { name: string } }[] };
};

export const importRoutes = [
  implement(endpoints.imports.read, async ({ deps, body }) => {
    const source = parseLink(body.url);
    if (!source) throw badRequest("bad_link", "Це не посилання на плейлист YouTube, YouTube Music чи Deezer");
    if (source.kind === "spotify")
      throw badRequest(
        "spotify_link",
        "Spotify не віддає плейлисти іншим сайтам. Додайте файл або список пісень",
      );
    if (source.kind === "deezer") {
      const d = await getJson<DeezerList>(`https://api.deezer.com/playlist/${source.id}?limit=${MAX}`);
      const items = (d?.tracks?.data ?? []).map((t) => ({ artist: t.artist.name, title: t.title }));
      if (!items.length)
        throw new ApiError(404, "playlist_closed", "Плейлист порожній, приватний або видалений");
      return { title: d?.title ?? "Deezer", items: items.slice(0, MAX) };
    }
    const list = await deps.youtube.playlist(source.id, MAX);
    if (!list?.videos.length)
      throw new ApiError(404, "playlist_closed", "Плейлист порожній, приватний або видалений");
    await learnVideos(deps.db, list.videos).catch((err) => deps.log.warn({ err }, "learn videos failed"));
    return { title: list.title, items: list.videos.map(videoToSong) };
  }),

  implement(endpoints.imports.match, async ({ deps, body }) => {
    const ids = await matchSongs(deps.db, body.items);
    const byId = new Map(
      (
        await loadTracks(
          deps.db,
          ids.flatMap((id) => id ?? []),
        )
      ).map((t) => [t.id, t]),
    );
    return { items: ids.map((id) => (id && byId.get(id)) || null) };
  }),
];
