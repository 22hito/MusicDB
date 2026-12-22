/**
 * Джерела нових релізів і анонсів — усі без ключів:
 * - Deezer — дискографія виконавця (новіші першими), трек-лист, обкладинка, лейбл, UPC, ISRC;
 * - Apple Music (iTunes Search API) — передзамовлення: альбоми з датою виходу в майбутньому;
 * - ListenBrainz «fresh releases» — щойно вийшле й майбутнє з MusicBrainz для всього світу.
 */
import { normalizeName, type ReleaseTypeValue } from "./text";

const TIMEOUT_MS = 8000;
const USER_AGENT = "NOwl/2.0 ( https://nowl.pp.ua )";

/**
 * Deezer дозволяє 50 запитів за 5 с з однієї адреси; перевищення повертає помилку замість даних, і виконавець
 * виглядав би як «без нових релізів». Тому запити до нього йдуть не частіше одного на 110 мс.
 */
const DEEZER_GAP_MS = 110;
let deezerSlot = 0;
async function pace(url: string) {
  if (!url.startsWith("https://api.deezer.com/")) return;
  const now = Date.now();
  const at = Math.max(now, deezerSlot);
  deezerSlot = at + DEEZER_GAP_MS;
  if (at > now) await new Promise((r) => setTimeout(r, at - now));
}

