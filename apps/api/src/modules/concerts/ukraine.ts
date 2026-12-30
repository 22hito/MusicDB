/**
 * Українські афіші, які дозволяють себе читати. Беремо лише факти (хто, де, коли, від скількох гривень) з розмітки
 * schema.org, яку сайти готують для пошуку, і ведемо людину на їхню сторінку квитків. Фото й описи не копіюємо.
 *
 * Називаємо себе, читаємо лише дозволене в robots.txt, не частіше сторінки на секунду. Афіша відповіла відмовою або
 * перевіркою «чи ви людина» — одразу зупиняємось: обходити перевірку не можна.
 */
import { isFestival, lineup } from "./match";
import { wait } from "./pace";
import { countryCode, ukrainianCity, worldCity, ZONE_COUNTRY } from "./places";

const AGENT = "NowlBot/1.0 (+https://nowl.pp.ua; nowl.support@gmail.com)";
/** Не частіше сторінки на секунду з одного сайту. */
export const pause = () => wait(1000);

/** Афіші, де про концерт написано лише на його сторінці. */
export type FeedName = "ticketsbox" | "gastroli" | "soldout" | "mticket";
/** Афіші, де все потрібне є вже в списку. */
export type ListName = "vechornytsi" | "numotamo" | "moemisto";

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
  /** false — усе продано. */
  tickets: boolean;
  festival: boolean;
  /** Хто виступає, якщо афіша називає це окремо від назви. */
  performers?: string[];
  /** Гастролі за кордоном: світове ім'я на афіші — сам артист, а не місцевий триб'ют. */
  touring?: boolean;
  /** Списки імен з опису фестивалю: часто учасників названо лише там. */
  lineup?: string[][];
};

