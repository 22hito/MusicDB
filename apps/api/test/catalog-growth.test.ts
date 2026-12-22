import { artists, catalogGrowth, catalogSyncRuns, releases, releaseTracks, tracks } from "@musicdb/db";
import { eq, sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { albumCore, growCatalog, pickAlbums } from "../src/modules/releases-feed/grow";
import { createTestApp, type TestApp } from "./harness";

let t: TestApp;
const realFetch = globalThis.fetch;
const queen = { id: 412, name: "Queen" };

const album = (id: number, title: string, fans: number, type = "album") => ({
  id,
  title,
  fans,
  record_type: type,
  release_date: "1975-11-21",
  cover_xl: `https://cdn/${id}.jpg`,
  genres: { data: [{ name: "Rock" }] },
  contributors: [{ ...queen, role: "Main" }],
  artist: queen,
});
const track = (id: number, title: string, isrc: string, duration = 200) => ({
  id,
  title,
  isrc,
  duration,
  track_position: id % 10,
  disk_number: 1,
  readable: true,
  artist: queen,
});

const albums = [
  album(1, "A Night at the Opera", 900),
  album(2, "A Night at the Opera (Deluxe Edition)", 100),
  album(3, "News of the World", 800),
  album(4, "Live at Wembley", 999),
  album(5, "Greatest Hits", 5000),
  album(6, "Under Pressure", 700, "single"),
];
const lists: Record<number, ReturnType<typeof track>[]> = {
  1: [track(11, "Love of My Life", "Q11"), track(12, "Bohemian Rhapsody", "Q12", 354)],
  // Той самий запис під іншим ISRC і той самий ISRC — обидва не дублюються.
  3: [
    track(31, "Bohemian Rhapsody", "Q12-REMASTER", 355),
    track(32, "We Will Rock You", "Q32"),
    track(33, "Love of My Life", "Q11"),
  ],
};

let down = false;
function mock() {
  globalThis.fetch = (async (input: Parameters<typeof fetch>[0]) => {
    const url = String(input);
    if (!/deezer/.test(url)) return realFetch(input);
    const id = Number(url.match(/album\/(\d+)/)?.[1]);
    if (/search\/artist/.test(url))
      return Response.json({
        data: decodeURIComponent(url).endsWith("q=Nirvana") ? [{ ...queen, name: "Nirvana", nb_fan: 9 }] : [],
      });
    if (down) return Response.json({ error: { code: 4 } });
    if (/artist\/412\/albums/.test(url)) return Response.json({ data: albums });
    if (/artist\/412\/related/.test(url))
      return Response.json({
        data: [
          { id: 7, name: "Small Band", nb_fan: 10 },
          { id: 8, name: "Queen Karaoke Tribute", nb_fan: 999_999 },
          { id: 9, name: "Quiet Giants", nb_fan: 50_000 },
        ],
      });
    if (/\/tracks/.test(url)) return Response.json({ data: lists[id] ?? [] });
    if (/\/album\//.test(url)) return Response.json(albums.find((a) => a.id === id));
    return Response.json({ data: [] });
  }) as typeof fetch;
}

beforeAll(async () => {
  t = await createTestApp();
});
afterAll(() => t.close());
afterEach(() => {
  globalThis.fetch = realFetch;
  down = false;
});

describe("наповнення каталогу", () => {
  it("обирає популярні студійні альбоми без перевидань, концертів і збірок", () => {
    expect(albumCore("OK Computer (Remastered 2017)")).toBe("ok computer");
    expect(pickAlbums(albums, new Set(), 5).map((a) => a.id)).toEqual([1, 3]);
    expect(pickAlbums(albums, new Set(["news of the world"]), 5).map((a) => a.id)).toEqual([1]);
  });

  it("імпортує пакет, не дублює пісні й ставить у чергу схожих", async () => {
    mock();
    const r = await growCatalog(t.deps, { target: 1000, budgetMs: 40_000 });
    expect(r.added).toMatchObject({ releases: 2, tracks: 3, artists: 1 });
    expect(r).toMatchObject({ stopped: null, queued: 1 });
    const rows = await t.db.select({ title: tracks.title }).from(tracks);
    expect(rows.map((x) => x.title).sort()).toEqual([
      "Bohemian Rhapsody",
      "Love of My Life",
      "We Will Rock You",
    ]);
    const [second] = await t.db.select().from(releases).where(sql`${releases.externalIds}->>'deezer' = '3'`);
    expect(second!.trackCount).toBe(3);
    expect(
      await t.db.select().from(releaseTracks).where(eq(releaseTracks.releaseId, second!.id)),
    ).toHaveLength(3);
    const [a] = await t.db.select().from(artists);
    expect(a).toMatchObject({ name: "Queen", slug: "queen", trackCount: 3 });
    const queue = await t.db.select().from(catalogGrowth);
    expect(queue.map((q) => q.name).sort()).toEqual(["Nirvana", "Quiet Giants"]);
    const found = await t.request("GET", "/v1/search?q=bohemian");
    expect(JSON.stringify(found.body)).toContain("Bohemian Rhapsody");
  });

  it("повторний запуск нічого не дублює", async () => {
    mock();
    await t.db.update(catalogGrowth).set({ done: false, passes: 0 });
    const r = await growCatalog(t.deps, { target: 1000, budgetMs: 5000 });
    expect(r.added.tracks).toBe(0);
  });

  it("мовчання Deezer не закриває виконавця", async () => {
    mock();
    down = true;
    await t.db.update(catalogGrowth).set({ done: false, passes: 0 });
    await growCatalog(t.deps, { target: 1000, budgetMs: 0 });
    const queue = await t.db.select().from(catalogGrowth);
    expect(queue.every((q) => !q.done && q.passes === 1)).toBe(true);
  });

  it("зупиняється на цілі й поступається іншій синхронізації", async () => {
    mock();
    expect((await growCatalog(t.deps, { target: 3 })).stopped).toBe("target");
    const [run] = await t.db.insert(catalogSyncRuns).values({ trigger: "cron" }).returning();
    expect((await growCatalog(t.deps, { target: 1000 })).stopped).toBe("busy");
    await t.db.delete(catalogSyncRuns).where(eq(catalogSyncRuns.id, run!.id));
  });

  it("доступне лише адміністратору", async () => {
    const user = await t.signUp("plain@test.dev");
    expect(
      (await t.request("POST", "/v1/admin/catalog-growth", { cookie: user.cookie, body: {} })).status,
    ).toBe(403);
    expect((await t.request("GET", "/v1/admin/catalog-growth")).status).toBe(401);
  });
});