export async function getJson<T>(url: string): Promise<T | null> {
  try {
    await pace(url);
    const res = await fetch(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      // Без мови Deezer називає жанри мовою країни, де стоїть сервер.
      headers: { accept: "application/json", "accept-language": "en", "user-agent": USER_AGENT },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as T & { error?: unknown };
    // Deezer відповідає 200 з { error: … } на перевищення ліміту чи невідомий id.
    if (data && typeof data === "object" && "error" in data && data.error) return null;
    return data;
  } catch {
    return null;
  }
}

// ─── Deezer ───────────────────────────────────────────────────────────────

export type DeezerAlbumHit = {
  id: number;
  title: string;
  cover_xl?: string;
  cover_big?: string;
  release_date?: string;
  record_type?: string;
  explicit_lyrics?: boolean;
  fans?: number;
  artist?: { id: number; name: string };
};
export type DeezerAlbum = DeezerAlbumHit & {
  upc?: string;
  label?: string;
  nb_tracks?: number;
  genres?: { data: { name: string }[] };
  contributors?: { id: number; name: string; role?: string; picture_xl?: string }[];
  artist: { id: number; name: string; picture_xl?: string };
};
export type DeezerTrack = {
  id: number;
  title: string;
  isrc?: string;
  duration: number;
  track_position?: number;
  disk_number?: number;
  explicit_lyrics?: boolean;
  readable?: boolean;
  artist: { id: number; name: string };
  /** Уривок 30 с: підписане посилання, діє близько чверті години. */
  preview?: string;
  title_short?: string;
  album?: { cover_big?: string };
};
export type DeezerArtist = { id: number; name: string; nb_fan?: number; picture_xl?: string };

const isPlaceholderPicture = (url: string | undefined) =>
  !url || /\/images\/artist\/\/|d41d8cd98f00b204e9800998ecf8427e/.test(url);
export const deezerPicture = (url: string | undefined) => (isPlaceholderPicture(url) ? null : url!);

export const deezer = {
  /** Дискографія: Deezer віддає новіші релізи першими. */
  async artistAlbums(id: string | number, limit = 25): Promise<DeezerAlbumHit[]> {
    const res = await getJson<{ data?: DeezerAlbumHit[] }>(
      `https://api.deezer.com/artist/${id}/albums?limit=${limit}`,
    );
    return res?.data ?? [];
  },
  album: (id: string | number) => getJson<DeezerAlbum>(`https://api.deezer.com/album/${id}`),
  async albumTracks(id: string | number): Promise<DeezerTrack[]> {
    const res = await getJson<{ data?: DeezerTrack[] }>(
      `https://api.deezer.com/album/${id}/tracks?limit=200`,
    );
    return res?.data ?? [];
  },
  /** Схожі виконавці (для наповнення каталогу). */
  async related(id: string | number): Promise<DeezerArtist[]> {
    const res = await getJson<{ data?: DeezerArtist[] }>(
      `https://api.deezer.com/artist/${id}/related?limit=20`,
    );
    return res?.data ?? [];
  },
  track: (id: string | number) => getJson<DeezerTrack>(`https://api.deezer.com/track/${id}`),
  artist: (id: string | number) => getJson<DeezerArtist>(`https://api.deezer.com/artist/${id}`),
  /** Найпопулярніші альбоми зараз (світовий чарт Deezer). */
  async chartAlbums(limit = 50): Promise<DeezerAlbumHit[]> {
    const res = await getJson<{ data?: DeezerAlbumHit[] }>(
      `https://api.deezer.com/chart/0/albums?limit=${limit}`,
    );
    return res?.data ?? [];
  },
  async searchArtist(name: string): Promise<DeezerArtist[]> {
    const res = await getJson<{ data?: DeezerArtist[] }>(
      `https://api.deezer.com/search/artist?limit=10&q=${encodeURIComponent(name.slice(0, 100))}`,
    );
    return res?.data ?? [];
  },
  /** Альбом за виконавцем і назвою: точний збіг нормалізованих назв. */
  async findAlbum(artist: string, title: string): Promise<DeezerAlbumHit | null> {
    const queries = [`artist:"${artist}" album:"${title}"`, `${artist} ${title}`];
    const want = normalizeName(artist);
    const wantTitle = baseTitle(title);
    for (const q of queries) {
      const res = await getJson<{ data?: DeezerAlbumHit[] }>(
        `https://api.deezer.com/search/album?limit=25&q=${encodeURIComponent(q.slice(0, 200))}`,
      );
      const hit = (res?.data ?? []).find(
        (a) => baseTitle(a.title) === wantTitle && a.artist && normalizeName(a.artist.name) === want,
      );
      if (hit) return hit;
    }
    return null;
  },
};

export function deezerType(recordType: string | undefined, title = ""): ReleaseTypeValue {
  switch (recordType) {
    case "single":
      return "single";
    case "ep":
      return "ep";
    case "compile":
      return "compilation";
    default:
      return /\bEP\b/.test(title) ? "ep" : "album";
  }
}

// ─── Apple Music (iTunes Search API) ──────────────────────────────────────

export type ItunesCollection = {
  wrapperType?: string;
  artistId?: number;
  collectionId?: number;
  collectionName?: string;
  collectionViewUrl?: string;
  artistName?: string;
  artworkUrl100?: string;
  releaseDate?: string;
  trackCount?: number;
};

export const itunes = {
  /**
   * Останні альбоми кількох виконавців одним запитом (Apple дозволяє близько 20 запитів на хвилину);
   * передзамовлення мають дату в майбутньому. У відповіді за кожним виконавцем ідуть його альбоми.
   */
  async artistAlbums(artistIds: (string | number)[]): Promise<Map<string, ItunesCollection[]>> {
    const byArtist = new Map<string, ItunesCollection[]>();
    if (artistIds.length === 0) return byArtist;
    const res = await getJson<{ results?: ItunesCollection[] }>(
      `https://itunes.apple.com/lookup?id=${artistIds.join(",")}&entity=album&limit=25&sort=recent`,
    );
    let current = String(artistIds[0]);
    for (const r of res?.results ?? []) {
      if (r.wrapperType === "artist" && r.artistId) current = String(r.artistId);
      if (r.wrapperType !== "collection" || !r.collectionName) continue;
      const list = byArtist.get(current) ?? [];
      list.push(r);
      byArtist.set(current, list);
    }
    return byArtist;
  },
};

export function itunesType(name: string, trackCount = 0): ReleaseTypeValue {
  if (/ - Single$/i.test(name)) return "single";
  if (/ - EP$/i.test(name)) return "ep";
  return trackCount > 0 && trackCount <= 3 ? "single" : "album";
}

export const itunesCover = (url: string | undefined) => url?.replace(/\d+x\d+bb/, "600x600bb") ?? null;

// ─── ListenBrainz (MusicBrainz) ───────────────────────────────────────────

export type FreshRelease = {
  artist_credit_name: string;
  artist_mbids: string[];
  caa_id: number | null;
  caa_release_mbid: string | null;
  listen_count: number;
  release_date: string;
  release_group_mbid: string;
  release_group_primary_type: string | null;
  release_mbid: string;
  release_name: string;
};

export const listenbrainz = {
  /** Релізи навколо сьогоднішньої дати: past — уже вийшли, future — анонсовані. */
  async fresh(opts: { days: number; past: boolean; future: boolean }): Promise<FreshRelease[]> {
    const q = new URLSearchParams({
      days: String(Math.min(90, opts.days)),
      past: String(opts.past),
      future: String(opts.future),
      sort: "release_date",
    });
    const res = await getJson<{ payload?: { releases?: FreshRelease[] } }>(
      `https://api.listenbrainz.org/1/explore/fresh-releases/?${q}`,
    );
    return res?.payload?.releases ?? [];
  },
};

/** MBID «Various Artists» — збірки без виконавця на сайт не потрапляють. */
export const VARIOUS_ARTISTS_MBID = "89ad4ac3-39f7-470e-963a-56509c546377";

export const listenbrainzStats = {
  /** Найпрослуховуваніші виконавці ListenBrainz за місяць — фільтр популярності для світових новинок. */
  async topArtists(count = 1000): Promise<Set<string>> {
    const res = await getJson<{ payload?: { artists?: { artist_mbid?: string | null }[] } }>(
      `https://api.listenbrainz.org/1/stats/sitewide/artists?range=month&count=${count}`,
    );
    return new Set(
      (res?.payload?.artists ?? [])
        .map((a) => a.artist_mbid)
        .filter((m): m is string => !!m && m !== VARIOUS_ARTISTS_MBID),
    );
  },
};

export function mbType(primary: string | null): ReleaseTypeValue | null {
  switch ((primary ?? "").toLowerCase()) {
    case "album":
      return "album";
    case "single":
      return "single";
    case "ep":
      return "ep";
    default:
      // Broadcast, Other, null — трансляції й збірки на сайт не потрапляють.
      return null;
  }
}

export const caaCover = (r: Pick<FreshRelease, "caa_id" | "caa_release_mbid">) =>
  r.caa_id && r.caa_release_mbid
    ? `https://coverartarchive.org/release/${r.caa_release_mbid}/${r.caa_id}-500.jpg`
    : null;

/** Назва без « - Single», «(Deluxe)», «[Remastered]» — для порівняння між джерелами. */
export function baseTitle(title: string): string {
  return normalizeName(
    title
      .replace(/ - (Single|EP)$/i, "")
      .replace(/\s*[([](deluxe|expanded|remaster(ed)?|explicit|clean|bonus)[^)\]]*[)\]]/gi, ""),
  );
}
