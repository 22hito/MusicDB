import {
  artists,
  concertChecks,
  concerts,
  notifications,
  releaseArtists,
  releases,
  trackArtists,
  tracks,
} from "@musicdb/db";
import { eq, sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { billing, isFestival, lineup, sameShow, titleKey } from "../src/modules/concerts/match";
import { pace } from "../src/modules/concerts/pace";
import { countryCode, romanize, ukrainianCity, worldCity } from "../src/modules/concerts/places";
import { runConcertSync } from "../src/modules/concerts/sync";
import {
  DETAILS,
  localTitle,
  parseEvent,
  parseMticket,
  priceRange,
  rangeEnd,
  settle,
} from "../src/modules/concerts/ukraine";
import {
  areaNode,
  collect,
  type DumpEvent,
  type WorldConcert,
  type WorldFile,
} from "../src/modules/concerts/world-file";
import { createTestApp, seedCatalog, type TestApp } from "./harness";

// Синхронізація чекає секунду між запитами — у тестах час не йде.
pace.on = false;

const TODAY = new Date().toISOString().slice(0, 10);
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

type Gig = {
  name: string;
  day: string;
  city?: string;
  type?: string;
  status?: string;
  price?: number;
  url?: string;
  sold?: boolean;
  by?: string;
};
const ld = (g: Gig) => ({
  "@context": "https://schema.org",
  "@type": g.type ?? "MusicEvent",
  name: g.name,
  url: g.url,
  performer: g.by && { name: g.by },
  startDate: `${g.day}T19:00:00+02:00`,
  eventStatus: `https://schema.org/Event${g.status ?? "Scheduled"}`,
  location: {
    name: "Палац &quot;Україна&quot;",
    address: { addressLocality: g.city ?? "Київ", addressCountry: "Україна" },
  },
  offers: {
    price: String(g.price ?? 790),
    priceCurrency: "UAH",
    availability: `https://schema.org/${g.sold ? "SoldOut" : "InStock"}`,
  },
});
const html = (g: Gig) => `<script type="application/ld+json">${JSON.stringify(ld(g))}</script>`;

describe("назви афіш", () => {
  it("знаходить артиста в назві", () => {
    expect(billing("Kozak System. «При столі»")[0]).toEqual(["Kozak System"]);
    expect(billing("Концерт гурту Скрябін")[0]).toEqual(["Скрябін"]);
    expect(billing("ХАС «Дикий знову тут»")[0]).toEqual(["ХАС"]);
    expect(billing("LATEXFAUNA | Ювілейний концерт на біс")[0]).toEqual(["LATEXFAUNA"]);
    expect(billing("KADNAY з великим весняним концертом у Львові")).toContainEqual(["KADNAY"]);
    expect(billing("Тіна Кароль / Tina Karol")).toContainEqual(["Тіна Кароль", "Tina Karol"]);
    expect(billing("Олександр Пономарьов та Михайло Хома - «Україна»")).toContainEqual(["Михайло Хома"]);
  });
  it("не розриває імена з крапками, двокрапками й рисками", () => {
    for (const name of ["Hell:On", "AC/DC", "Go_A"]) expect(billing(name)[0]).toEqual([name]);
  });
  it("триб'юти й програми — не концерти артистів", () => {
    for (const title of [
      "Queen Tribute",
      "Триб’ют Rammstein - гурт Last Wander",
      "Концерт-триб`ют «Queen»",
      "Sting при свічках",
      "«Queen». Kyiv Mozart Orchestra",
      "Eminem. Tribute Show у виконанні симфонічного оркестру",
      "Пори Року",
      "Новорічний концерт",
      "Georgian Royal Ballet",
    ])
      expect(billing(title), title).toEqual([]);
  });
  it("ключ однаковий для різних афіш", () => {
    expect(titleKey("Гурт Бойки - «Бойківське Різдво»")).toBe(titleKey("Бойки"));
  });
});

describe("та сама програма в двох афішах", () => {
  it("упізнає за спільними словами", () => {
    expect(sameShow("Новорічні Пори року. Вівальді та П'яццолла при свічках", "Пори року при свічках")).toBe(
      true,
    );
    expect(sameShow("Queen при свічках", "Музика Queen при свічках")).toBe(true);
    expect(sameShow("На свята - Концерт ВІА Квартирник", "ВІА «Квартирник» концерт «На свята»")).toBe(true);
    expect(sameShow("Наталя Могилевська", "Наталія Могилевська")).toBe(true);
  });
  it("самих свічок замало", () => {
    expect(sameShow("Sting при свічках", "Queen при свічках")).toBe(false);
    expect(sameShow("При свічках", "Queen при свічках")).toBe(false);
    expect(sameShow("Концерт", "Великий концерт")).toBe(false);
  });
  it("місто й дату з назви прибирає", () => {
    expect(localTitle("ТІК 5 січня у Вінниці", "Вінниці")).toBe("ТІК");
    expect(localTitle("Phil It - Концерт у Києві", "Києві")).toBe("Phil It");
    expect(localTitle("Сергій Асафатов з концертом у Львові", "Львові")).toBe("Сергій Асафатов");
    expect(localTitle("Хор «Гомін»", "Львові")).toBe("Хор «Гомін»");
  });
});

describe("учасники фестивалю", () => {
  it("дістає імена зі слів афіші", () => {
    const lists = lineup(
      "<p>THUNDERSTORM FESTIVAL 2027 - Варшава!<br /><br />На сценах THUNDERSTORM виступлять Falling In Reverse, " +
        "In Flames, Edguy у межах свого прощального туру, Jinjer та Sick Saints. І це лише початок!</p>" +
        "<p>Особливим завершенням стане Afterparty за участю Amon Amarth та Arch Enemy.</p>",
    );
    expect(lists).toContainEqual(["Falling In Reverse", "In Flames", "Edguy", "Jinjer", "Sick Saints"]);
    expect(lists).toContainEqual(["Amon Amarth", "Arch Enemy"]);
  });
  it("імена стовпчиком", () => {
    expect(
      lineup("<p>Не пропустіть свято року!</p>\r\n<p>Катерина Бужинська <br />Ірина Федишин</p>"),
    ).toEqual([["Катерина Бужинська", "Ірина Федишин"]]);
  });
  it("фестиваль упізнає за назвою", () => {
    for (const title of ["THUNDERSTORM FESTIVAL", "UKRFEST", "Фестиваль коляди"])
      expect(isFestival(title), title).toBe(true);
    for (const title of ["Manifest", "Концерт учасників легендарного фестивалю", "Festive Night", "DREVO"])
      expect(isFestival(title), title).toBe(false);
  });
});

describe("світовий список із копії MusicBrainz", () => {
  const plays = (id: string, type = "main performer") => ({
    type,
    direction: "backward",
    artist: { id, name: id.toUpperCase(), country: "DE" },
  });
  const event = (
    id: string,
    begin: string,
    relations: DumpEvent["relations"],
    more: Partial<DumpEvent> = {},
  ) => ({
    id,
    name: id,
    type: "Festival",
    "life-span": { begin, end: begin },
    relations,
    ...more,
  });
  const part = (of: string) => ({ type: "parts", direction: "backward", event: { id: of } });
  const held = {
    type: "held at",
    direction: "forward",
    place: { id: "p", name: "Ринг", area: { id: "kreis", name: "Kreis", type: "District" } },
  };
  const areas = new Map([
    ["kreis", areaNode({ id: "kreis", name: "Kreis", type: "District", relations: [up("koeln", "Köln")] })],
    [
      "koeln",
      areaNode({ id: "koeln", name: "Köln", type: "City", relations: [up("nrw", "NRW", ["DE-NW"])] }),
    ],
  ]);
  function up(id: string, name: string, codes?: string[]) {
    return { type: "part of", direction: "backward", area: { id, name, "iso-3166-2-codes": codes } };
  }

  it("ставить учасника на той день фестивалю, коли він грає", () => {
    const { concerts } = collect(
      [
        event("ring", "2027-06-04", [held, plays("a"), plays("b"), plays("late")], {
          "life-span": { begin: "2027-06-04", end: "2027-06-06" },
        }),
        event("fri", "2027-06-04", [part("ring"), plays("a")]),
        event("sat", "2027-06-05", [part("ring")]),
        event("sat-main", "2027-06-05", [part("sat"), plays("b")]),
      ],
      areas,
      "2026-12-30",
    );
    expect(concerts.map((c) => [c.day, c.until, c.city, c.country, c.venue, c.who])).toEqual([
      ["2027-06-04", "2027-06-06", "Köln", "DE", "Ринг", ["late"]],
      ["2027-06-04", null, "Köln", "DE", "Ринг", ["a"]],
      ["2027-06-05", null, "Köln", "DE", "Ринг", ["b"]],
    ]);
  });
  it("бере квитки, пропускає минуле, скасоване й події без місця", () => {
    const shop = { type: "ticketing", direction: "forward", url: { resource: "https://tickets.test/1" } };
    const { concerts } = collect(
      [
        event("tour", "2027-02-01", [held, shop, plays("sup", "support act"), plays("main")], {
          type: "Concert",
          time: "20:00",
        }),
        event("off", "2027-02-01", [held, plays("a")], { cancelled: true }),
        event("old", "2026-01-01", [held, plays("a")]),
        event("nowhere", "2027-02-01", [plays("a")]),
      ],
      areas,
      "2026-12-30",
    );
    expect(concerts).toEqual([
      expect.objectContaining({
        id: "tour",
        festival: false,
        time: "20:00",
        url: "https://tickets.test/1",
        tickets: true,
        who: ["main", "sup"],
      }),
    ]);
  });
});

describe("міста й країни", () => {
  it("українські назви латиницею", () => {
    expect(romanize("Кам'янець-Подільський")).toBe("Kamianets-Podilskyi");
    expect(romanize("Запоріжжя")).toBe("Zaporizhzhia");
    expect(ukrainianCity("м. Київ")).toEqual({ city: "Київ", cityEn: "Kyiv" });
    expect(ukrainianCity("Варшава").cityEn).toBe("Warsaw");
  });
  it("одне місто — одна назва", () => {
    expect(worldCity("Köln")).toEqual({ city: "Кельн", cityEn: "Cologne" });
    expect(countryCode("Україна")).toBe("UA");
    expect(countryCode("Poland")).toBe("PL");
    expect(worldCity("krakow")).toEqual({ city: "Краків", cityEn: "Kraków" });
    expect(ukrainianCity("Козятин, Вінницька обл.").city).toBe("Козятин");
  });
});

describe("сторінка події", () => {
  it("бере місцевий час як написано й розкодовує назви", () => {
    const e = parseEvent(html({ name: "DREVO", day: day(30) }));
    expect(e).toMatchObject({ day: day(30), time: "19:00", country: "UA", price: 790, music: true });
    expect(e?.venue).toBe('Палац "Україна"');
  });
  it("скасоване й вистави пропускає", () => {
    expect(parseEvent(html({ name: "DREVO", day: day(30), status: "Cancelled" }))).toBeNull();
    expect(parseEvent(html({ name: "Вистава «Він і вона»", day: day(30), type: "Event" }))?.music).toBe(
      false,
    );
    expect(parseEvent("<html>Just a moment...</html>")).toBeNull();
  });
  it("mticket: місто з адреси, концерти — з рубрики", () => {
    const show = html({ name: "Monatik Europe Tour 2027. Berlin", day: day(50), city: "Берлин" }).replace(
      '"Україна"',
      '"Германия"',
    );
    const at = "https://mticket.eu/uk/berlin/monatik-europe-tour-2027-3964.html";
    const crumbs = (name: string) =>
      `<script type="application/ld+json">{"@type":"BreadcrumbList","itemListElement":[{"item":{"name":"${name}"}}]}</script>`;
    expect(parseMticket(show + crumbs("КОНЦЕРТИ"), at)).toMatchObject({
      title: "Monatik Europe Tour 2027",
      city: "Берлін",
      cityEn: "Berlin",
      country: "DE",
      music: true,
    });
    expect(parseMticket(show + crumbs("ЦИРК"), at)?.music).toBe(false);
    for (const tail of [" | Berlin", " (Berlin)", " / Berlin"])
      expect(parseMticket(show.replace(". Berlin", tail), at)?.title).toBe("Monatik Europe Tour 2027");
    expect(billing("Monatik Europe Tour 2027")).toContainEqual(["Monatik Europe Tour 2027", "Monatik"]);
  });
  it("розпродане показує без квитків і ціни", () => {
    expect(parseEvent(html({ name: "DREVO", day: day(30), sold: true }))).toMatchObject({
      tickets: false,
      price: null,
    });
    expect(parseEvent(html({ name: "DREVO", day: day(30) }))?.tickets).toBe(true);
  });
});

/** Блок квитків mticket: дні, у кожного — підпис і рядки [час, двері, ціна, номер сторінки]. */
type Show = [time: string, doors: string, price: string, id: number, sold?: boolean];
const tickets = (groups: [day: string, label: string, shows: Show[]][]) =>
  `<div class="event-tickets">${groups
    .map(
      ([date, label, shows]) =>
        `<div class="spoiler showDate-${date} event-tickets__item"><div class="d-flex accordion__button"> ${label} <!-- x --></div>${shows
          .map(
            ([time, doors, price, id, sold]) =>
              `<div class="event-tickets__item-inner"><a class="event-tickets__price-item" href="/uk/warszawa/event/storm-${id}.html"><svg><use href="#clock"></use></svg> ${time}</a><span>Відкриття дверей: ${doors}</span><span class="x"><svg class="svgicon coins-icon"><use></use></svg> ${price} </span><a class="button-buy" href="https://widget.test/${id}">${sold ? "Продано" : "Купити квиток"}</a></div>`,
          )
          .join("")}</div>`,
    )
    .join("")}</div>`;
const crumbsOf = (name: string) =>
  `<script type="application/ld+json">{"@type":"BreadcrumbList","itemListElement":[{"item":{"name": "${name}"}}]}</script>`;

/** Сторінка концерту на «Вечорницях». */
const gigPage = `<script type="application/ld+json">${JSON.stringify({
  "@type": "MusicEvent",
  name: "DREVO",
  startDate: "2027-02-01T19:00:00+02:00",
  doorTime: "2027-02-01T18:00:00+02:00",
  location: { address: { streetAddress: "вул. Строкатої, 15" } },
})}</script><div class="price"><span class="num">від 690 ₴</span> <span class="num">до 1 690 ₴</span></div>`;

describe("усе, що є на афіші", () => {
  it("ціни від і до", () => {
    expect(priceRange("899-1599 PLN")).toEqual({ price: 899, priceMax: 1599 });
    expect(priceRange("1 200 ₴ – 1 700 ₴")).toEqual({ price: 1200, priceMax: 1700 });
    expect(priceRange("49,90-89,90 EUR")).toEqual({ price: 50, priceMax: 90 });
    expect(priceRange("250 PLN")).toEqual({ price: 250, priceMax: null });
    expect(priceRange("скоро")).toEqual({ price: null, priceMax: null });
  });
  it("останній день із підпису", () => {
    expect(rangeEnd("26 - 28 червня", "2027-06-26")).toBe("2027-06-28");
    expect(rangeEnd("30 червня - 2 липня", "2027-06-30")).toBe("2027-07-02");
    expect(rangeEnd("31 грудня - 1 січня", "2027-12-31")).toBe("2028-01-01");
    for (const one of ["27 черв. - 27 черв. неділя", "09 лют. вівторок", "26 червня"])
      expect(rangeEnd(one, one.startsWith("09") ? "2027-02-09" : "2027-06-27"), one).toBeNull();
  });
  it("mticket: кожен сеанс зі своїм часом, дверима й ціною", () => {
    const at = "https://mticket.pl/uk/warszawa/mur-rebelia-4632.html";
    const page =
      html({ name: "MUR", day: "2027-03-04", city: "Warszawa" }) +
      crumbsOf("КОНЦЕРТИ") +
      tickets([
        [
          "2027-03-04",
          "04 бер. четвер",
          [
            ["15:00 - 17:00", "14:00", "188-300 PLN", 1, true],
            ["19:30 - 21:30", "18:30", "200-471 PLN", 2],
          ],
        ],
      ]);
    const event = settle(parseMticket(page, at)!, "2026-12-30")!;
    // Розпродане в ціну «від» не входить.
    expect(event).toMatchObject({ day: "2027-03-04", until: null, time: "15:00", price: 200, priceMax: 471 });
    expect(event.options).toMatchObject([
      { time: "15:00", doors: "14:00", price: 188, tickets: false },
      {
        time: "19:30",
        doors: "18:30",
        price: 200,
        tickets: true,
        url: "https://mticket.pl/uk/warszawa/event/storm-2.html",
      },
    ]);
  });
  it("TicketsBox: усі дати програми, минулі відпадають", () => {
    const row = (iso: string, price: string) =>
      `<li class="event-session"><time datetime="${iso}">x</time><span class="ticket-price__amount">${price}</span><a href="https://ticketsbox.com/checkout/1">Купити</a></li>`;
    const page =
      html({ name: "Новорічний концерт", day: "2026-12-31" }) +
      row("2026-12-31T14:00:00+02:00", "600–700 ₴") +
      row("2027-01-02T18:00:00+02:00", "199–950 ₴");
    const event = parseEvent(page)!;
    expect(settle(event, "2026-12-30")).toMatchObject({
      day: "2026-12-31",
      until: "2027-01-02",
      price: 199,
      priceMax: 950,
    });
    expect(settle(event, "2027-01-01")).toMatchObject({
      day: "2027-01-02",
      until: null,
      time: "18:00",
      options: null,
    });
    expect(settle(event, "2027-01-03")).toBeNull();
  });
  it("зі сторінки події дочитує верхню ціну, двері й адресу", () => {
    expect(DETAILS.vechornytsi!(gigPage)).toEqual({
      priceMax: 1690,
      doors: "18:00",
      address: "вул. Строкатої, 15",
    });
    const cell = 'Ціна:</span> <span class="price">300</span>-<span class="price">750</span> грн';
    expect(DETAILS.moemisto!(cell)).toEqual({ price: 300, priceMax: 750, currency: "UAH", tickets: true });
    expect(DETAILS.moemisto!("Вхід вільний")).toEqual({});
  });
  it("концерт за північ — ще не два дні", () => {
    const night = html({ name: "DREVO", day: "2026-12-31" }).replace(
      '"startDate"',
      '"endDate":"2027-01-01T00:30:00+02:00","startDate"',
    );
    expect(parseEvent(night)?.until).toBeNull();
    expect(parseEvent(night.replace("2027-01-01T00:30", "2027-01-01T18:00"))?.until).toBe("2027-01-01");
  });
});

describe("оновлення концертів", () => {
  let t: TestApp;
  let fan: { cookie: string; id: string };
  let lp: string;
  const realFetch = globalThis.fetch;
  /** Афіші: адреса сторінки TicketsBox → подія. */
  let gigs: Record<string, Gig> = {};
  let world: WorldConcert[] = [];
  let people: WorldFile["artists"] = {};
  const abroad = (id: string, n: number, who: string[], more: Partial<WorldConcert> = {}): WorldConcert => ({
    id,
    name: `Tour: ${id}`,
    festival: false,
    day: day(n),
    time: null,
    venue: "Palladium",
    city: "Köln",
    country: "DE",
    url: "https://www.bandsintown.com/a/92",
    tickets: false,
    who,
    ...more,
  });
  /** Альбоми на сторінках Deezer: номер → назви. */
  const albums: Record<string, string[]> = { "501": ["Перший альбом"], "502": ["Чужий альбом"] };
  /** Списки: каталог numotamo (сторінками), стрічка «Вечорниць» і Львів на moemisto. */
  let numotamo: Gig[][] = [];
  let lviv: Gig[] = [];
  let feed: unknown[] = [];
  let blocked = false;
  /** Сторінка фестивалю на mticket. */
  let fest = "";
  /** Сторінки окремих квитків: номер → підпис дня. */
  let passes: Record<string, string> = {};
  const url = (slug: string) => `https://kyiv.ticketsbox.com/event/${slug}.html`;

  const get = async (path: string, opts?: { cookie: string }) =>
    // biome-ignore lint/suspicious/noExplicitAny: відповіді API в тестах читаємо вільно
    (await t.request("GET", path, opts)).body as any;
  const run = async () => {
    globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
      const u = String(input);
      if (u.startsWith("https://ticketsbox.com/concert/")) {
        if (blocked) return new Response("Just a moment...", { status: 403 });
        return new Response(
          `<script type="application/ld+json">${JSON.stringify({
            "@type": "CollectionPage",
            mainEntity: { itemListElement: Object.keys(gigs).map((s) => ({ url: url(s) })) },
          })}</script>`,
        );
      }
      if (u.startsWith("https://numotamo.com/")) {
        if (blocked) return new Response("Just a moment...", { status: 403 });
        const n = Number(u.match(/page=(\d+)/)?.[1] ?? 1);
        const items = u.includes("/concerts") ? (numotamo[n - 1] ?? []) : [];
        return new Response(
          `<script type="application/ld+json">${JSON.stringify({
            "@type": "CollectionPage",
            mainEntity: { itemListElement: items.map((g) => ({ item: ld(g) })) },
          })}</script>`,
        );
      }
      if (u.startsWith("https://vechornytsi.org/events/")) return new Response(gigPage);
      if (u.startsWith("https://vechornytsi.org/")) return Response.json({ events: feed });
      if (u.startsWith("https://moemisto.ua/"))
        return new Response(u.includes("/lviv/") ? lviv.map(html).join("") : "");
      if (u.includes("ticketsbox.com/event/")) {
        const gig = gigs[u.match(/event\/(.+)\.html/)![1]!];
        return gig ? new Response(html(gig)) : new Response("", { status: 404 });
      }
      if (u.endsWith("fest-1.html")) return new Response(fest);
      const pass = u.match(/\/event\/storm-(\d+)\.html$/)?.[1];
      if (pass)
        return new Response(
          `<div class="event-card__date"><span class="red-square">${passes[pass]}</span></div><h1>x</h1>`,
        );
      if (u.startsWith("https://mticket.eu/uk/sitemap"))
        return new Response(
          fest ? "<loc>https://mticket.pl/uk/warszawa/storm-fest-1.html</loc>" : "<urlset/>",
        );
      if (/gastroli|soldout/.test(u)) return new Response("<urlset></urlset>");
      if (u.endsWith("/world-concerts.json"))
        return Response.json({ dump: "test", concerts: world, artists: people } satisfies WorldFile);
      const page = u.match(/api\.deezer\.com\/artist\/(\d+)\/albums/)?.[1];
      if (page) return Response.json({ data: (albums[page] ?? []).map((title, id) => ({ id, title })) });
      return realFetch(input);
    }) as typeof fetch;
    try {
      return await runConcertSync(t.deps, { budgetMs: 200_000 });
    } finally {
      globalThis.fetch = realFetch;
    }
  };
  const stale = () => t.db.update(concertChecks).set({ checkedAt: new Date(0) });

  beforeAll(async () => {
    t = await createTestApp();
    const seed = await seedCatalog(t);
    lp = seed.artists.lp.id;
    await t.db
      .update(artists)
      .set({ externalIds: { deezer: "92" } })
      .where(eq(artists.id, lp));
    await t.db.insert(artists).values([
      { id: "drevo", name: "Drevo", slug: "drevo", normalizedName: "drevo", trackCount: 3 },
      {
        id: "sinatra",
        name: "Frank Sinatra",
        slug: "frank-sinatra",
        normalizedName: "frank sinatra",
        trackCount: 640,
      },
    ]);
    await t.db.insert(tracks).values({ id: "zhaha", title: "Жага", durationMs: 200_000 });
    await t.db.insert(trackArtists).values({ trackId: "zhaha", artistId: "drevo" });
    fan = await t.signUp("gig-fan@test.dev");
    await t.request("PUT", "/v1/me/following/artists/drevo", { cookie: fan.cookie });
  });
  afterAll(() => t.close());
  afterEach(() => {
    blocked = false;
  });

  it("наповнює афішу, упізнає артистів і не сповіщає про давно анонсоване", async () => {
    gigs = {
      drevo: { name: "DREVO", day: day(20) },
      sinatra: { name: "Frank Sinatra. Christmas collection", day: day(5) },
      candles: { name: "Sting при свічках", day: day(6) },
    };
    people = {
      "mb-lp": { name: "Linkin Park", country: "US", deezer: ["92"] },
      // Тезка: сторінка Deezer інша, тож це не наш гурт.
      "mb-other": { name: "Linkin Park", country: "US", deezer: ["777"] },
    };
    world = [abroad("Cologne", 40, ["mb-lp"]), abroad("Local gig", 41, ["mb-other"])];
    const stats = await run();
    expect(stats.errors.filter((e) => !/у списку лише 0/.test(e))).toEqual([]);
    const all = await get("/v1/concerts?limit=50");
    const byTitle = Object.fromEntries(all.items.map((c: { title: string }) => [c.title, c]));
    expect(Object.keys(byTitle).sort()).toEqual([
      "DREVO",
      "Frank Sinatra. Christmas collection",
      "Sting при свічках",
      "Tour: Cologne",
    ]);
    expect(byTitle["Sting при свічках"].artists).toEqual([]);
    const known = await get("/v1/concerts?known=true");
    expect(known.items.map((c: { title: string }) => c.title)).toEqual(["DREVO", "Tour: Cologne"]);
    expect(byTitle.DREVO).toMatchObject({
      city: "Київ",
      cityEn: "Kyiv",
      tickets: true,
      artists: [{ id: "drevo" }],
    });
    expect(byTitle["Frank Sinatra. Christmas collection"].artists).toEqual([]);
    expect(byTitle["Tour: Cologne"]).toMatchObject({
      city: "Кельн",
      country: "DE",
      venue: "Palladium",
      url: "https://www.bandsintown.com/a/92",
      tickets: false,
      artists: [{ id: lp }],
    });
    expect(await t.db.select().from(notifications).where(eq(notifications.userId, fan.id))).toEqual([]);
  });

  it("країна, місто, тури, артист і свої концерти", async () => {
    const ua = await get("/v1/concerts?country=UA&city=Kyiv");
    expect(ua.items).toHaveLength(3);
    const tours = await get("/v1/concerts/tours?country=UA");
    expect(tours.items).toMatchObject([{ artist: { id: "drevo" }, count: 1, cityCount: 1 }]);
    const places = await get("/v1/concerts/places");
    expect(places.countries).toEqual([
      { code: "UA", count: 3 },
      { code: "DE", count: 1 },
    ]);
    const artist = await get("/v1/artists/drevo");
    expect(artist.concerts).toHaveLength(1);
    const mine = await get("/v1/me/concerts", { cookie: fan.cookie });
    expect(mine.items.map((c: { title: string }) => c.title)).toEqual(["DREVO"]);
    expect((await t.request("GET", "/v1/me/concerts")).status).toBe(401);
  });

  it("новий концерт — одне сповіщення підписнику; той самий концерт з іншої адреси не дублюється", async () => {
    gigs = {
      ...gigs,
      lviv: { name: "DREVO", day: day(21), city: "Львів" },
      odesa: { name: "DREVO", day: day(22), city: "Одеса" },
      copy: { name: "DREVO. Великий концерт", day: day(20) },
    };
    await run();
    const told = await t.db.select().from(notifications).where(eq(notifications.userId, fan.id));
    expect(told).toHaveLength(1);
    expect(told[0]).toMatchObject({ type: "concert_announced", entityId: "drevo" });
    expect(told[0]!.data).toMatchObject({ artist: "Drevo", cities: "Львів, Одеса" });
    const [n] = await t.db
      .select({ n: sql<number>`count(*)::int` })
      .from(concerts)
      .where(eq(concerts.day, day(20)));
    expect(n!.n).toBe(1);
  });

  it("зниклий концерт прибирає, а коли афіша не відповідає — лишає все як є", async () => {
    blocked = true;
    const down = await run();
    expect(down.errors).toContain("ticketsbox.com 403");
    expect((await get("/v1/concerts?country=UA&limit=50")).items).toHaveLength(5);

    blocked = false;
    const { odesa: _, ...rest } = gigs;
    gigs = { ...rest, lviv: { name: "DREVO", day: day(25), city: "Львів" } };
    world = [abroad("Local gig", 41, ["mb-other"])];
    await stale();
    const back = await run();
    expect(back.errors.filter((e) => !/у списку лише 0/.test(e))).toEqual([]);
    const left = await get("/v1/concerts?limit=50");
    expect(left.items.map((c: { city: string; day: string }) => [c.city, c.day])).toEqual([
      ["Київ", day(5)],
      ["Київ", day(6)],
      ["Київ", day(20)],
      ["Львів", day(25)],
    ]);
  });

  it("список цілком: сторінки, інша афіша тієї самої програми, розпродане, скасоване", async () => {
    const at = (slug: string) => `https://numotamo.com/uk/event/${slug}`;
    numotamo = [
      [
        { name: "DREVO", day: day(33), city: "Прага", url: at("praha") },
        { name: "Музика Sting при свічках", day: day(6), url: at("sting") },
        { name: "DREVO & Moby", day: day(36), url: at("moby"), by: "Kyiv Mozart Orchestra" },
      ],
      [
        { name: "Хор «Гомін»", day: day(34), url: at("homin"), sold: true },
        { name: "DREVO", day: day(35), url: at("off"), status: "Cancelled" },
        { name: "Комедія «Він»", day: day(35), url: at("play"), type: "TheaterEvent" },
      ],
    ];
    lviv = [
      { name: "DREVO з концертом у Львові", day: day(25), type: "Event", url: "https://moemisto.ua/lviv/1" },
      { name: "Гурт KANA у Львові", day: day(26), type: "Event", url: "https://moemisto.ua/lviv/2" },
      { name: "Точка збору у Львові", day: day(27), url: "https://moemisto.ua/lviv/3" },
    ];
    const show = (slug: string, artist: string, extra: object = {}) => ({
      title: { uk: `${artist} | Стокгольм`, en: null },
      startsAt: `${day(40)}T23:30:00.000Z`,
      timezone: "Europe/Stockholm",
      venue: { name: "Fållan", city: "Стокгольм", cityEn: "Stockholm" },
      artists: [{ name: artist }],
      priceFrom: { amount: 4400, currency: "EUR" },
      soldOut: false,
      badges: [],
      urls: { page: `https://vechornytsi.org/events/${slug}` },
      ...extra,
    });
    feed = [show("drevo", "DREVO"), show("oi", "Ой щось буде", { badges: [{ slug: "standup" }] })];
    await stale();
    const stats = await run();
    expect(stats.lists).toBe(4);
    const [abroad] = await t.db.select().from(concerts).where(eq(concerts.source, "vechornytsi"));
    // 23:30 за Гринвічем — у Стокгольмі вже наступний день.
    expect(abroad).toMatchObject({
      title: "DREVO",
      day: day(41),
      city: "Стокгольм",
      country: "SE",
      price: 44,
      currency: "EUR",
      // Цього в стрічці немає — дочитано зі сторінки концерту.
      priceMax: 1690,
      doors: "18:00",
      address: "вул. Строкатої, 15",
    });
    expect(await t.db.$count(concerts, eq(concerts.source, "vechornytsi"))).toBe(1);
    const from = async (source: string) =>
      (await t.db.select().from(concerts).where(eq(concerts.source, source)).orderBy(concerts.day)).map(
        (c) => [c.title, c.city, c.tickets],
      );
    expect(await from("numotamo")).toEqual([
      ["DREVO", "Прага", true],
      ["Хор «Гомін»", "Київ", false],
      ["DREVO & Moby", "Київ", true],
    ]);
    // Грає оркестр, а не ті, хто в назві.
    const covers = await get(`/v1/concerts?limit=50`);
    expect(covers.items.find((c: { title: string }) => c.title === "DREVO & Moby").artists).toEqual([]);
    // DREVO у Львові того дня вже є з TicketsBox.
    expect(await from("moemisto")).toEqual([["Гурт KANA", "Львів", true]]);
    // Перше наповнення списку — без сповіщень; удруге за пів дня список не читаємо.
    const told = await t.db.select().from(notifications).where(eq(notifications.userId, fan.id));
    expect(told).toHaveLength(1);
    numotamo = [[]];
    expect((await run()).lists).toBe(0);
    expect(await from("numotamo")).toHaveLength(3);
  });

  it("список зменшився — зникле прибираємо, відмовили — чекаємо пів дня", async () => {
    numotamo = [
      [
        { name: "DREVO", day: day(33), city: "Прага", url: "https://numotamo.com/uk/event/praha" },
        { name: "Хор «Гомін»", day: day(34), url: "https://numotamo.com/uk/event/homin", sold: true },
      ],
    ];
    await stale();
    await run();
    const [n] = await t.db
      .select({ n: sql<number>`count(*)::int` })
      .from(concerts)
      .where(eq(concerts.source, "numotamo"));
    expect(n!.n).toBe(2);
    await stale();
    blocked = true;
    expect((await run()).errors).toContain("numotamo.com 403");
    blocked = false;
    expect((await run()).lists).toBe(0);
  });

  it("світовий виконавець: альбом, країна або ім'я — інакше це тезка", async () => {
    const named = (id: string, name: string, more: Partial<typeof artists.$inferInsert> = {}) => ({
      id,
      name,
      slug: id,
      normalizedName: name.toLowerCase(),
      trackCount: 5,
      ...more,
    });
    await t.db.insert(artists).values([
      named("by-album", "Edguy"),
      named("other-album", "Rome"),
      named("by-link", "Jinjer", {
        links: [{ kind: "deezer", url: "https://www.deezer.com/artist/503" }],
      }),
      named("by-country", "Emmure", { country: "US" }),
      named("short", "Distant"),
      named("long", "Falling In Reverse"),
    ]);
    await t.db.insert(releases).values([
      { id: "r1", title: "Перший альбом" },
      { id: "r2", title: "Наш альбом" },
    ]);
    await t.db.insert(releaseArtists).values([
      { releaseId: "r1", artistId: "by-album" },
      { releaseId: "r2", artistId: "other-album" },
    ]);
    people = {
      m1: { name: "Edguy", country: "DE", deezer: ["501"] },
      m2: { name: "Rome", country: "LU", deezer: ["502"] },
      m3: { name: "Jinjer", country: "UA", deezer: ["503"] },
      m4: { name: "Emmure", country: "US", deezer: [] },
      m5: { name: "Distant", country: "NL", deezer: [] },
      m6: { name: "Falling in Reverse", country: "US", deezer: [] },
    };
    world = [
      abroad("ring", 60, Object.keys(people), { name: "Rock am Ring", festival: true, city: "Nürburg" }),
      abroad("solo", 61, ["m2"]),
    ];
    await stale();
    await run();
    const [ring, ...rest] = (await get("/v1/concerts?country=DE&limit=50")).items;
    expect(rest).toEqual([]);
    expect(ring).toMatchObject({ title: "Rock am Ring", festival: true, source: "musicbrainz" });
    expect(ring.artists.map((a: { id: string }) => a.id)).toEqual([
      "by-album",
      "by-link",
      "by-country",
      "long",
    ]);
  });

  it("фестиваль показує на сторінці кожного, кого названо в описі", async () => {
    const page = (description: string) =>
      `<script type="application/ld+json">${JSON.stringify({
        ...ld({ name: "STORM FEST", day: day(90), type: "Event", city: "Warszawa" }),
        performer: [],
        description,
      })}</script>`;
    // Двох випадкових збігів замало.
    fest = page("<p>На сцені Edguy, Rome та інші.</p>");
    await stale();
    await run();
    expect((await get("/v1/artists/by-album")).concerts).toHaveLength(1);
    fest = page("<p>На сцені STORM виступлять Falling In Reverse, Edguy, Jinjer та невідомі гості.</p>");
    await stale();
    await run();
    const { concerts: gigs } = await get("/v1/artists/long");
    expect(gigs.at(-1)).toMatchObject({ title: "STORM FEST", festival: true, city: "Варшава", day: day(90) });
    expect(gigs.at(-1).artists.map((a: { id: string }) => a.id)).toEqual(["long", "by-album", "by-link"]);
  });

  it("фестиваль: усі дні, кожен вид квитка й усі учасники", async () => {
    const [first, second, third] = [day(90), day(91), day(92)];
    const month = new Intl.DateTimeFormat("uk", { day: "numeric", month: "long" });
    const say = (iso: string) => month.format(new Date(`${iso}T12:00:00`));
    const all = `${Number(first!.slice(8))} ${say(first!).split(" ")[1]} - ${say(third!)}`;
    passes = { 1: all, 2: say(first!), 3: say(first!) };
    fest =
      `<script type="application/ld+json">${JSON.stringify({
        ...ld({ name: "STORM FEST", day: first!, type: "Event", city: "Warszawa" }),
        performer: [],
        description:
          "<p>На сцені STORM виступлять Falling In Reverse, Edguy, Jinjer та Pivovarov Metal Band.</p>",
      })}</script>` +
      crumbsOf("ФЕСТИВАЛІ") +
      tickets([
        [
          first!,
          all,
          [
            ["14:30 - 22:00", "14:30", "899-1599 PLN", 1],
            ["14:30 - 22:00", "14:30", "399-400 PLN", 2],
            ["14:30 - 22:00", "14:30", "699-700 PLN", 3],
          ],
        ],
        [second!, "неділя", [["14:30 - 22:00", "14:30", "399-400 PLN", 4]]],
        [third!, "понеділок", [["18:00 - 22:00", "17:00", "299-300 PLN", 5]]],
      ]);
    await stale();
    await run();
    const card = (await get("/v1/artists/long")).concerts.at(-1);
    expect(card).toMatchObject({
      title: "STORM FEST",
      day: first,
      until: third,
      time: "14:30",
      doors: "14:30",
      price: 299,
      priceMax: 1599,
      options: 5,
      dates: 3,
      acts: 4,
    });
    const detail = await get(`/v1/concerts/${card.id}`);
    expect(
      detail.options.map((o: Record<string, unknown>) => [o.day, o.until, o.time, o.price, o.priceMax]),
    ).toEqual([
      [first, third, "14:30", 899, 1599],
      [first, null, "14:30", 399, 400],
      [first, null, "14:30", 699, 700],
      [second, null, "14:30", 399, 400],
      [third, null, "18:00", 299, 300],
    ]);
    expect(detail.options[4].url).toBe("https://mticket.pl/uk/warszawa/event/storm-5.html");
    // Кого немає в каталозі, той теж названий.
    expect(detail.lineup).toEqual([
      { name: "Falling In Reverse", slug: "long" },
      { name: "Edguy", slug: "by-album" },
      { name: "Jinjer", slug: "by-link" },
      { name: "Pivovarov Metal Band", slug: null },
    ]);
    expect((await t.request("GET", "/v1/concerts/nope")).status).toBe(404);
  });

  it("другий день фестивалю: перший минув, абонемент ще діє", async () => {
    const quiet = { deps: t.deps, at: (n: number) => runConcertSync(t.deps, { budgetMs: 1, today: day(n) }) };
    globalThis.fetch = vi.fn(async () => new Response("", { status: 500 })) as typeof fetch;
    await quiet.at(92);
    globalThis.fetch = realFetch;
    const [row] = await t.db.select().from(concerts).where(eq(concerts.title, "STORM FEST"));
    expect(row).toMatchObject({ day: day(90), until: day(92), price: 299 });
    expect(row!.options).toHaveLength(2);
  });

  it("гастролі за кордоном: точне ім'я — сам гурт, а вдома так само називають триб'ют", async () => {
    await t.db.insert(artists).values({
      id: "priest",
      name: "Judas Priest",
      slug: "jp",
      normalizedName: "judas priest",
      trackCount: 265,
    });
    const crumbs = `<script type="application/ld+json">{"@type":"BreadcrumbList","itemListElement":[{"item":{"name": "КОНЦЕРТИ"}}]}</script>`;
    fest = html({ name: "JUDAS PRIEST | Warszawa", day: day(95), city: "Warszawa", by: "Judas Priest (JP)" })
      .replace('"addressCountry":"Україна"', '"addressCountry":"Польша"')
      .replace("</script>", `</script>${crumbs}`);
    gigs = { ...gigs, home: { name: "Judas Priest", day: day(96) } };
    await stale();
    await run();
    expect((await get("/v1/artists/jp")).concerts.map((c: { day: string }) => c.day)).toEqual([day(95)]);
  });

  it("кнопка й розклад закриті для сторонніх", async () => {
    expect((await t.request("POST", "/v1/admin/concert-sync", { cookie: fan.cookie })).status).toBe(403);
    expect((await t.request("GET", "/v1/cron/concerts")).status).toBe(403);
    expect(TODAY).toMatch(/^\d{4}/);
  });
});
