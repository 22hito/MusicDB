/** Рейтинг «Пісні дня», «Батл тижня», імпорт плейлистів і сповіщення в браузері. */
import { artistFollows, pushSubscriptions, trackArtists, tracks, userFollows, users } from "@musicdb/db";
import {
  DAILY_SONGS,
  dailyNumber,
  dailySongFor,
  stageEnds,
  UA_SONGS,
  WEEKLY_THEMES,
  weekBracket,
  weekNumber,
  weekSongs,
  weekStage,
} from "@musicdb/groove";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { artistKeys, titleKey } from "../src/modules/imports/match";
import { parseLink, videoToSong } from "../src/modules/imports/routes";
import { dayIn } from "../src/modules/releases-feed/text";
import { notify } from "../src/modules/social/notify";
import { knownPushHost, quietUntil, vapidKeys } from "../src/services/push";
import { createTestApp, seedCatalog, type TestApp } from "./harness";

let t: TestApp;
let me: { cookie: string; id: string };
let friend: { cookie: string; id: string };
let shy: { cookie: string; id: string };
let seed: Awaited<ReturnType<typeof seedCatalog>>;
const n = dailyNumber(dayIn("Europe/Kyiv", new Date()));
const right = dailySongFor(n).id;
const wrong = DAILY_SONGS.find((s) => s.artist !== dailySongFor(n).artist)!.id;
const key = (x: string) => `test-player-key-${x}`;

beforeAll(async () => {
  t = await createTestApp();
  seed = await seedCatalog(t);
  me = await t.signUp("me@test.dev");
  friend = await t.signUp("friend@test.dev");
  shy = await t.signUp("shy@test.dev");
  await t.db.update(users).set({ isPrivate: true }).where(eq(users.id, shy.id));
  await t.db.insert(userFollows).values([
    { followerId: me.id, followeeId: friend.id },
    { followerId: me.id, followeeId: shy.id },
  ]);
});
afterAll(() => t.close());

type Stats = { players: number; solved: number[] };
const finish = (tries: number[], player: string, cookie?: string, number = n) =>
  t.request<Stats & { code: string }>("POST", `/v1/daily/${number}/result`, {
    body: { player, tries },
    ...(cookie ? { cookie } : {}),
  });

describe("підсумок «Пісні дня»", () => {
  it("рахує сервер: повтор не додає гравця, гість після входу — та сама людина", async () => {
    expect((await finish([wrong, 0, right], key("a"))).body).toEqual({
      players: 1,
      solved: [0, 0, 1, 0, 0, 0],
    });
    expect((await finish([right], key("a"))).body.players).toBe(1);
    const mine = await finish([wrong, right], key("a"), me.cookie);
    expect(mine.body).toEqual({ players: 1, solved: [0, 1, 0, 0, 0, 0] });
    expect((await finish([0, 0, 0, 0, 0, wrong], key("b"))).body.players).toBe(2);
  });

  it("недограну гру й чужі дні не приймає", async () => {
    expect((await finish([wrong], key("c"))).body.code).toBe("unfinished");
    expect((await finish([right, wrong], key("c"))).body.code).toBe("unfinished");
    expect((await finish([right], key("c"), undefined, n + 1)).body.code).toBe("closed");
  });

  it("рейтинг: я й ті, за ким стежу; закритий профіль — лише взаємно", async () => {
    await finish([right], key("friend"), friend.cookie);
    await finish([right], key("shy-one"), shy.cookie);
    type Board = { items: { user: { id: string }; points: number; days: (number | null)[] }[] };
    const board = () => t.request<Board>("GET", "/v1/daily/board", { cookie: me.cookie });
    const one = (await board()).body.items;
    expect(one.map((r) => [r.user.id, r.points])).toEqual([
      [friend.id, 6],
      [me.id, 5],
    ]);
    expect(one[0]!.days.filter((d) => d !== null)).toEqual([1]);
    await t.db.insert(userFollows).values({ followerId: shy.id, followeeId: me.id });
    expect((await board()).body.items).toHaveLength(3);
    expect((await t.request("GET", "/v1/daily/board")).status).toBe(401);
  });

  it("українська гра — окрема", async () => {
    const song = dailySongFor(n, "ua");
    expect(UA_SONGS.some((s) => s.id === song.id)).toBe(true);
    const r = await t.request("POST", `/v1/daily/${n}/guess?mode=ua`, { body: { songId: song.id } });
    expect(r.body).toMatchObject({ correct: true });
    const stats = await t.request<Stats>("GET", `/v1/daily/${n}/stats?mode=ua`);
    expect(stats.body.players).toBe(0);
  });
});

