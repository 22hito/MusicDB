/** Дні релізів у часовому поясі відвідувача й єдині назви жанрів. */
import {
  announcementArtists,
  artists,
  genres,
  releaseAnnouncements,
  releaseArtists,
  releases,
  releaseTracks,
  trackArtists,
  trackGenres,
  tracks,
} from "@musicdb/db";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { mergeGenreAliases } from "../src/modules/catalog/genre-merge";
import { isAudiobook } from "../src/modules/catalog/genre-names";
import { findOrCreateGenres } from "../src/modules/catalog/write";
import { createTestApp, type TestApp } from "./harness";

let t: TestApp;
let artistId: string;

beforeAll(async () => {
  t = await createTestApp();
  const [a] = await t.deps.db
    .insert(artists)
    .values({ name: "Zone", normalizedName: "zone", slug: "zone" })
    .returning();
  artistId = a!.id;
});
afterAll(() => t.close());
afterEach(() => vi.useRealTimers());

async function release(title: string, date: string, genre?: string) {
  const db = t.deps.db;
  const [r] = await db
    .insert(releases)
    .values({ title, type: "album", releaseDate: date, trackCount: 1 })
    .returning();
  const [x] = await db
    .insert(tracks)
    .values({ title, durationMs: 1000, source: "catalog", status: "published" })
    .returning();
  await db.insert(releaseArtists).values({ releaseId: r!.id, artistId });
  await db.insert(trackArtists).values({ trackId: x!.id, artistId });
  await db.insert(releaseTracks).values({ releaseId: r!.id, trackId: x!.id });
  if (genre) {
    const [g] = await findOrCreateGenres(db, [genre]);
    await db.insert(trackGenres).values({ trackId: x!.id, genreId: g! });
  }
  return x!.id;
}

const titles = async (path: string, zone?: string) => {
  const res = await t.app.request(path, { headers: zone ? { "x-timezone": zone } : {} });
  expect(res.status).toBe(200);
  return ((await res.json()) as { items: { title: string }[] }).items.map((x) => x.title);
};

describe("дні релізів у поясі відвідувача", () => {
  it("новий реліз видно, коли в людини настав його день", async () => {
    await release("Midnight", "2027-05-14");
    // 22:30 за Гринвічем 13 травня: у Києві вже 14-те, у Нью-Йорку ще 13-те.
    vi.useFakeTimers({ now: new Date("2027-05-13T22:30:00Z"), toFake: ["Date"] });
    expect(await titles("/v1/releases?limit=20", "Europe/Kyiv")).toContain("Midnight");
    expect(await titles("/v1/releases?limit=20", "America/New_York")).not.toContain("Midnight");
    // Без пояса вважаємо, що людина в Україні; вигаданий пояс — те саме.
    expect(await titles("/v1/releases?limit=20")).toContain("Midnight");
    expect(await titles("/v1/releases?limit=20", "Mars/Olympus")).toContain("Midnight");
  });

  it("анонс зникає зі «Скоро», коли день минув саме в людини", async () => {
    const db = t.deps.db;
    const add = async (title: string, date: string, status: "upcoming" | "released") => {
      const [row] = await db
        .insert(releaseAnnouncements)
        .values({
          title,
          releaseDate: date,
          artistCredit: "Zone",
          source: "manual",
          dedupeKey: title,
          status,
        })
        .returning();
      await db.insert(announcementArtists).values({ announcementId: row!.id, artistId });
    };
    await add("Today", "2027-05-14", "upcoming");
    await add("Already out in Europe", "2027-05-14", "released");
    vi.useFakeTimers({ now: new Date("2027-05-15T02:00:00Z"), toFake: ["Date"] });
    // У Лос-Анджелесі ще 14-те: анонс на сьогодні лишається.
    expect(await titles("/v1/announcements?limit=20", "America/Los_Angeles")).toEqual(["Today"]);
    expect(await titles("/v1/announcements?limit=20", "Europe/Kyiv")).toEqual([]);
    // А 13-го в Лос-Анджелесі реліз, що вже вийшов у Європі, для людини ще попереду.
    vi.setSystemTime(new Date("2027-05-14T03:00:00Z"));
    expect((await titles("/v1/announcements?limit=20", "America/Los_Angeles")).sort()).toEqual([
      "Already out in Europe",
      "Today",
    ]);
  });
});

describe("назви жанрів", () => {
  it("нові назви одразу зводяться до єдиної", async () => {
    const [a] = await findOrCreateGenres(t.deps.db, ["Klassik"]);
    const [b] = await findOrCreateGenres(t.deps.db, ["Classical"]);
    expect(a).toBe(b);
  });

  it("старі дублі зливаються, пісні й адреси не губляться", async () => {
    const db = t.deps.db;
    const [old] = await db.insert(genres).values({ name: "latin musik", slug: "latin-musik" }).returning();
    const both = await release("Both", "2020-01-01", "latin");
    const one = await release("One", "2020-01-01");
    await db.insert(trackGenres).values([
      { trackId: both, genreId: old!.id },
      { trackId: one, genreId: old!.id },
    ]);
    expect(await mergeGenreAliases(db)).toBe(1);
    expect(await mergeGenreAliases(db)).toBe(0);
    const res = await t.app.request("/v1/genres/latin-musik");
    expect(await res.json()).toMatchObject({ name: "latin", slug: "latin", trackCount: 2 });
  });

  it("аудіокниги не потрапляють у новинки", async () => {
    expect(isAudiobook(["Hörbücher"])).toBe(true);
    expect(isAudiobook(["Hörbücher", "Pop"])).toBe(false);
    expect(isAudiobook([])).toBe(false);
    await release("Folge 199", "2027-05-01", "Hörbücher");
    await release("Album", "2027-05-01", "Pop");
    vi.useFakeTimers({ now: new Date("2027-05-02T12:00:00Z"), toFake: ["Date"] });
    const list = await titles("/v1/releases?limit=50");
    expect(list).toContain("Album");
    expect(list).not.toContain("Folge 199");
  });
});
