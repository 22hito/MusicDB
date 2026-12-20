import {
  announcementReminders,
  artists,
  catalogSyncRuns,
  notifications,
  releaseAnnouncements,
  releases,
  tracks,
} from "@musicdb/db";
import { and, eq, sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { runReleaseSync } from "../src/modules/releases-feed/sync";
import { dedupeKey, parsePartialDate, primaryArtist } from "../src/modules/releases-feed/text";
import { createTestApp, seedCatalog, type TestApp } from "./harness";

const TODAY = "2027-01-10";

let t: TestApp;
let seed: Awaited<ReturnType<typeof seedCatalog>>;
let fan: { cookie: string; id: string };
let waiter: { cookie: string; id: string };
const realFetch = globalThis.fetch;

/** Відповіді зовнішніх джерел: url → JSON. Невідоме — порожньо. */
let routes: [RegExp, unknown][] = [];
function mockExternal() {
  globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
    const url = String(input);
    for (const [re, body] of routes) if (re.test(url)) return Response.json(body);
    if (/deezer|itunes|listenbrainz/.test(url))
      return Response.json({ data: [], results: [], payload: { releases: [] } });
    return realFetch(input);
  }) as typeof fetch;
}

const deezerAlbum = (id: number, title: string, date: string, artist = { id: 92, name: "Linkin Park" }) => ({
  id,
  title,
  release_date: date,
  record_type: "album",
  cover_xl: `https://cdn/${id}.jpg`,
  label: "Warner",
  upc: `0${id}`,
  genres: { data: [{ name: "Rock" }] },
  contributors: [{ ...artist, role: "Main" }],
  artist,
});
const deezerTracks = (prefix: string, n: number, artist = { id: 92, name: "Linkin Park" }) => ({
  data: Array.from({ length: n }, (_, i) => ({
    id: Number(`${prefix}${i}`),
    title: `${prefix} track ${i + 1}`,
    isrc: `ISRC${prefix}${i}`,
    duration: 180 + i,
    track_position: i + 1,
    disk_number: 1,
    artist,
  })),
});

beforeAll(async () => {
  t = await createTestApp();
  seed = await seedCatalog(t);
  await t.db
    .update(artists)
    .set({ externalIds: { deezer: "92" } })
    .where(eq(artists.id, seed.artists.lp.id));
  fan = await t.signUp("fan@test.dev");
  waiter = await t.signUp("waiter@test.dev");
  await t.request("PUT", `/v1/me/following/artists/${seed.artists.lp.id}`, { cookie: fan.cookie });
});
afterAll(() => t.close());
afterEach(() => {
  globalThis.fetch = realFetch;
  routes = [];
});

describe("допоміжне", () => {
  it("ключ дедуплікації однаковий для Deezer, Apple Music і MusicBrainz", () => {
    expect(dedupeKey("Linkin Park", "From Zero (Deluxe Edition)")).toBe(
      dedupeKey("linkin  park", "From Zero"),
    );
    expect(dedupeKey("Björk", "Fossora - Single")).toBe("bjork|fossora");
    expect(primaryArtist("Kendrick Lamar & SZA")).toBe("Kendrick Lamar");
  });
  it("неточні дати", () => {
    expect(parsePartialDate("2027-03")).toEqual({ date: "2027-03-01", precision: "month" });
    expect(parsePartialDate("2027")).toEqual({ date: "2027-01-01", precision: "year" });
    expect(parsePartialDate("2027-03-14")).toEqual({ date: "2027-03-14", precision: "day" });
  });
});

