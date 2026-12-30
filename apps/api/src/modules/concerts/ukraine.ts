/**
 * Українські афіші, які дозволяють себе читати. Беремо всі факти — хто, де, усі дні й сеанси, кожен вид квитка з ціною
 * від і до, коли відчиняють двері, — і ведемо людину на їхню сторінку квитків. Основа — розмітка schema.org, яку сайти
 * готують для пошуку, але там буває лише перший сеанс, тож решту дочитуємо зі сторінки. Фото й описи не копіюємо.
 *
 * Називаємо себе, читаємо лише дозволене в robots.txt, не частіше сторінки на секунду. Афіша відповіла відмовою або
 * перевіркою «чи ви людина» — одразу зупиняємось: обходити перевірку не можна.
 */
import type { ConcertOption } from "@musicdb/db";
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
  /** Найдешевший і найдорожчий квиток з усіх варіантів. */
  price?: number | null;
  priceMax?: number | null;
  currency?: string | null;
  /** false — усе продано. */
  tickets?: boolean;
  /** Останній день, коли відчиняють двері й адреса; undefined — афіша про це не каже. */
  until?: string | null;
  doors?: string | null;
  address?: string | null;
  /** Усі сеанси й види квитків, якщо їх більше одного. */
  options?: ConcertOption[] | null;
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
  endDate?: string;
  doorTime?: string;
  eventStatus?: string;
  /** mticket нумерує кількох: { "152": { name }, "239": { name } }. */
  performer?: Performer | Performer[] | Record<string, Performer>;
  mainEntity?: { itemListElement?: { url?: string; item?: Ld }[] };
  location?: {
    name?: string;
    address?:
      | string
      | { addressLocality?: string; streetAddress?: string; addressCountry?: string | { name?: string } };
  };
  offers?: Offer | Offer[];
};
type Performer = { name?: string };
type Offer = {
  price?: number | string;
  lowPrice?: number | string;
  highPrice?: number | string;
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

const day = (iso?: string) => iso?.match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? null;
const hour = (iso?: string) => iso?.match(/T(\d{2}:\d{2})/)?.[1] ?? null;

/** Останній день події. Концерт, що закінчується по опівночі, — це ще не два дні. */
const lastDay = (ld: Ld) => {
  const [from, to] = [day(ld.startDate), day(ld.endDate)];
  return from && to && to > from && (hour(ld.endDate) ?? "00:00") > "06:00" ? to : null;
};

/** «899-1599», «177,00-366,50», «1 200 ₴ – 1 700», «250» → найменша й найбільша ціна. */
export function priceRange(text: string): { price: number | null; priceMax: number | null } {
  const all = [...text.matchAll(/\d{1,3}(?:[\s\u00a0\u202f]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?/g)]
    .map((m) => Math.round(Number(m[0].replace(/\s/g, "").replace(",", "."))))
    .filter((n) => n > 0);
  if (!all.length) return { price: null, priceMax: null };
  const [low, high] = [Math.min(...all), Math.max(...all)];
  return { price: low, priceMax: high > low ? high : null };
}

/**
 * Подія з кількома сеансами чи видами квитків: дні, час і ціни рахуємо з усіх, а не з першого. Минулі сеанси відкидаємо;
 * null — минули всі.
 */
export function settle<T extends Pick<FeedEvent, "day" | "time" | "price" | "tickets" | "options">>(
  event: T,
  today: string,
): T | null {
  const last = (o: ConcertOption) => o.until ?? o.day;
  const options = (event.options ?? [])
    .filter((o) => last(o) >= today)
    .sort((a, b) => a.day.localeCompare(b.day) || last(b).localeCompare(last(a)));
  if (!event.options?.length) return event;
  const first = options[0];
  if (!first) return null;
  const open = options.filter((o) => o.tickets);
  const prices = open.flatMap((o) => [o.price ?? [], o.priceMax ?? []].flat());
  const until = options.reduce((max, o) => (last(o) > max ? last(o) : max), first.day);
  return {
    ...event,
    day: first.day,
    time: first.time,
    doors: first.doors,
    until: until > first.day ? until : null,
    price: prices.length ? Math.min(...prices) : null,
    priceMax: new Set(prices).size > 1 ? Math.max(...prices) : null,
    tickets: open.length > 0,
    options: options.length > 1 ? options : null,
  };
}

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
  const top = gone ? 0 : Math.max(0, ...offers.map((o) => Number(o.highPrice ?? o.price) || 0));
  const street = clean(address?.streetAddress ?? "").slice(0, 160);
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
    priceMax: prices.length && top > Math.min(...prices) ? Math.round(top) : null,
    currency: prices.length ? (offers[0]?.priceCurrency ?? "UAH") : null,
    tickets: !gone,
    until: lastDay(ld),
    ...(ld.doorTime ? { doors: hour(ld.doorTime) } : {}),
    ...(street && street !== clean(place) ? { address: street } : {}),
    festival,
    ...(ld.performer ? { performers: performersOf(ld) } : {}),
    ...(festival && ld.description ? { lineup: lineup(decode(ld.description)) } : {}),
  };
}

