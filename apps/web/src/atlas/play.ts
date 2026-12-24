"use client";
import type { Genre, Track } from "@musicdb/contracts";
import { api } from "@/lib/api";
import { playerStore } from "@/player/store";
import type { Example, Family } from "./data";

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Шукає приклад у каталозі N'Owl: спершу точний збіг назви й виконавця, потім найближчий. */
export async function findExample(ex: Pick<Example, "artist" | "title">): Promise<Track | null> {
  const page = await api.tracks.browse({ query: { q: `${ex.artist} ${ex.title}`, limit: 10 } });
  const title = norm(ex.title);
  const artist = norm(ex.artist);
  const exact = page.items.find(
    (t) =>
      norm(t.title).startsWith(title) &&
      t.artists.some((a) => artist.includes(norm(a.name).split(" ")[0] ?? "")),
  );
  if (exact) return exact;
  const byTitle = page.items.find((t) => norm(t.title).includes(title));
  return byTitle ?? null;
}

/** Жанри каталогу, що належать родині (за ключовими словами в slug), — найбільші першими. */
export function familyGenres(family: { keywords: readonly string[] }, genres: Genre[]): Genre[] {
  return genres
    .filter((g) => family.keywords.some((k) => g.slug.includes(k) || g.name.toLowerCase().includes(k)))
    .sort((a, b) => b.trackCount - a.trackCount);
}

/** «Слухати родину»: випадкові пісні з кількох найбільших жанрів родини. */
export async function playFamily(family: Family, genres: Genre[]): Promise<boolean> {
  const pick = familyGenres(family, genres).slice(0, 4);
  if (pick.length === 0) return false;
  const seed = String(Date.now());
  const pages = await Promise.all(
    pick.map((g) => api.tracks.browse({ query: { genre: g.slug, sort: "random", seed, limit: 25 } })),
  );
  // Чергуємо жанри, щоб у черзі був увесь спектр родини, а не один піджанр.
  const lists = pages.map((p) => p.items as Track[]);
  const seen = new Set<string>();
  const out: Track[] = [];
  for (let i = 0; out.length < 80 && lists.some((l) => i < l.length); i++) {
    for (const l of lists) {
      const t = l[i];
      if (t && !seen.has(t.id)) {
        seen.add(t.id);
        out.push(t);
      }
    }
  }
  if (out.length === 0) return false;
  playerStore.getState().playContext(out, 0, { type: "genre", id: pick[0]?.id, name: family.name });
  return true;
}
