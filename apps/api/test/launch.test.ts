/** Те, без чого сайт не можна показувати людям: музика без квоти YouTube, «Пісня дня», відновлення пароля. */
import { tracks } from "@musicdb/db";
import { DAILY_SONGS, dailyNumber, dailySongFor } from "@musicdb/groove";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { clearMemo } from "../src/http/memo";
import { nextMidnight } from "../src/modules/daily/routes";
import { searchVariants } from "../src/modules/discover/variants";
import { dayIn } from "../src/modules/releases-feed/text";
import type { Letter } from "../src/services/mail";
import { createTestApp, seedCatalog, type TestApp } from "./harness";

let t: TestApp;
let trackId = "";
let deezerUp = true;
const letters: Letter[] = [];
const asked: string[] = [];
const realFetch = globalThis.fetch;

beforeAll(async () => {
  t = await createTestApp({}, { send: async (l) => void letters.push(l) });
  const seed = await seedCatalog(t);
  const page = await t.request<{ items: { id: string }[] }>(
    "GET",
    `/v1/artists/${seed.artists.lp.slug}/tracks`,
  );
  trackId = page.body.items[0]!.id;
  await t.db
    .update(tracks)
    .set({ youtubeVideoId: null, audioAssetId: null, isrc: "USWB10002407", externalIds: null })
    .where(eq(tracks.id, trackId));
  globalThis.fetch = (async (input: Parameters<typeof fetch>[0]) => {
    const url = String(input);
    if (!url.includes("api.deezer.com/track/")) return realFetch(input);
    asked.push(url);
    if (!deezerUp) return Response.json({ error: { code: 4 } });
    return Response.json({
      id: 1,
      title: "x",
      duration: 100,
      preview: "https://cdn/preview.mp3",
      artist: { id: 92, name: "Linkin Park" },
      album: { cover_big: "https://cdn/c.jpg" },
    });
  }) as typeof fetch;
});
afterEach(() => {
  deezerUp = true;
  asked.length = 0;
  clearMemo();
});
afterAll(() => {
  globalThis.fetch = realFetch;
  return t.close();
});

describe("відтворення без відео YouTube", () => {
  it("віддає 30-секундний уривок, коли пошук нічого не дав", async () => {
    const r = await t.request("GET", `/v1/tracks/${trackId}/playback`);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ type: "file", preview: true, url: "https://cdn/preview.mp3" });
    expect(asked[0]).toContain("isrc:USWB10002407");
  });

  it("немає й уривка — чесна помилка", async () => {
    deezerUp = false;
    const r = await t.request<{ code: string }>("GET", `/v1/tracks/${trackId}/playback`);
    expect(r.status).toBe(404);
    expect(r.body.code).toBe("not_playable");
  });
});

describe("пошук українською", () => {
  it("знаходить латинські імена за кирилицею", async () => {
    const r = await t.request<{ artists: { name: string }[] }>(
      "GET",
      `/v1/search?q=${encodeURIComponent("Лінкін Парк")}`,
    );
    expect(r.body.artists[0]?.name).toBe("Linkin Park");
    expect(searchVariants("Океан Ельзи")).toEqual(["okean elzy"]);
    expect(searchVariants("Рамштайн")).toEqual(["rammstein"]);
    expect(searchVariants("Nirvana")).toEqual([]);
  });
});

describe("«Пісня дня»", () => {
  const number = () => dailyNumber(dayIn("Europe/Kyiv", new Date()));

  it("уривок не видає назви; відповідь перевіряє сервер", async () => {
    const r = await t.request<Record<string, unknown>>("GET", "/v1/daily");
    expect(r.status).toBe(200);
    expect(Object.keys(r.body).sort()).toEqual(["nextAt", "number", "url"]);
    expect(r.body.number).toBe(number());
    const song = dailySongFor(number());
    const wrong = DAILY_SONGS.find((s) => s.genre !== song.genre && s.artist !== song.artist)!;
    const guess = (songId: number) =>
      t.request("POST", `/v1/daily/${number()}/guess`, { body: { songId } }).then((x) => x.body);
    expect(await guess(song.id)).toEqual({ correct: true, sameArtist: true, sameGenre: true });
    expect(await guess(wrong.id)).toEqual({ correct: false, sameArtist: false, sameGenre: false });
    const answer = await t.request("GET", `/v1/daily/${number()}/answer`);
    expect(answer.body).toMatchObject({ artist: song.artist, title: song.title });
  });

  it("завтрашню пісню не підглянути", async () => {
    expect((await t.request("GET", `/v1/daily/${number() + 1}/answer`)).status).toBe(404);
  });

  it("жодна пісня не повторюється, доки не минуть усі; північ — за Києвом", () => {
    const ids = Array.from({ length: 120 }, (_, i) => dailySongFor(i + 1).id);
    expect(new Set(ids).size).toBe(120);
    expect(nextMidnight("2026-12-23").toISOString()).toBe("2026-12-23T22:00:00.000Z");
    expect(nextMidnight("2027-07-01").toISOString()).toBe("2027-07-01T21:00:00.000Z");
  });
});

describe("відновлення пароля", () => {
  it("лист із посиланням → новий пароль → старі сесії закриті", async () => {
    const { cookie } = await t.signUp("forgot@test.dev");
    const ask = (email: string) =>
      t.request("POST", "/v1/auth/request-password-reset", {
        body: { email, redirectTo: "http://localhost:3000/reset-password" },
      });
    expect((await ask("nobody@test.dev")).status).toBe(200);
    expect(letters).toHaveLength(0);
    expect((await ask("forgot@test.dev")).status).toBe(200);
    expect(letters).toHaveLength(1);
    const token = /reset-password\/([\w-]+)/.exec(letters[0]!.text)?.[1];
    expect(token).toBeTruthy();
    const reset = await t.request("POST", "/v1/auth/reset-password", {
      body: { newPassword: "brand-new-pass", token },
    });
    expect(reset.status).toBe(200);
    expect((await t.request("GET", "/v1/me", { cookie })).status).toBe(401);
    const signIn = (password: string) =>
      t.request("POST", "/v1/auth/sign-in/email", { body: { email: "forgot@test.dev", password } });
    expect((await signIn("password-123")).status).toBe(401);
    expect((await signIn("brand-new-pass")).status).toBe(200);
  });
});
