import { artists, concertChecks, concerts, notifications, trackArtists, tracks } from "@musicdb/db";
import { eq, sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { billing, sameShow, titleKey } from "../src/modules/concerts/match";
import { pace } from "../src/modules/concerts/pace";
import { countryCode, romanize, ukrainianCity, worldCity } from "../src/modules/concerts/places";
import { runConcertSync, worldSpans } from "../src/modules/concerts/sync";
import { localTitle, parseEvent, parseMticket } from "../src/modules/concerts/ukraine";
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

describe("відрізки MusicBrainz", () => {
  it("ідуть підряд, без дірок і минулого", () => {
    for (const today of ["2026-12-29", "2027-01-31", "2028-02-15"]) {
      const spans = worldSpans(today);
      expect(spans[0]!.from).toBe(today);
      for (let i = 1; i < spans.length; i++)
        expect(Date.parse(spans[i]!.from) - Date.parse(spans[i - 1]!.to)).toBe(86_400_000);
      expect(new Set(spans.map((s) => s.key)).size).toBe(spans.length);
    }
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

describe("оновлення концертів", () => {
  let t: TestApp;
  let fan: { cookie: string; id: string };
  let lp: string;
  const realFetch = globalThis.fetch;
  /** Афіші: адреса сторінки TicketsBox → подія. */
  let gigs: Record<string, Gig> = {};
  let world: unknown[] = [];
  /** Списки: каталог numotamo (сторінками), стрічка «Вечорниць» і Львів на moemisto. */
  let numotamo: Gig[][] = [];
  let lviv: Gig[] = [];
  let feed: unknown[] = [];
  let blocked = false;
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
      if (u.startsWith("https://vechornytsi.org/")) return Response.json({ events: feed });
      if (u.startsWith("https://moemisto.ua/"))
        return new Response(u.includes("/lviv/") ? lviv.map(html).join("") : "");
      if (u.includes("ticketsbox.com/event/")) {
        const gig = gigs[u.match(/event\/(.+)\.html/)![1]!];
        return gig ? new Response(html(gig)) : new Response("", { status: 404 });
      }
      if (/gastroli|soldout|mticket/.test(u)) return new Response("<urlset></urlset>");
      if (u.includes("/ws/2/event")) {
        const [, from, to] = decodeURIComponent(u).match(/begin:\[(\S+) TO (\S+)\]/)!;
        const events = world.filter((e) => {
          const d = (e as { "life-span": { begin: string } })["life-span"].begin;
          return d >= from! && d <= to!;
        });
        return Response.json({ count: events.length, events });
      }
      if (u.includes("/ws/2/url")) {
        const deezer = decodeURIComponent(u).includes("deezer");
        const rel = (id: string) => [{ relations: [{ type: "x", artist: { id, name: "" } }] }];
        return Response.json({
          urls: deezer
            ? [
                { resource: "https://www.deezer.com/artist/92", "relation-list": rel("mb-lp") },
                { resource: "https://www.deezer.com/artist/777", "relation-list": rel("mb-other") },
              ]
            : [{ resource: "https://www.bandsintown.com/a/92", "relation-list": rel("mb-lp") }],
        });
      }
      if (u.includes("/ws/2/place"))
        return Response.json({ places: [{ id: "pl", area: { id: "koeln", name: "Köln" } }] });
      if (u.includes("/ws/2/area"))
        return Response.json({
          areas: [{ id: "koeln", name: "Köln", type: "City", "iso-3166-2-codes": ["DE-NW"] }],
        });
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
    world = [
      {
        id: "ev1",
        name: "Tour: Cologne",
        type: "Concert",
        "life-span": { begin: day(40) },
        relations: [
          { type: "main performer", artist: { id: "mb-lp", name: "Linkin Park" } },
          { type: "held at", place: { id: "pl", name: "Palladium" } },
        ],
      },
      {
        // Тезка: сторінка Deezer інша, тож це не наш гурт.
        id: "ev2",
        name: "Local gig",
        type: "Concert",
        "life-span": { begin: day(41) },
        relations: [
          { type: "main performer", artist: { id: "mb-other", name: "Linkin Park" } },
          { type: "held at", place: { id: "pl", name: "Bar" } },
        ],
      },
    ];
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
    world = [];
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
    expect(stats.lists).toBe(3);
    const [abroad] = await t.db.select().from(concerts).where(eq(concerts.source, "vechornytsi"));
    // 23:30 за Гринвічем — у Стокгольмі вже наступний день.
    expect(abroad).toMatchObject({
      title: "DREVO",
      day: day(41),
      city: "Стокгольм",
      country: "SE",
      price: 44,
      currency: "EUR",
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

  it("кнопка й розклад закриті для сторонніх", async () => {
    expect((await t.request("POST", "/v1/admin/concert-sync", { cookie: fan.cookie })).status).toBe(403);
    expect((await t.request("GET", "/v1/cron/concerts")).status).toBe(403);
    expect(TODAY).toMatch(/^\d{4}/);
  });
});
