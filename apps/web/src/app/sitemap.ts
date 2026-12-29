import type { MetadataRoute } from "next";
import { families } from "@/atlas/data";
import { QUIZZES } from "@/lib/quiz";
import { serverApi } from "@/lib/server";
import { siteUrl } from "@/lib/site";

// Каталог поповнюється щодня — карту сайту складаємо на запит, а не під час збірки.
export const dynamic = "force-dynamic";

const MAX_PAGES = 20;

type Page<T> = { items: T[]; nextCursor: string | null };

/** Усі сторінки списку; якщо API не відповів — те, що встигли (карта сайту не має падати). */
async function all<T>(load: (cursor?: string) => Promise<Page<T>>): Promise<T[]> {
  const out: T[] = [];
  let cursor: string | undefined;
  try {
    for (let i = 0; i < MAX_PAGES; i++) {
      const page = await load(cursor);
      out.push(...page.items);
      if (!page.nextCursor) break;
      cursor = page.nextCursor;
    }
  } catch {
    /* віддаємо зібране */
  }
  return out;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const api = await serverApi();
  const [artists, releases, genres] = await Promise.all([
    all((cursor) => api.artists.list({ query: { limit: 100, ...(cursor ? { cursor } : {}) } })),
    all((cursor) => api.releases.newReleases({ query: { limit: 100, ...(cursor ? { cursor } : {}) } })),
    api.genres.list().then(
      (r) => r.items.filter((g) => g.trackCount > 0),
      () => [],
    ),
  ]);
  const page = (
    path: string,
    priority: number,
    changeFrequency: "daily" | "weekly" | "monthly" = "weekly",
  ) => ({
    url: `${siteUrl}${path}`,
    priority,
    changeFrequency,
  });
  return [
    page("/", 1, "daily"),
    page("/play", 0.9, "daily"),
    page("/afisha", 0.9, "daily"),
    page("/learn", 0.9, "daily"),
    page("/atlas", 0.9),
    page("/lab", 0.9),
    page("/lab/beat", 0.8),
    page("/releases", 0.8, "daily"),
    page("/releases/upcoming", 0.8, "daily"),
    page("/concerts", 0.9, "daily"),
    page("/releases/calendar", 0.6, "daily"),
    page("/daily", 0.8, "daily"),
    page("/daily/ua", 0.8, "daily"),
    page("/quiz", 0.8),
    ...QUIZZES.map((id) => page(`/quiz/${id}`, 0.6)),
    page("/battle", 0.6, "daily"),
    page("/battle/week", 0.7, "daily"),
    page("/import", 0.6, "monthly"),
    page("/wheel", 0.5),
    page("/about", 0.6, "monthly"),
    page("/top", 0.6, "daily"),
    page("/catalog", 0.6, "daily"),
    page("/artists", 0.6),
    page("/time-machine", 0.5),
    ...families.map((f) => page(`/atlas/${f.slug}`, 0.8, "monthly")),
    ...genres.map((g) => page(`/genre/${g.slug}`, 0.5)),
    ...artists.map((a) => page(`/artist/${a.slug}`, 0.6)),
    ...releases.map((r) => page(`/album/${r.id}`, 0.5, "monthly")),
  ];
}
