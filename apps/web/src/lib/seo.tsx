/**
 * Структуровані дані schema.org (JSON-LD) для публічних сторінок: пошуковики показують пісні, альбоми й
 * виконавців як музику (розширені сніпети), а не як звичайні сторінки.
 */
import type { ArtistDetail, PlaylistDetail, ReleaseDetail, TrackDetail } from "@musicdb/contracts/client";
import { absoluteUrl } from "./site";

type Ld = Record<string, unknown>;

/** ISO 8601 тривалість: 249000 мс → PT4M9S. */
export const isoDuration = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `PT${Math.floor(s / 60)}M${s % 60}S`;
};

const byArtist = (artists: { name: string; slug: string }[]) =>
  artists.map((a) => ({ "@type": "MusicGroup", name: a.name, url: absoluteUrl(`/artist/${a.slug}`) }));

export function trackLd(t: TrackDetail): Ld {
  return {
    "@context": "https://schema.org",
    "@type": "MusicRecording",
    name: t.title,
    url: absoluteUrl(`/track/${t.id}`),
    duration: isoDuration(t.durationMs),
    byArtist: byArtist(t.artists),
    ...(t.releaseDate ? { datePublished: t.releaseDate } : {}),
    ...(t.genres.length ? { genre: t.genres.map((g) => g.name) } : {}),
    ...(t.release
      ? {
          inAlbum: {
            "@type": "MusicAlbum",
            name: t.release.title,
            url: absoluteUrl(`/album/${t.release.id}`),
          },
          ...(t.release.coverUrl ? { image: t.release.coverUrl } : {}),
        }
      : {}),
  };
}

const albumType: Record<string, string> = {
  album: "https://schema.org/AlbumRelease",
  single: "https://schema.org/SingleRelease",
  ep: "https://schema.org/EPRelease",
  compilation: "https://schema.org/CompilationAlbum",
};

export function releaseLd(r: ReleaseDetail): Ld {
  return {
    "@context": "https://schema.org",
    "@type": "MusicAlbum",
    name: r.title,
    url: absoluteUrl(`/album/${r.id}`),
    byArtist: byArtist(r.artists),
    numTracks: r.tracks.length,
    ...(albumType[r.type] ? { albumReleaseType: albumType[r.type] } : {}),
    ...(r.coverUrl ? { image: r.coverUrl } : {}),
    ...(r.releaseDate ? { datePublished: r.releaseDate } : {}),
    track: r.tracks.slice(0, 100).map((t, i) => ({
      "@type": "MusicRecording",
      position: i + 1,
      name: t.title,
      url: absoluteUrl(`/track/${t.id}`),
      duration: isoDuration(t.durationMs),
    })),
  };
}

export function artistLd(a: ArtistDetail): Ld {
  const bio = a.bio?.uk ?? a.bio?.en;
  return {
    "@context": "https://schema.org",
    "@type": "MusicGroup",
    name: a.name,
    url: absoluteUrl(`/artist/${a.slug}`),
    ...(a.imageUrl ? { image: a.imageUrl } : {}),
    ...(bio ? { description: bio.slice(0, 500) } : {}),
    ...(a.beginYear ? { foundingDate: String(a.beginYear) } : {}),
    ...(a.genres.length ? { genre: a.genres.map((g) => g.name) } : {}),
    ...(a.links.length ? { sameAs: a.links.map((l) => l.url).filter((u) => /^https?:\/\//.test(u)) } : {}),
    track: a.topTracks.slice(0, 10).map((t) => ({
      "@type": "MusicRecording",
      name: t.title,
      url: absoluteUrl(`/track/${t.id}`),
      duration: isoDuration(t.durationMs),
    })),
    album: a.releases.slice(0, 20).map((r) => ({
      "@type": "MusicAlbum",
      name: r.title,
      url: absoluteUrl(`/album/${r.id}`),
    })),
  };
}

export function playlistLd(p: PlaylistDetail): Ld {
  return {
    "@context": "https://schema.org",
    "@type": "MusicPlaylist",
    name: p.title,
    url: absoluteUrl(`/playlist/${p.id}`),
    numTracks: p.trackCount,
    ...(p.description ? { description: p.description } : {}),
    track: p.items.slice(0, 100).map((it) => ({
      "@type": "MusicRecording",
      name: it.track.title,
      url: absoluteUrl(`/track/${it.track.id}`),
    })),
  };
}

/** Безпечна вставка: `<` екрановано, тож рядок із даних не закриє тег script. */
export function JsonLd({ data }: { data: Ld }) {
  return (
    <script
      type="application/ld+json"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON з екранованим «<» — не може вийти за межі тегу
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
