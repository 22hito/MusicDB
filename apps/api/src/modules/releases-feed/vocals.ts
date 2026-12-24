/**
 * У каталозі — лише пісні з вокалом. Deezer не каже, чи є в треку голос, тож питаємо LRCLIB (відкрита база
 * текстів, позначає інструментали). Ліміт там — близько 90 запитів на хвилину з однієї адреси, тому спершу
 * дивимося на назву й на те, що вже знаємо про виконавця з каталогу, а до LRCLIB ідемо лише по решту.
 */
import { artists, type DbOrTx, normalizeName, trackArtists, tracks } from "@musicdb/db";
import { and, eq, sql } from "drizzle-orm";
import type { DeezerAlbum, DeezerTrack } from "./sources";
import { getJson } from "./sources";

/**
 * Назва сама каже, що голосу немає. Лише примітка в дужках, після тире чи в кінці: «Karaoke» Дрейка та «The
 * Instrumental» Лупе Фіаско — пісні зі словами, а «Piano Version» зазвичай зі співом.
 */
const NO_VOICE =
  /(?:[([]|\s[-–/]\s)[^()[\]]*(?:\binstrumentals?\b|\binstr\.|\bkaraoke\b|\bbacking track|\bdrumless\b|\bbeat tape\b|інструментал|(?<!\p{L})(?:минус(?:овка)?|мінус(?:івка)?)(?!\p{L}))|(?<!^the)\s(?:instrumentals?|karaoke version)$|інструментал\p{L}*$/iu;
export const isInstrumentalTitle = (title: string) => NO_VOICE.test(title);

/** Жанри, де музика без слів — звична річ: тут мовчання LRCLIB означає «не беремо». */
const QUIET_GENRES =
  /classical|baroque|jazz|soundtrack|film|ambient|new age|chill|lounge|techno|trance|instrumental|score|games/i;
const quiet = (album: DeezerAlbum) => (album.genres?.data ?? []).some((g) => QUIET_GENRES.test(g.name));

type Row = {
  artistName: string;
  trackName: string;
  duration: number;
  instrumental: boolean;
  hasPlainLyrics: boolean;
  hasSyncedLyrics: boolean;
};
const sung = (r: Row) => r.hasPlainLyrics || r.hasSyncedLyrics;

async function search(q: string): Promise<Row[] | null> {
  return getJson<Row[]>(`https://lrclib.net/api/v2/search?q=${encodeURIComponent(q.slice(0, 200))}`);
}

/** «Song (feat. X) [2011 Remaster]» і «Song - Radio Edit» — та сама пісня. */
export const songKey = (title: string) =>
  normalizeName(title.replace(/\s*[([][^)\]]*[)\]]/g, "").replace(/\s+-\s+.*$/, "")) || normalizeName(title);

/**
 * Частка пісень зі словами серед того, що LRCLIB знає про виконавця; null — не знає його зовсім,
 * undefined — не відповів (ліміт чи збій), тож висновків не робимо.
 */
export async function vocalShare(artist: string): Promise<number | null | undefined> {
  const want = normalizeName(artist);
  const rows = await search(artist);
  if (!rows) return undefined;
  const mine = rows.filter((r) => {
    const name = normalizeName(r.artistName ?? "");
    return name === want || name.startsWith(`${want} `) || name.startsWith(`${want},`);
  });
  const known = mine.filter((r) => sung(r) || r.instrumental);
  return known.length ? known.filter(sung).length / known.length : null;
}

/** Від такої частки виконавець «співає», і кожен альбом окремо не перевіряємо. */
export const SINGS = 0.9;
/** Нижче — музика без слів, виконавця пропускаємо. */
export const SILENT = 0.4;

/** Прибирає з альбому треки, які LRCLIB знає як інструментали. */
export async function dropInstrumentals(album: DeezerAlbum, list: DeezerTrack[]): Promise<DeezerTrack[]> {
  const named = list.filter((t) => !isInstrumentalTitle(t.title));
  if (named.length === 0) return [];
  const rows = await search(`${album.artist.name} ${album.title.replace(/\s*[([][^)\]]*[)\]]/g, "")}`);
  const voice = new Map<string, boolean>();
  for (const r of rows ?? []) {
    const key = songKey(r.trackName ?? "");
    if (sung(r)) voice.set(key, true);
    else if (r.instrumental && !voice.has(key)) voice.set(key, false);
  }
  return named.filter((t) => voice.get(songKey(t.title)) !== false);
}

/** Що каталог уже знає про виконавця: скільки його пісень показано, а скільки приховано як інструментали. */
async function shareInCatalog(db: DbOrTx, deezerId: number): Promise<number | null> {
  const [row] = await db
    .select({
      shown: sql<number>`count(*) filter (where ${tracks.status} = 'published')::int`,
      all: sql<number>`count(*)::int`,
    })
    .from(artists)
    .innerJoin(trackArtists, and(eq(trackArtists.artistId, artists.id), eq(trackArtists.position, 0)))
    .innerJoin(tracks, eq(tracks.id, trackArtists.trackId))
    .where(and(sql`${artists.externalIds}->>'deezer' = ${String(deezerId)}`, eq(tracks.source, "catalog")));
  return row && row.all >= 5 ? row.shown / row.all : null;
}

/**
 * Треки нового релізу, у яких є голос. Для свіжих пісень текстів у LRCLIB ще немає, тож головне — виконавець:
 * хто досі співав, той співає й далі. Невідомого беремо, якщо жанр не з тих, де музика зазвичай без слів.
 */
export async function vocalTracks(
  db: DbOrTx,
  album: DeezerAlbum,
  list: DeezerTrack[],
): Promise<DeezerTrack[]> {
  const named = list.filter((t) => !isInstrumentalTitle(t.title));
  if (named.length === 0 || isInstrumentalTitle(album.title)) return [];
  const share = (await shareInCatalog(db, album.artist.id)) ?? (await vocalShare(album.artist.name));
  if (share == null) return quiet(album) ? [] : named;
  if (share < SILENT) return [];
  return share >= SINGS ? named : dropInstrumentals(album, named);
}
