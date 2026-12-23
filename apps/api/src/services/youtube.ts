/**
 * Пошук відео YouTube для треку каталогу (офіційний YouTube Data API, ротація ключів при вичерпанні квоти).
 * Знайдений videoId кешується в tracks.youtube_video_id назавжди — повторних запитів немає.
 */
export interface YoutubeResolver {
  search(query: string, durationMs: number): Promise<string | null>;
  /** Публічний плейлист YouTube чи YouTube Music; null — недоступний. */
  playlist(id: string, max: number): Promise<{ title: string; videos: PlaylistVideo[] } | null>;
}

export type PlaylistVideo = { id: string; title: string; channel: string };

type SearchItem = { id: { videoId?: string }; snippet: { title: string; channelTitle: string } };

type PlaylistPage = {
  nextPageToken?: string;
  items?: {
    snippet: { title: string; videoOwnerChannelTitle?: string; resourceId?: { videoId?: string } };
  }[];
};

const BAD_WORDS =
  /\b(cover|karaoke|instrumental|reaction|live|slowed|sped up|nightcore|8d|remix|lyrics? video|tutorial|lesson)\b/i;

export class YoutubeDataApi implements YoutubeResolver {
  private keyIndex = 0;
  private exhaustedUntil = new Map<string, number>();

  constructor(private keys: string[]) {}

  async search(query: string, _durationMs: number): Promise<string | null> {
    for (let attempt = 0; attempt < this.keys.length; attempt++) {
      const key = this.nextKey();
      if (!key) return null;
      const url = new URL("https://www.googleapis.com/youtube/v3/search");
      url.search = new URLSearchParams({
        part: "snippet",
        type: "video",
        videoEmbeddable: "true",
        maxResults: "5",
        q: query,
        key,
      }).toString();
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (res.status === 403) {
        // Квота ключа вичерпана — до опівночі за тихоокеанським часом; беремо наступний ключ.
        this.exhaustedUntil.set(key, Date.now() + 6 * 3600_000);
        continue;
      }
      if (!res.ok) return null;
      const data = (await res.json()) as { items?: SearchItem[] };
      const items = (data.items ?? []).filter((i) => i.id.videoId);
      const preferred =
        items.find((i) => / - topic$/i.test(i.snippet.channelTitle)) ??
        items.find((i) => /official (audio|video|music video)/i.test(i.snippet.title)) ??
        items.find((i) => !BAD_WORDS.test(i.snippet.title)) ??
        items[0];
      return preferred?.id.videoId ?? null;
    }
    return null;
  }

  /** Читання списку коштує одиницю квоти на 50 відео — на відміну від пошуку, це дешево. */
  async playlist(id: string, max: number) {
    const list = await this.get<{ items?: { snippet: { title: string } }[] }>("playlists", { id });
    const title = list?.items?.[0]?.snippet.title;
    if (!title) return null;
    const videos: PlaylistVideo[] = [];
    let pageToken = "";
    do {
      const page = await this.get<PlaylistPage>("playlistItems", {
        playlistId: id,
        maxResults: "50",
        ...(pageToken ? { pageToken } : {}),
      });
      // У видалених і приватних відео немає каналу.
      for (const { snippet: s } of page?.items ?? [])
        if (s.videoOwnerChannelTitle && s.resourceId?.videoId)
          videos.push({ id: s.resourceId.videoId, title: s.title, channel: s.videoOwnerChannelTitle });
      pageToken = page?.nextPageToken ?? "";
    } while (pageToken && videos.length < max);
    return { title, videos: videos.slice(0, max) };
  }

  private async get<T>(resource: string, params: Record<string, string>): Promise<T | null> {
    // Ключ із вичерпаним пошуком списки ще читає: це окремий, набагато більший ліміт.
    for (const key of this.keys) {
      const url = new URL(`https://www.googleapis.com/youtube/v3/${resource}`);
      url.search = new URLSearchParams({ part: "snippet", ...params, key }).toString();
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (res.ok) return (await res.json()) as T;
      if (res.status !== 403) return null;
    }
    return null;
  }

  private nextKey(): string | null {
    const now = Date.now();
    for (let i = 0; i < this.keys.length; i++) {
      const key = this.keys[(this.keyIndex + i) % this.keys.length]!;
      if ((this.exhaustedUntil.get(key) ?? 0) < now) {
        this.keyIndex = (this.keyIndex + i + 1) % this.keys.length;
        return key;
      }
    }
    return null;
  }
}

export const noYoutube: YoutubeResolver = { search: async () => null, playlist: async () => null };
