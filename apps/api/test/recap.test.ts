/** «Мій рік у N'Owl»: межі року в часовому поясі, топи, місяці, перша пісня, нові виконавці, характер. */
import type { YearRecap } from "@musicdb/contracts";
import { plays, trackRatings } from "@musicdb/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { persona } from "../src/modules/me/recap";
import { createTestApp, seedCatalog, type TestApp } from "./harness";

let t: TestApp;
let s: Awaited<ReturnType<typeof seedCatalog>>;
let user: { cookie: string; id: string };

const KYIV = "Europe/Kyiv";

beforeAll(async () => {
  t = await createTestApp();
  s = await seedCatalog(t);
  user = await t.signUp("recap@test.dev");
  const at = (iso: string) => new Date(iso);
  const play = (trackId: string, iso: string, ms = 180_000) => ({
    userId: user.id,
    trackId,
    msPlayed: ms,
    playedAt: at(iso),
  });
  await t.db.insert(plays).values([
    // 2024: Linkin Park уже знайомі — у 2025 вони не «нові».
    play(s.tracks.numb.id, "2024-06-01T12:00:00Z"),
    // 31.12.2024 23:30 за Києвом — ще 2024 рік.
    play(s.tracks.moses.id, "2024-12-31T21:30:00Z"),
    // 01.01.2025 00:30 за Києвом (31.12 22:30 UTC) — перша пісня 2025 у Києві, але 2024 рік за UTC.
    play(s.tracks.faint.id, "2024-12-31T22:30:00Z"),
    // Нічні прослуховування (23:00–02:00 за Києвом), березень.
    play(s.tracks.numb.id, "2025-03-10T21:00:00Z"),
    play(s.tracks.numb.id, "2025-03-10T22:00:00Z"),
    play(s.tracks.numb.id, "2025-03-10T23:00:00Z"),
    play(s.tracks.faint.id, "2025-03-11T00:00:00Z"),
    // Денні — липень.
    play(s.tracks.moses.id, "2025-07-04T10:00:00Z", 240_000),
    play(s.tracks.obiimy.id, "2025-07-05T11:00:00Z", 240_000),
    // 2026 — не входить.
    play(s.tracks.heart.id, "2026-01-02T12:00:00Z"),
  ]);
  await t.db.insert(trackRatings).values({
    userId: user.id,
    trackId: s.tracks.numb.id,
    score: 90,
    createdAt: at("2025-05-01T10:00:00Z"),
  });
});
afterAll(() => t.close());

const recap = async (year: number, tz?: string) =>
  t.request<YearRecap>("GET", `/v1/me/recap/${year}${tz ? `?tz=${encodeURIComponent(tz)}` : ""}`, {
    cookie: user.cookie,
  });

describe("мій рік", () => {
  it("рахує календарний рік у часовому поясі користувача", async () => {
    const res = await recap(2025, KYIV);
    expect(res.status).toBe(200);
    const r = res.body;
    expect(r.year).toBe(2025);
    expect(r.totals.plays).toBe(7);
    expect(r.totals.tracks).toBe(4);
    expect(r.totals.activeDays).toBe(5); // 01.01, 10.03, 11.03, 04.07, 05.07 (за Києвом)
    expect(r.totals.ratings).toBe(1);
    expect(r.firstTrack?.track.id).toBe(s.tracks.faint.id);

    // За UTC ця пісня — ще 2024 рік, тож перша в 2025 інша, а прослуховувань на одне менше.
    const utc = (await recap(2025)).body;
    expect(utc.totals.plays).toBe(6);
    expect(utc.firstTrack?.track.id).toBe(s.tracks.numb.id);
  });

  it("топи, місяці й піковий день", async () => {
    const r = (await recap(2025, KYIV)).body;
    expect(r.topTracks[0]).toMatchObject({ track: { id: s.tracks.numb.id }, plays: 3 });
    expect(r.topArtists[0]).toMatchObject({ artist: { id: s.artists.lp.id }, plays: 5, minutes: 15 });
    expect(r.topGenres[0]!.genre.slug).toBe("nu-metal");
    expect(r.byMonth).toHaveLength(12);
    expect(r.byMonth[0]).toBe(3); // 01.01 — одна пісня по 3 хв
    expect(r.byMonth[2]).toBe(12); // березень: 4 × 3 хв
    expect(r.byMonth[6]).toBe(8); // липень: 2 × 4 хв
    // 10.03 за Києвом: 23:00, 00:00 (вже 11.03)… — піковий день 11.03 (три пісні після півночі).
    expect(r.peakDay).toEqual({ date: "2025-03-11", plays: 3 });
  });

  it("нові для себе виконавці — ті, кого вперше почули цього року", async () => {
    const r = (await recap(2025, KYIV)).body;
    // LP і BMTH звучали ще в 2024-му; новий лише «Океан Ельзи».
    expect(r.newArtists).toBe(1);
    expect(r.totals.artists).toBe(3);
  });

  it("частки й характер слухача", async () => {
    const r = (await recap(2025, KYIV)).body;
    // 00:30 (01.01), 23:00, 00:00, 01:00, 02:00 — 5 із 7 уночі.
    expect(r.nightShare).toBe(71);
    expect(r.topArtistShare).toBe(71);
    // Замало прослуховувань для яскравого характеру.
    expect(r.persona).toBe("steady");
    expect(r.personaValue).toBe(0);
  });

  it("порожній рік і доступ лише з входом", async () => {
    const empty = (await recap(2023, KYIV)).body;
    expect(empty.totals.plays).toBe(0);
    expect(empty.topTracks).toEqual([]);
    expect(empty.peakDay).toBeNull();
    expect(empty.firstTrack).toBeNull();
    expect((await t.request("GET", "/v1/me/recap/2025")).status).toBe(401);
    expect((await t.request("GET", "/v1/me/recap/1999", { cookie: user.cookie })).status).toBe(422);
  });
});

describe("характер слухача", () => {
  const base = {
    plays: 500,
    nightShare: 10,
    morningShare: 10,
    topArtistShare: 10,
    artists: 40,
    newArtists: 10,
    genres: 6,
  };
  it("кожна умова й пріоритет", () => {
    expect(persona(base)).toBe("steady");
    expect(persona({ ...base, nightShare: 40 })).toBe("nightOwl");
    expect(persona({ ...base, morningShare: 45 })).toBe("earlyBird");
    expect(persona({ ...base, topArtistShare: 35 })).toBe("loyal");
    expect(persona({ ...base, newArtists: 30 })).toBe("explorer");
    expect(persona({ ...base, genres: 14 })).toBe("genreHopper");
    expect(persona({ ...base, nightShare: 40, topArtistShare: 50 })).toBe("nightOwl");
    expect(persona({ ...base, plays: 5, nightShare: 90 })).toBe("steady");
  });
});
