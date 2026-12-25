/**
 * Українські афіші, які дозволяють себе читати: TicketsBox, Gastroli, SoldOut. Беремо лише факти (хто, де, коли,
 * від скількох гривень) з розмітки schema.org, яку сайти готують для пошуку, і ведемо людину на їхню сторінку
 * квитків. Фото й описи не копіюємо.
 *
 * Афіша, що відповідає перевіркою «чи ви людина», цим каже «ні» — таких тут немає, обходити перевірку не можна.
 */
import { countryCode, ukrainianCity } from "./places";

const AGENT = "NowlBot/1.0 (+https://nowl.pp.ua; nowl.support@gmail.com)";
/** Пауза між запитами до одного сайту. */
export const PAUSE_MS = 1000;

export type FeedName = "ticketsbox" | "gastroli" | "soldout";

export type FeedEvent = {
  title: string;
  /** Чи сайт сам каже, що це концерт (а не вистава чи ранок). */
  music: boolean;
  day: string;
  time: string | null;
  city: string;
  cityEn: string;
  country: string | null;
  venue: string | null;
  price: number | null;
  currency: string | null;
};

async function page(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { "user-agent": AGENT, "accept-language": "uk" },
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}`);
  return res.text();
}

const pause = () => new Promise((done) => setTimeout(done, PAUSE_MS));
const found = (html: string, re: RegExp) => [...new Set([...html.matchAll(re)].map((m) => m[1]!))];

/** Адреси сторінок подій кожної афіші. */
export const FEEDS: Record<FeedName, () => Promise<string[]>> = {
  ticketsbox: async () => {
    const urls = new Set<string>();
    for (let n = 1; n <= 8; n++) {
      if (n > 1) await pause();
      const before = urls.size;
      const html = await page(`https://ticketsbox.com/concert/${n > 1 ? `?page=${n}` : ""}`);
      for (const u of found(
        html,
        /data-favorite-url="(https:\/\/[a-z0-9-]+\.ticketsbox\.com\/event\/[^"?]+)"/g,
      ))
        urls.add(u);
      if (urls.size === before || !html.includes(`?page=${n + 1}`)) break;
    }
    return [...urls];
  },
  gastroli: async () =>
    found(
      await page("https://cdn.gastroli.ua/sitemap.xml"),
      /<loc>(https:\/\/gastroli\.ua\/events\/[^<]+)<\/loc>/g,
    ),
  soldout: async () =>
    found(
      await page("https://soldout.ua/sitemap/events.xml"),
      /<loc>\s*(https:\/\/soldout\.ua\/ua\/event\/[^<\s]+)\s*<\/loc>/g,
    ),
};

type Ld = {
  "@type"?: string | string[];
  "@graph"?: Ld[];
  name?: string;
  description?: string;
  startDate?: string;
  eventStatus?: string;
  location?: {
    name?: string;
    address?: { addressLocality?: string; addressCountry?: string | { name?: string } };
  };
  offers?: Offer | Offer[];
};
type Offer = { price?: number | string; lowPrice?: number | string; priceCurrency?: string };

const ENTITIES: Record<string, string> = {
  amp: "&",
  quot: '"',
  "#34": '"',
  apos: "'",
  "#39": "'",
  "#039": "'",
  nbsp: " ",
};
const clean = (s: string) =>
  s
    .replace(/&(#?\w+);/g, (m, k: string) => ENTITIES[k] ?? m)
    .replace(/[﻿​]/g, "")
    .replace(/[`´]/g, "’")
    .replace(/\s+/g, " ")
    .trim();

const NOT_MUSIC =
  /вистав|театр|комеді|цирк|стендап|stand ?up|казк|ялинк|лекці|екскурс|для дітей|дитяч|музей|ковзанк/iu;
const MUSIC = /концерт|гурт|пісн|співа|альбом|live|тур\b|фестивал/iu;

/** Подія зі сторінки афіші; null — це не майбутній концерт (вистава, скасовано, немає місця чи дати). */
export function parseEvent(html: string): FeedEvent | null {
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
    let root: Ld;
    try {
      root = JSON.parse(m[1]!) as Ld;
    } catch {
      continue;
    }
    for (const ld of root["@graph"] ?? [root]) {
      const type = [ld["@type"]].flat().join(" ");
      if (!/Event\b|Festival/.test(type) || /EventSeries/.test(type)) continue;
      const when = ld.startDate?.match(/^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}))?/);
      const place = ld.location?.address?.addressLocality;
      if (!ld.name || !when || !place || /Cancelled|Postponed/.test(ld.eventStatus ?? "")) return null;
      const title = clean(ld.name).slice(0, 200);
      const about = `${title} ${ld.description ?? ""}`;
      const land = ld.location?.address?.addressCountry;
      const offers = [ld.offers ?? []].flat();
      const prices = offers.map((o) => Number(o.lowPrice ?? o.price)).filter((p) => p > 0);
      return {
        title,
        music:
          !NOT_MUSIC.test(title) &&
          (/MusicEvent|Festival/.test(type) || (MUSIC.test(about) && !NOT_MUSIC.test(about))),
        day: when[1]!,
        time: when[2] && when[2] !== "00:00" ? when[2] : null,
        ...ukrainianCity(clean(place)),
        country: countryCode(typeof land === "string" ? land : land?.name) ?? "UA",
        venue:
          ld.location?.name && !/\bTBA\b|to be announced/i.test(ld.location.name)
            ? clean(ld.location.name).slice(0, 160)
            : null,
        price: prices.length ? Math.round(Math.min(...prices)) : null,
        currency: prices.length ? (offers[0]?.priceCurrency ?? "UAH") : null,
      };
    }
  }
  return null;
}

export const readEvent = async (url: string) => parseEvent(await page(url));