async function page(url: string, headers: Record<string, string> = {}): Promise<string> {
  const res = await fetch(url, {
    headers: { "user-agent": AGENT, "accept-language": "uk", ...headers },
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}`);
  return res.text();
}

const found = (html: string, re: RegExp) => [...new Set([...html.matchAll(re)].map((m) => m[1]!))];

/** Адреси сторінок подій кожної афіші. */
export const FEEDS: Record<FeedName, () => Promise<string[]>> = {
  ticketsbox: async () => {
    const urls = new Set<string>();
    for (let n = 1; n <= 8; n++) {
      if (n > 1) await pause();
      const before = urls.size;
      const html = await page(`https://ticketsbox.com/concert/${n > 1 ? `?page=${n}` : ""}`);
      for (const ld of markup(html))
        for (const item of ld.mainEntity?.itemListElement ?? [])
          if (item.url?.includes("ticketsbox.com/event/")) urls.add(item.url);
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
  /** Тури українських артистів Європою. Адреса — /uk/місто/назва-номер.html. */
  mticket: async () =>
    found(
      await page("https://mticket.eu/uk/sitemap.xml"),
      /<loc>\s*(https:\/\/[a-z.]*mticket\.[a-z.]+\/uk\/(?!pages\/)[a-z-]+\/[^/<\s]+-\d+\.html)\s*<\/loc>/g,
    ),
};

type Ld = {
  "@type"?: string | string[];
  "@graph"?: Ld[];
  name?: string;
  url?: string;
  description?: string;
  startDate?: string;
  eventStatus?: string;
  /** mticket нумерує кількох: { "152": { name }, "239": { name } }. */
  performer?: Performer | Performer[] | Record<string, Performer>;
  mainEntity?: { itemListElement?: { url?: string; item?: Ld }[] };
  location?: {
    name?: string;
    address?: string | { addressLocality?: string; addressCountry?: string | { name?: string } };
  };
  offers?: Offer | Offer[];
};
type Performer = { name?: string };
type Offer = {
  price?: number | string;
  lowPrice?: number | string;
  priceCurrency?: string;
  availability?: string;
};

const ENTITIES: Record<string, string> = {
  amp: "&",
  quot: '"',
  "#34": '"',
  apos: "'",
  "#39": "'",
  "#039": "'",
  nbsp: " ",
  rsquo: "’",
  lsquo: "‘",
  laquo: "«",
  raquo: "»",
  ldquo: "“",
  rdquo: "”",
  mdash: "—",
  ndash: "–",
  hellip: "…",
};
const decode = (s: string) => s.replace(/&(#?\w+);/g, (m, k: string) => ENTITIES[k] ?? m);
const clean = (s: string) => decode(s).replace(/[﻿​]/g, "").replace(/[`´]/g, "’").replace(/\s+/g, " ").trim();

const performersOf = (ld: Ld) =>
  [ld.performer ?? []]
    .flat()
    .flatMap((p) =>
      typeof p.name === "string" ? [p as Performer] : Object.values(p as Record<string, Performer>),
    )
    .flatMap((p) => (typeof p?.name === "string" ? [clean(p.name)] : []));

const NOT_MUSIC =
  /вистав|театр|theat(?:re|er)|комеді|цирк|стендап|stand[- ]?up|казк|ялинк|лекці|екскурс|для дітей|дитяч|музей|ковзанк|мюзикл|балет|льодов|імпровізаці/iu;
const MUSIC =
  /концерт|concert|(?<!\p{L})tour(?!\p{L})|гурт|пісн|співа|альбом|музик|оркестр|симфон|джаз|jazz|при свічках|live|тур(?![\p{L}])|фестивал/iu;

/** Уся розмітка schema.org сторінки. */
function markup(html: string): Ld[] {
  return [...html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)].flatMap((m) => {
    try {
      const root = JSON.parse(m[1]!) as Ld;
      return root["@graph"] ?? [root].flat();
    } catch {
      return [];
    }
  });
}

const typeOf = (ld: Ld) => [ld["@type"]].flat().join(" ");
const isEvent = (ld: Ld) => /Event\b|Festival/.test(typeOf(ld)) && !/EventSeries/.test(typeOf(ld));

/** Подія з розмітки; null — скасовано, немає місця чи дати. Місто можна назвати самим, коли афіша міська. */
function eventOf(ld: Ld, town?: string): FeedEvent | null {
  const when = ld.startDate?.match(/^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}))?/);
  const address = typeof ld.location?.address === "object" ? ld.location.address : undefined;
  const place = town ?? address?.addressLocality;
  if (!ld.name || !when || !place || /Cancelled|Postponed/.test(ld.eventStatus ?? "")) return null;
  const title = clean(ld.name).slice(0, 200);
  const about = `${title} ${ld.description ?? ""}`;
  const land = address?.addressCountry;
  const festival = isFestival(title) || /Festival/.test(typeOf(ld));
  const offers = [ld.offers ?? []].flat();
  const gone = offers.length > 0 && offers.every((o) => /SoldOut|OutOfStock/.test(o.availability ?? ""));
  const prices = gone ? [] : offers.map((o) => Number(o.lowPrice ?? o.price)).filter((p) => p > 0);
  return {
    title,
    music:
      !NOT_MUSIC.test(title) &&
      (/MusicEvent|Festival/.test(typeOf(ld)) || (MUSIC.test(about) && !NOT_MUSIC.test(about))),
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
    tickets: !gone,
    festival,
    ...(ld.performer ? { performers: performersOf(ld) } : {}),
    ...(festival && ld.description ? { lineup: lineup(decode(ld.description)) } : {}),
  };
}

/** Подія зі сторінки афіші; null — це не майбутня подія. */
export function parseEvent(html: string): FeedEvent | null {
  const ld = markup(html).find(isEvent);
  return ld ? eventOf(ld) : null;
}

const capitals = (slug: string) => slug.replace(/(?<![a-z])(?!am-|an-|der-)[a-z]/g, (c) => c.toUpperCase());

/** mticket пише міста й країни будь-якою мовою, тож місто беремо з адреси, а «концерти» — з рубрики сторінки. */
export function parseMticket(html: string, url: string): FeedEvent | null {
  const event = parseEvent(html);
  const slug = url.match(/\/uk\/([a-z-]+)\//)?.[1];
  if (!event || !slug) return null;
  const section = /"name":\s*"(?:КОНЦЕРТИ|ФЕСТИВАЛІ|Концерти|Фестивалі)"/.test(html);
  const place = worldCity(capitals(slug).replace(/-/g, " "));
  return {
    ...event,
    ...place,
    touring: event.country !== "UA",
    // «Monatik Europe Tour 2027. Berlin», «Black Veil Brides | Riga», «Manowar (Budapest)» — місто вже є окремо.
    title: event.title.replace(/\s*[.,|/\\(]\s*[\p{L} -]+\)?$/u, (tail) =>
      [place.city, place.cityEn].some((c) => tail.toLowerCase().includes(c.toLowerCase())) ? "" : tail,
    ),
    music: section && !NOT_MUSIC.test(event.title),
  };
}

export const readEvent = async (url: string) => {
  const html = await page(url);
  return /^https:\/\/[a-z.]*mticket\./.test(url) ? parseMticket(html, url) : parseEvent(html);
};

/** Міста moemisto.ua: код в адресі, назва і «у Києві», яким вони закінчують назви. */
const TOWNS = [
  ["kiev", "Київ", "Києві"],
  ["lviv", "Львів", "Львові"],
  ["od", "Одеса", "Одесі"],
  ["vn", "Вінниця", "Вінниці"],
  ["zt", "Житомир", "Житомирі"],
  ["te", "Тернопіль", "Тернополі"],
  ["km", "Хмельницький", "Хмельницькому"],
  ["kr", "Кропивницький", "Кропивницькому"],
  ["rv", "Рівне", "Рівному"],
] as const;
const MONTH = "січня|лютого|березня|квітня|травня|червня|липня|серпня|вересня|жовтня|листопада|грудня";

const GIG_TITLE =
  /концерт|гурт|пісн|альбом|музик|оркестр|симфон|орган(?!із)|джаз|jazz|(?<!\p{L})хор(?!\p{L})|при свічках|фестивал|коляд|триб.{0,2}ют/iu;
const GIG_ABOUT = /концерт|пісн|співа[кч]|музикант|альбом|вокал/iu;
const SHOW =
  /вистав|комеді|цирк|стендап|stand[- ]?up|гумор|комік|еротич|поетичн|мюзикл|балет|льодов|імпровізаці|казк/iu;
/** Концерт — так каже назва, або опис, де немає ні вистави, ні гумору. */
const isGig = (title: string, about: string) =>
  !NOT_MUSIC.test(title) &&
  !SHOW.test(title) &&
  (GIG_TITLE.test(title) || (GIG_ABOUT.test(about) && !SHOW.test(about)));

/** «ТІК 5 січня у Вінниці» → «ТІК», «Phil It - Концерт у Києві» → «Phil It». */
export const localTitle = (title: string, inTown: string) =>
  title
    .replace(new RegExp(`\\s+(?:[ув]|для)\\s+${inTown}(?![\\p{L}]).*$`, "iu"), "")
    .replace(new RegExp(`\\s+\\d{1,2}\\s+(?:${MONTH})$`, "iu"), "")
    .replace(/\s+(?:[-–—]\s+концерт|з\s+концертом)$/iu, "")
    .trim() || title;

type VechornytsiFeed = {
  events: {
    title: { uk: string | null; en: string | null };
    startsAt: string;
    timezone: string;
    venue: { name: string | null; city: string; cityEn: string | null };
    artists: { name: string }[];
    priceFrom: { amount: number; currency: string } | null;
    soldOut: boolean;
    badges: { slug: string }[];
    urls: { page: string };
  }[];
};

/** Дві-три сторінки на місто й два десятки на країну; більше — вже схоже на безкінечний список. */
const MAX_PAGES = 60;

/** Списки, з яких події беремо цілком: адреса сторінки квитків → подія (null — скасовано). */
export const LISTS: Record<ListName, () => Promise<Map<string, FeedEvent | null>>> = {
  /** Стрічка, яку «Вечорниці» самі відкрили для інших сайтів: артисти названі окремо, час — за Гринвічем. */
  vechornytsi: async () => {
    const feed = JSON.parse(await page("https://vechornytsi.org/api/feed/events")) as VechornytsiFeed;
    return new Map(
      feed.events.map((e): [string, FeedEvent] => {
        const title = clean((e.title.uk ?? e.title.en ?? "").split(" | ")[0]!).slice(0, 200);
        const [day, time] = new Date(e.startsAt).toLocaleString("sv-SE", { timeZone: e.timezone }).split(" ");
        const country = ZONE_COUNTRY[e.timezone] ?? null;
        const abroad = worldCity(e.venue.cityEn ?? e.venue.city);
        const standup = e.badges.some((b) => b.slug === "standup") || NOT_MUSIC.test(title);
        return [
          e.urls.page,
          {
            title,
            performers: e.artists.map((a) => a.name),
            music: !standup && (e.artists.length > 0 || MUSIC.test(title)),
            day: day!,
            time: time!.slice(0, 5),
            ...(country === "UA"
              ? ukrainianCity(e.venue.city)
              : { cityEn: abroad.cityEn, city: abroad.city === abroad.cityEn ? e.venue.city : abroad.city }),
            country,
            venue: e.venue.name ? clean(e.venue.name).slice(0, 160) : null,
            price: e.priceFrom && !e.soldOut ? Math.round(e.priceFrom.amount / 100) : null,
            currency: e.priceFrom && !e.soldOut ? e.priceFrom.currency : null,
            tickets: !e.soldOut,
            festival: isFestival(title),
          },
        ];
      }),
    );
  },
  /** Каталог концертів усієї країни, двадцять на сторінку. */
  numotamo: async () => {
    const out = new Map<string, FeedEvent | null>();
    for (const section of ["concerts", "festivals"])
      for (let n = 1; n <= MAX_PAGES; n++) {
        if (out.size) await pause();
        const before = out.size;
        const html = await page(
          `https://numotamo.com/uk/catalog/all-cities/${section}${n > 1 ? `?page=${n}` : ""}`,
        );
        for (const { item } of markup(html).flatMap((ld) => ld.mainEntity?.itemListElement ?? []))
          if (item?.url && isEvent(item)) out.set(item.url, eventOf(item));
        if (out.size === before) break;
      }
    return out;
  },
  /** Невеликі концерти дев'яти міст. У рубриці «Концерти» там і вистави з гумором, тож дивимося в назву й опис. */
  moemisto: async () => {
    const out = new Map<string, FeedEvent | null>();
    for (const [code, town, inTown] of TOWNS)
      for (let n = 1; n <= MAX_PAGES; n++) {
        if (out.size) await pause();
        const before = out.size;
        // Другу й дальші сторінки їхній сайт довантажує цим самим запитом.
        const html = await page(`https://moemisto.ua/${code}/kontserti?page=${n}`, {
          "x-requested-with": "XMLHttpRequest",
        });
        for (const ld of markup(html)) {
          if (!isEvent(ld) || !ld.url) continue;
          const event = eventOf(ld, town);
          out.set(
            ld.url,
            event && {
              ...event,
              title: localTitle(event.title, inTown),
              music: isGig(event.title, ld.description ?? ""),
              tickets: !!event.price,
            },
          );
        }
        if (out.size === before || !/js-container_more" data-href="[^"]/.test(html)) break;
      }
    return out;
  },
};
