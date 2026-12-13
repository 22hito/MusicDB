import "server-only";
import type { SitemapKind } from "@musicdb/contracts/client";
import { publicApi } from "./server";
import { absoluteUrl } from "./site";

/** Має збігатися з SITEMAP_CHUNK у контрактах: стільки адрес в одному файлі sitemap. */
export const CHUNK = 45_000;

export const KINDS: { kind: SitemapKind; path: (key: string) => string }[] = [
  { kind: "artists", path: (k) => `/artist/${k}` },
  { kind: "albums", path: (k) => `/album/${k}` },
  { kind: "tracks", path: (k) => `/track/${k}` },
  { kind: "playlists", path: (k) => `/playlist/${k}` },
  { kind: "genres", path: (k) => `/genre/${k}` },
];

/** Сторінки без параметрів, відкриті гостям. */
export const STATIC_PAGES = [
  "/",
  "/explore",
  "/top",
  "/catalog",
  "/artists",
  "/time-machine",
  "/wheel",
  "/battle",
  "/community",
  "/legal/terms",
  "/legal/privacy",
];

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function xml(body: string) {
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n${body}`, {
    headers: {
      "content-type": "application/xml; charset=utf-8",
      // CDN тримає годину й ще добу віддає застаріле, поки оновлює.
      "cache-control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}

export function urlset(entries: { loc: string; lastmod?: string | null }[]) {
  const urls = entries
    .map(
      (e) =>
        `<url><loc>${esc(e.loc)}</loc>${e.lastmod ? `<lastmod>${e.lastmod.slice(0, 10)}</lastmod>` : ""}</url>`,
    )
    .join("");
  return `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`;
}

export function sitemapIndex(locs: string[]) {
  const items = locs.map((l) => `<sitemap><loc>${esc(l)}</loc></sitemap>`).join("");
  return `<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${items}</sitemapindex>`;
}

/** Імена файлів: static, artists-0, tracks-0, tracks-1… */
export async function sitemapNames(): Promise<string[]> {
  const api = await publicApi();
  const names = ["static"];
  for (const { kind } of KINDS) {
    const { total } = await api.discover.sitemap({ params: { kind }, query: { limit: 1 } });
    const chunks = Math.max(1, Math.ceil(total / CHUNK));
    for (let i = 0; i < chunks; i++) names.push(`${kind}-${i}`);
  }
  return names;
}

export async function sitemapEntries(name: string) {
  if (name === "static") return STATIC_PAGES.map((p) => ({ loc: absoluteUrl(p) }));
  const m = /^([a-z]+)-(\d{1,4})$/.exec(name);
  const def = m && KINDS.find((k) => k.kind === m[1]);
  if (!m || !def) return null;
  const api = await publicApi();
  const { items } = await api.discover.sitemap({
    params: { kind: def.kind },
    query: { offset: Number(m[2]) * CHUNK, limit: CHUNK },
  });
  return items.map((i) => ({ loc: absoluteUrl(def.path(i.key)), lastmod: i.updatedAt }));
}