describe("«Батл тижня»", () => {
  it("вісім різних виконавців для кожної теми; дні складаються в етапи", () => {
    for (let w = 1; w <= WEEKLY_THEMES.length; w++)
      expect(new Set(weekSongs(w).map((s) => s.artist)).size).toBe(8);
    expect([weekNumber("2026-12-23"), weekStage("2026-12-23"), stageEnds("2026-12-23")]).toEqual([
      1,
      0,
      "2026-12-26",
    ]);
    expect([weekStage("2026-12-26"), stageEnds("2026-12-27")]).toEqual([1, "2026-12-28"]);
    expect([weekStage("2026-12-30"), stageEnds("2026-12-30"), weekNumber("2026-12-31")]).toEqual([
      2,
      "2026-12-31",
      2,
    ]);
  });

  it("сітка: проходить пісня з більшістю, нічия — на користь першої", () => {
    const b = weekBracket(
      [
        [1, 3],
        [2, 2],
        [5, 0],
        [0, 1],
        [1, 0],
        [0, 4],
      ],
      2,
    );
    expect(b.slice(4).map((m) => [m.a, m.b, m.winner])).toEqual([
      [1, 2, 1],
      [4, 7, 7],
      [1, 7, null],
    ]);
  });

  it("один голос на людину, його можна змінити; закритий етап не голосує", async () => {
    type W = { stage: number; matches: { votes: number[]; mine: number | null }[] };
    const open = [0, 4, 6][weekStage(dayIn("Europe/Kyiv", new Date()))]!;
    const vote = (choice: number, voter: string, cookie?: string, match = open) =>
      t.request<W & { code: string }>("POST", "/v1/games/weekly/vote", {
        body: { match, choice, voter },
        ...(cookie ? { cookie } : {}),
      });
    expect((await vote(0, key("v1"))).body.matches[open]).toMatchObject({ votes: [1, 0], mine: 0 });
    expect((await vote(1, key("v1"))).body.matches[open]).toMatchObject({ votes: [0, 1], mine: 1 });
    expect((await vote(1, key("v1"), me.cookie)).body.matches[open]!.votes).toEqual([0, 1]);
    expect((await vote(0, key("v2"))).body.matches[open]!.votes).toEqual([1, 1]);
    expect((await vote(0, key("v2"), undefined, open === 6 ? 0 : 6)).body.code).toBe("stage_closed");
  });
});