const plain = (html: string) =>
  clean(html.replace(/<!--[\s\S]*?-->|<svg[\s\S]*?<\/svg>/g, " ").replace(/<[^>]+>/g, " "));

/** TicketsBox: сеанси списком, у кожного свій час і ціна «199–950 ₴». */
function boxSessions(html: string, url: string | null): ConcertOption[] {
  return [...html.matchAll(/<li class="event-session"[\s\S]*?<\/li>/g)].flatMap(([row]) => {
    const at = row.match(/datetime="([^"]+)"/)?.[1];
    const date = day(at);
    if (!date) return [];
    const price = priceRange(plain(row.match(/ticket-price__amount">([\s\S]*?)<\/span>/)?.[1] ?? ""));
    return [
      {
        day: date,
        until: null,
        time: hour(at),
        doors: null,
        ...price,
        tickets: /\/checkout\//.test(row),
        url,
      },
    ];
  });
}

/** Подія зі сторінки афіші; null — це не майбутня подія. Кілька дат однієї програми — кілька розміток на сторінці. */
export function parseEvent(html: string): FeedEvent | null {
  const all = markup(html).filter(isEvent);
  const event = all[0] ? eventOf(all[0]) : null;
  if (!event) return null;
  const sessions = boxSessions(html, all[0]?.url ?? null);
  const dates = all
    .filter((ld) => ld.name === all[0]!.name && ld.url === all[0]!.url)
    .flatMap((ld) => eventOf(ld) ?? [])
    .map(
      (e): ConcertOption => ({
        day: e.day,
        until: e.until ?? null,
        time: e.time,
        doors: e.doors ?? null,
        price: e.price ?? null,
        priceMax: e.priceMax ?? null,
        tickets: e.tickets ?? false,
        url: all[0]?.url ?? null,
      }),
    );
  const options = sessions.length ? sessions : [...new Map(dates.map((d) => [d.day + d.time, d])).values()];
  if (sessions.length || options.length > 1) return { ...event, options };
  // Єдиний сеанс TicketsBox: верхня ціна є лише поруч із кнопкою.
  const { price, priceMax } = priceRange(
    plain(html.match(/ticket-price__amount">([\s\S]*?)<\/span>/)?.[1] ?? ""),
  );
  return price && price === event.price ? { ...event, priceMax } : event;
}

const capitals = (slug: string) => slug.replace(/(?<![a-z])(?!am-|an-|der-)[a-z]/g, (c) => c.toUpperCase());

const MONTHS = ["січ", "лют", "бер", "квіт", "трав", "черв", "лип", "серп", "вер", "жовт", "лист", "груд"];

/** Останній день із підпису «26 - 28 червня», «30 червня - 2 липня»; null — день один. */
export function rangeEnd(label: string, from: string): string | null {
  const m = label.match(/^\s*\d{1,2}\.?\s*[\p{L}.]*\s*[-–—]\s*(\d{1,2})\s+(\p{L}+)/u);
  const month = m ? MONTHS.findIndex((x) => m[2]!.toLowerCase().startsWith(x)) + 1 : 0;
  if (!m || !month) return null;
  const year = Number(from.slice(0, 4)) + (month < Number(from.slice(5, 7)) ? 1 : 0);
  const end = `${year}-${String(month).padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  return end > from ? end : null;
}

/** «14:30 - 22:00 Відкриття дверей: 14:30» → початок і двері. */
const clock = (text: string) => ({
  time: text.replace(/Відкриття дверей:\s*\d{2}:\d{2}/, "").match(/\d{2}:\d{2}/)?.[0] ?? null,
  doors: text.match(/Відкриття дверей:\s*(\d{2}:\d{2})/)?.[1] ?? null,
});

/**
 * Усі квитки зі сторінки mticket. Вони згруповані за днем, а підпис групи («26 - 28 червня») стосується лише частини
 * квитків у ній: які з них на всі дні, сказано аж на сторінці самого квитка. Такі позначено unsure.
 */
function mticketOptions(html: string, url: string): (ConcertOption & { unsure: boolean })[] {
  const block = html
    .slice(Math.max(0, html.indexOf('class="event-tickets"')))
    .replace(/<!--[\s\S]*?-->/g, "");
  return block
    .split(/(?=<div class="[^"]*showDate-)/)
    .slice(1)
    .flatMap((group) => {
      const date = group.match(/showDate-(\d{4}-\d{2}-\d{2})/)?.[1];
      if (!date) return [];
      const until = rangeEnd(plain(group.match(/accordion__button">([\s\S]*?)<\/div>/)?.[1] ?? ""), date);
      const rows = group.split(/(?=<div class="event-tickets__item-inner)/).slice(1);
      return rows.map((row) => {
        const href = row.match(/href="(\/uk\/[^"]+\/event\/[^"]+\.html)"/)?.[1];
        return {
          day: date,
          until,
          ...clock(plain(row.split("coins-icon")[0]!)),
          ...priceRange(plain(row.split("coins-icon")[1]?.match(/>([\s\S]*?)<\/span>/)?.[1] ?? "")),
          tickets: /button-buy/.test(row) && !/Продано/.test(row),
          url: href ? new URL(href, url).href : url,
          unsure: !!until && rows.length > 1,
        };
      });
    });
}

/** На який день або дні діє квиток — зі сторінки самого квитка. */
export function mticketDays(html: string, from: string) {
  const top = html.match(/class="event-card__date">([\s\S]*?)<h1/)?.[1];
  const label = plain(top?.match(/red-square">([\s\S]*?)<\/span>/)?.[1] ?? "");
  return label ? { until: rangeEnd(label, from) } : null;
}

/** Як афіша називає валюти не за стандартом: «KR» і «LEI» є в кількох країн. */
const CURRENCY: Record<string, string> = {
  GBR: "GBP",
  "LEI RO": "RON",
  "LEI MD": "MDL",
  "KR NO": "NOK",
  "KR SE": "SEK",
  "KR DK": "DKK",
};

/** mticket пише міста й країни будь-якою мовою, тож місто беремо з адреси, а «концерти» — з рубрики сторінки. */
export function parseMticket(html: string, url: string): FeedEvent | null {
  const ld = markup(html).find(isEvent);
  const event = ld ? eventOf(ld) : null;
  const slug = url.match(/\/uk\/([a-z-]+)\//)?.[1];
  if (!event || !slug) return null;
  const section = /"name":\s*"(?:КОНЦЕРТИ|ФЕСТИВАЛІ|Концерти|Фестивалі)"/.test(html);
  const place = worldCity(capitals(slug).replace(/-/g, " "));
  const options = mticketOptions(html, url);
  return {
    ...event,
    ...place,
    // Кінець у розмітці завжди «плюс дві години», справжній — у підписі днів.
    until: null,
    ...(options.length ? { options } : {}),
    currency:
      event.currency &&
      (CURRENCY[event.currency] ?? CURRENCY[`${event.currency} ${event.country}`] ?? event.currency),
    touring: event.country !== "UA",
    // «Monatik Europe Tour 2027. Berlin», «Black Veil Brides | Riga», «Manowar (Budapest)» — місто вже є окремо.
    title: event.title.replace(/\s*[.,|/\\(]\s*[\p{L} -]+\)?$/u, (tail) =>
      [place.city, place.cityEn].some((c) => tail.toLowerCase().includes(c.toLowerCase())) ? "" : tail,
    ),
    music: section && !NOT_MUSIC.test(event.title) && !/стенд-?ап|stand-?up/iu.test(ld?.description ?? ""),
  };
}

/** Більше сторінок квитків на одну подію не читаємо. */
const MAX_TICKET_PAGES = 12;

export const readEvent = async (url: string) => {
  const html = await page(url);
  if (!/^https:\/\/[a-z.]*mticket\./.test(url)) return parseEvent(html);
  const event = parseMticket(html, url);
  if (!event?.options) return event;
  const options: ConcertOption[] = [];
  let left = MAX_TICKET_PAGES;
  for (const { unsure, ...o } of event.options as (ConcertOption & { unsure?: boolean })[]) {
    if (unsure && o.url && left-- > 0) {
      await pause();
      Object.assign(o, mticketDays(await page(o.url), o.day));
    }
    options.push(o);
  }
  return { ...event, options };
};

/** Міста moemisto.ua: код в адресі, назва і «у Києві», яким вони закінчують назви. Рівне (/rv) закрите в robots.txt. */
const TOWNS = [
  ["kiev", "Київ", "Києві"],
  ["lviv", "Львів", "Львові"],
  ["od", "Одеса", "Одесі"],
  ["vn", "Вінниця", "Вінниці"],
  ["zt", "Житомир", "Житомирі"],
  ["te", "Тернопіль", "Тернополі"],
  ["km", "Хмельницький", "Хмельницькому"],
  ["kr", "Кропивницький", "Кропивницькому"],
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
    /** Лише у фестивалів на кілька днів. */
    lastStartsAt?: string | null;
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
        const last = e.lastStartsAt
          ? new Date(e.lastStartsAt).toLocaleString("sv-SE", { timeZone: e.timezone }).slice(0, 10)
          : null;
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
            until: last && last > day! ? last : null,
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
  /** Невеликі концерти восьми міст. У рубриці «Концерти» там і вистави з гумором, тож дивимося в назву й опис. */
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
              // Без ціни в списку вона часто є на сторінці події, а верхня — лише там: про них список мовчить.
              ...(event.price
                ? { tickets: true, priceMax: undefined }
                : { tickets: undefined, price: undefined, currency: undefined, priceMax: undefined }),
            },
          );
        }
        if (out.size === before || !/js-container_more" data-href="[^"]/.test(html)) break;
      }
    return out;
  },
};

export type Details = Partial<
  Pick<FeedEvent, "price" | "priceMax" | "currency" | "tickets" | "doors" | "address">
>;

/** Те, чого немає в списку, але є на сторінці події: ціна від і до, двері, адреса. */
export const DETAILS: Partial<Record<ListName, (html: string) => Details>> = {
  vechornytsi: (html) => {
    const ld = markup(html).find(isEvent);
    const address = typeof ld?.location?.address === "object" ? ld.location.address.streetAddress : null;
    const top = html.match(/class="price">[\s\S]*?>\s*до\s([^<]+)</)?.[1];
    return {
      priceMax: top ? priceRange(top).price : null,
      doors: hour(ld?.doorTime),
      address: address ? clean(address).slice(0, 160) : null,
    };
  },
  moemisto: (html) => {
    const cell = html.match(/Ціна:<\/span>([\s\S]*?)(?:грн|<\/div>)/)?.[1];
    // Сторінка про ціну мовчить — лишаємо те, що сказав список.
    if (!cell) return {};
    const range = priceRange(plain(cell));
    return { ...range, currency: range.price ? "UAH" : null, tickets: !!range.price };
  },
};

export const readDetails = async (source: ListName, url: string) => DETAILS[source]!(await page(url));
