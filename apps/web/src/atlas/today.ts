/**
 * Жанр дня: щодня інший піджанр атласу, один для всіх. Рахує сервер — тоді браузер не вантажить заради одного
 * речення весь атлас; у застосунку, де сервера немає, — сам застосунок.
 */
import type { Locale } from "@musicdb/i18n/core";
import type { Example } from "./data";
import { atlasFor } from "./locale";

export type GenreOfDay = {
  /** Сторінка в атласі. */
  href: string;
  name: string;
  family: string;
  hue: number;
  era: string;
  origin: string;
  text: string;
  photo: { src: string; alt: string };
  song: Pick<Example, "artist" | "title" | "why"> | null;
};

const DAY = 86_400_000;

/** Крок без спільних дільників із довжиною списку: за коло кожен піджанр випадає рівно раз, сусідні дні — далекі. */
export function dayIndex(day: string, size: number): number {
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  let step = Math.max(1, Math.round(size * 0.413));
  while (gcd(step, size) !== 1) step++;
  return (((Math.floor(Date.parse(day) / DAY) * step) % size) + size) % size;
}

/** day — YYYY-MM-DD за Києвом. */
export function genreOfDay(day: string, locale: Locale): GenreOfDay {
  const { allSubgenres, photos } = atlasFor(locale);
  const s = allSubgenres[dayIndex(day, allSubgenres.length)]!;
  const { family } = s;
  const song = family.examples.find((e) => e.sub === s.slug) ?? null;
  const { src, alt } = photos[family.photos[0]];
  return {
    href: `/atlas/${family.slug}#${s.slug}`,
    name: s.name,
    family: family.name,
    hue: family.hue,
    // «2000-ні →» в атласі означає «і досі»; окремим рядком стрілка схожа на посилання.
    era: s.era.replace(/\s*→$/, ""),
    origin: s.origin,
    text: s.text,
    photo: { src, alt },
    song: song && { artist: song.artist, title: song.title, why: song.why },
  };
}