describe("імпорт плейлиста", () => {
  it("розпізнає посилання й назви відео", () => {
    expect(parseLink("https://music.youtube.com/playlist?list=PLabcdefghijk&si=x")).toEqual({
      kind: "youtube",
      id: "PLabcdefghijk",
    });
    expect(parseLink("https://www.deezer.com/us/playlist/908622995")).toEqual({
      kind: "deezer",
      id: "908622995",
    });
    expect(parseLink("https://open.spotify.com/playlist/37i9")).toEqual({ kind: "spotify" });
    expect(parseLink("https://evil.test/?list=PLabcdefghijk")).toBeNull();
    expect(videoToSong({ id: "1", title: "Numb", channel: "Linkin Park - Topic" })).toEqual({
      artist: "Linkin Park",
      title: "Numb",
    });
    expect(
      videoToSong({ id: "1", title: "Linkin Park - Numb (Official Video)", channel: "Warner" }).artist,
    ).toBe("Linkin Park");
    expect(titleKey("Numb (Official Music Video) [4K]")).toBe(titleKey("Numb - Remastered 2020"));
    expect(titleKey("Numb (Live)")).not.toBe(titleKey("Numb"));
    expect(artistKeys("Рамштайн")).toContain("rammstein");
  });

  it("знаходить пісні каталогу й чесно каже, чого немає", async () => {
    const [song] = await t.db
      .select({ title: tracks.title })
      .from(tracks)
      .innerJoin(trackArtists, eq(trackArtists.trackId, tracks.id))
      .where(eq(trackArtists.artistId, seed.artists.lp.id));
    const r = await t.request<{ items: ({ title: string } | null)[] }>("POST", "/v1/import/match", {
      cookie: me.cookie,
      body: {
        items: [
          { artist: "LINKIN PARK, Jay-Z", title: `${song!.title} (Official Video)` },
          { artist: "Nobody", title: "Nothing" },
        ],
      },
    });
    expect(r.body.items.map((x) => x?.title ?? null)).toEqual([song!.title, null]);
  });

  it("посилання Spotify — зрозуміле пояснення, а не збій", async () => {
    const r = await t.request<{ code: string }>("POST", "/v1/import/read", {
      cookie: me.cookie,
      body: { url: "https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M" },
    });
    expect([r.status, r.body.code]).toEqual([400, "spotify_link"]);
  });
});

describe("сповіщення в браузері", () => {
  it("лише відомі сервери; ключ сталий; уночі чекає ранку", () => {
    expect(knownPushHost("https://fcm.googleapis.com/fcm/send/x")).toBe(true);
    expect(knownPushHost("https://fcm.googleapis.com.evil.test/x")).toBe(false);
    expect(knownPushHost("https://169.254.169.254/x")).toBe(false);
    expect(knownPushHost("http://fcm.googleapis.com/x")).toBe(false);
    expect(vapidKeys(t.deps.env).publicKey).toHaveLength(87);
    const night = new Date("2026-12-24T00:30:00Z");
    expect(quietUntil("Europe/Kyiv", night).toISOString()).toBe("2026-12-24T07:00:00.000Z");
    const day = new Date("2026-12-24T12:00:00Z");
    expect(quietUntil("Europe/Kyiv", day)).toBe(day);
  });

  it("новий реліз стає в чергу для підписаного браузера; вимкнули — тиша", async () => {
    const body = {
      endpoint: "https://fcm.googleapis.com/fcm/send/abc",
      p256dh: "B".repeat(87),
      auth: "a".repeat(22),
      zone: "Europe/Kyiv",
    };
    expect((await t.request("PUT", "/v1/me/push", { cookie: me.cookie, body })).status).toBeLessThan(300);
    const bad = { ...body, endpoint: "https://evil.test/x" };
    expect((await t.request("PUT", "/v1/me/push", { cookie: me.cookie, body: bad })).status).toBe(400);
    await t.db.insert(artistFollows).values({ userId: me.id, artistId: seed.artists.lp.id });
    const release = {
      type: "new_release" as const,
      entityType: "release",
      entityId: "r1",
      data: { title: "From Zero", artists: "Linkin Park" },
    };
    await notify(t.deps, [me.id, friend.id], release);
    const sent = t.jobs.queued.filter((j) => j.queue === "push.send");
    expect(sent).toHaveLength(1);
    expect(sent[0]!.payload).toMatchObject({
      endpoints: [body.endpoint],
      message: { title: "Linkin Park", body: "Новий реліз: From Zero", url: "/album/r1" },
    });
    await t.request("POST", "/v1/me/push/off", { cookie: me.cookie, body: { endpoint: body.endpoint } });
    expect(await t.db.select().from(pushSubscriptions)).toHaveLength(0);
  });
});