describe("синхронізація релізів", () => {
  it("імпортує свіжий реліз виконавця, створює анонс і сповіщає підписника", async () => {
    routes = [
      [
        /api\.deezer\.com\/artist\/92\/albums/,
        {
          data: [
            deezerAlbum(9001, "Future Hymns", "2027-02-20"),
            deezerAlbum(9002, "Fresh Wounds", "2027-01-05"),
            deezerAlbum(9003, "Old Classic", "2010-01-01"),
          ],
        },
      ],
      [/api\.deezer\.com\/album\/9002\/tracks/, deezerTracks("90", 3)],
      [/api\.deezer\.com\/album\/9002$/, deezerAlbum(9002, "Fresh Wounds", "2027-01-05")],
    ];
    mockExternal();
    const run = await runReleaseSync(t.deps, { trigger: "test", today: TODAY, budgetMs: 60_000 });
    expect(run?.status).toBe("done");
    expect(run?.stats).toMatchObject({ releasesImported: 1, tracksImported: 3, announcementsCreated: 1 });

    const [fresh] = await t.db
      .select()
      .from(releases)
      .where(sql`${releases.externalIds}->>'deezer' = '9002'`);
    expect(fresh).toMatchObject({
      title: "Fresh Wounds",
      trackCount: 3,
      label: "Warner",
      coverUrl: "https://cdn/9002.jpg",
    });
    // Старий реліз (2010) не імпортується — лише нове за 45 днів.
    const old = await t.db.select().from(releases).where(sql`${releases.externalIds}->>'deezer' = '9003'`);
    expect(old).toHaveLength(0);
    // Виконавець той самий, що в каталозі (за id Deezer), а не дублікат.
    const credited = await t.db.select().from(tracks).where(eq(tracks.isrc, "ISRC900"));
    expect(credited[0]?.primaryReleaseId).toBe(fresh!.id);

    const mine = await t.db.select().from(notifications).where(eq(notifications.userId, fan.id));
    expect(mine.map((n) => n.type).sort()).toEqual(["new_release", "release_announced"]);
  });

  it("повторний запуск нічого не дублює, але дописує треки, що з'явилися пізніше", async () => {
    routes = [
      [
        /api\.deezer\.com\/artist\/92\/albums/,
        {
          data: [
            deezerAlbum(9001, "Future Hymns", "2027-02-20"),
            deezerAlbum(9002, "Fresh Wounds", "2027-01-05"),
          ],
        },
      ],
      [/api\.deezer\.com\/album\/9002\/tracks/, deezerTracks("90", 4)],
    ];
    mockExternal();
    await t.db.update(artists).set({ releasesSyncedAt: null });
    const run = await runReleaseSync(t.deps, { trigger: "test", today: TODAY });
    expect(run?.stats).toMatchObject({ releasesImported: 0, announcementsCreated: 0, tracksImported: 1 });
    const [fresh] = await t.db
      .select()
      .from(releases)
      .where(sql`${releases.externalIds}->>'deezer' = '9002'`);
    expect(fresh?.trackCount).toBe(4);
    const anns = await t.db.select().from(releaseAnnouncements);
    expect(anns).toHaveLength(1);
  });

  it("API: анонси, нагадування, календар, сторінка виконавця", async () => {
    const list = await t.request<{ items: { id: string; title: string; artists: { id: string }[] }[] }>(
      "GET",
      "/v1/announcements",
    );
    // Дата анонсу (2027-02-20) у майбутньому і для справжнього «сьогодні».
    expect(list.status).toBe(200);
    const ann = list.body.items.find((a) => a.title === "Future Hymns")!;
    expect(ann.artists[0]!.id).toBe(seed.artists.lp.id);

    expect((await t.request("PUT", `/v1/announcements/${ann.id}/reminder`)).status).toBe(401);
    const on = await t.request<{ reminded: boolean; reminderCount: number }>(
      "PUT",
      `/v1/announcements/${ann.id}/reminder`,
      { cookie: waiter.cookie },
    );
    expect(on.body).toEqual({ reminded: true, reminderCount: 1 });

    const reminded = await t.request<{ items: unknown[] }>("GET", "/v1/announcements?scope=reminded", {
      cookie: waiter.cookie,
    });
    expect(reminded.body.items).toHaveLength(1);
    const following = await t.request<{ items: unknown[] }>("GET", "/v1/announcements?scope=following", {
      cookie: fan.cookie,
    });
    expect(following.body.items).toHaveLength(1);

    const cal = await t.request<{ days: { date: string; announcements: unknown[]; releases: unknown[] }[] }>(
      "GET",
      "/v1/releases/calendar?month=2027-02",
    );
    expect(cal.body.days.find((d) => d.date === "2027-02-20")?.announcements).toHaveLength(1);
    const jan = await t.request<{ days: { date: string; releases: unknown[] }[] }>(
      "GET",
      "/v1/releases/calendar?month=2027-01",
    );
    expect(jan.body.days.find((d) => d.date === "2027-01-05")?.releases).toHaveLength(1);

    const artist = await t.request<{ upcoming: { id: string }[] }>(
      "GET",
      `/v1/artists/${seed.artists.lp.id}`,
    );
    expect(artist.body.upcoming.map((a) => a.id)).toEqual([ann.id]);

    const detail = await t.request<{ viewer: { reminded: boolean } }>("GET", `/v1/announcements/${ann.id}`, {
      cookie: waiter.cookie,
    });
    expect(detail.body.viewer).toEqual({ reminded: true });
  });

  it("у день виходу анонс імпортується, стає «вийшло» і нагадує тим, хто чекав", async () => {
    routes = [
      [/api\.deezer\.com\/album\/9001\/tracks/, deezerTracks("91", 2)],
      [/api\.deezer\.com\/album\/9001$/, deezerAlbum(9001, "Future Hymns", "2027-02-20")],
    ];
    mockExternal();
    const run = await runReleaseSync(t.deps, { trigger: "test", today: "2027-02-20", artistLimit: 0 });
    expect(run?.stats?.announcementsReleased).toBe(1);
    const [ann] = await t.db
      .select()
      .from(releaseAnnouncements)
      .where(eq(releaseAnnouncements.title, "Future Hymns"));
    expect(ann?.status).toBe("released");
    expect(ann?.releaseId).toBeTruthy();
    const got = await t.db
      .select()
      .from(notifications)
      .where(and(eq(notifications.userId, waiter.id), eq(notifications.type, "new_release")));
    expect(got).toHaveLength(1);
    expect(got[0]?.entityId).toBe(ann?.releaseId);
    expect(await t.db.select().from(announcementReminders)).toHaveLength(1);
  });

  it("ListenBrainz: світова новинка потрапляє в каталог з новим виконавцем, майбутнє виконавця каталогу — анонс", async () => {
    await t.db
      .update(artists)
      .set({ externalIds: { musicbrainz: "mb-bmth" } })
      .where(eq(artists.id, seed.artists.bmth.id));
    const fresh = (over: Record<string, unknown>) => ({
      artist_mbids: [],
      caa_id: null,
      caa_release_mbid: null,
      listen_count: 0,
      release_group_primary_type: "Album",
      release_mbid: `rel-${Math.random()}`,
      release_group_mbid: `rg-${Math.random()}`,
      ...over,
    });
    routes = [
      // Популярність: лише виконавці з топу ListenBrainz потрапляють у «світові новинки».
      [/stats\/sitewide\/artists/, { payload: { artists: [{ artist_mbid: "mb-nova" }] } }],
      [
        /fresh-releases\/\?.*future=true/,
        {
          payload: {
            releases: [
              fresh({
                artist_credit_name: "Bring Me The Horizon",
                artist_mbids: ["mb-bmth"],
                release_name: "Post Human: Nex Gen II",
                release_date: "2027-03",
              }),
            ],
          },
        },
      ],
      [
        /fresh-releases\/\?.*past=true/,
        {
          payload: {
            releases: [
              fresh({
                artist_credit_name: "Nova Owls",
                artist_mbids: ["mb-nova"],
                release_name: "Night Shift",
                release_date: "2027-01-08",
                listen_count: 5000,
              }),
            ],
          },
        },
      ],
      [
        /search\/album/,
        {
          data: [
            {
              id: 7700,
              title: "Night Shift",
              release_date: "2027-01-08",
              artist: { id: 77, name: "Nova Owls" },
            },
          ],
        },
      ],
      [/api\.deezer\.com\/album\/7700\/tracks/, deezerTracks("77", 2, { id: 77, name: "Nova Owls" })],
      [
        /api\.deezer\.com\/album\/7700$/,
        deezerAlbum(7700, "Night Shift", "2027-01-08", { id: 77, name: "Nova Owls" }),
      ],
    ];
    mockExternal();
    const run = await runReleaseSync(t.deps, { trigger: "test", today: TODAY, artistLimit: 0 });
    expect(run?.stats?.releasesImported).toBe(1);
    const [nova] = await t.db.select().from(artists).where(eq(artists.name, "Nova Owls"));
    expect(nova).toMatchObject({ trackCount: 2, externalIds: { deezer: "77" } });
    const [nex] = await t.db
      .select()
      .from(releaseAnnouncements)
      .where(eq(releaseAnnouncements.title, "Post Human: Nex Gen II"));
    expect(nex).toMatchObject({ datePrecision: "month", releaseDate: "2027-03-01", source: "listenbrainz" });
  });

  it("журнал у адмінці, cron лише з секретом", async () => {
    const runs = await t.db.select().from(catalogSyncRuns);
    expect(runs.length).toBeGreaterThanOrEqual(4);
    expect((await t.request("GET", "/v1/cron/release-sync")).status).toBe(403);
    const admin = await t.signUp("admin@test.dev");
    const journal = await t.request<{ items: { status: string }[] }>("GET", "/v1/admin/release-sync/runs", {
      cookie: admin.cookie,
    });
    expect(journal.status).toBe(200);
    expect(journal.body.items[0]?.status).toBe("done");
  });
});
