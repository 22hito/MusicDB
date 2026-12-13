/** Sitemap: лише публічне, стабільний порядок, сторінки за offset/limit. */
import { tracks } from "@musicdb/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { clearMemo } from "../src/http/memo";
import { createTestApp, seedCatalog, type TestApp } from "./harness";

type SitemapPage = { total: number; items: { key: string; updatedAt: string | null }[] };

let t: TestApp;
let s: Awaited<ReturnType<typeof seedCatalog>>;

beforeAll(async () => {
  t = await createTestApp();
  s = await seedCatalog(t);
});
afterAll(() => t.close());

describe("sitemap", () => {
  it("пісні — лише опубліковані, з датою зміни", async () => {
    await t.db.update(tracks).set({ status: "hidden" }).where(eq(tracks.id, s.tracks.obiimy.id));
    clearMemo();
    const res = await t.request<SitemapPage>("GET", "/v1/sitemap/tracks");
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(5);
    expect(res.body.items.map((i) => i.key)).not.toContain(s.tracks.obiimy.id);
    expect(res.body.items.every((i) => i.updatedAt && !Number.isNaN(Date.parse(i.updatedAt)))).toBe(true);
    expect(res.headers.get("cache-control")).toContain("max-age=3600");
  });

  it("виконавці — за slug і лише ті, в кого є опубліковані пісні", async () => {
    clearMemo();
    const res = await t.request<SitemapPage>("GET", "/v1/sitemap/artists");
    // Єдина пісня «Океан Ельзи» прихована в попередньому тесті.
    expect(res.body.items.map((i) => i.key).sort()).toEqual(["bring-me-the-horizon", "linkin-park"]);
  });

  it("альбоми й жанри", async () => {
    clearMemo();
    const albums = await t.request<SitemapPage>("GET", "/v1/sitemap/albums");
    expect(albums.body.items.map((i) => i.key).sort()).toEqual(
      [s.releases.meteora.id, s.releases.sempiternal.id].sort(),
    );
    const genres = await t.request<SitemapPage>("GET", "/v1/sitemap/genres");
    // rock лишився завдяки «Numb», хоч «Обійми» приховано.
    expect(genres.body.items.map((i) => i.key).sort()).toEqual(["metalcore", "nu-metal", "rock"]);
  });

  it("сторінки за offset/limit не перетинаються", async () => {
    clearMemo();
    const a = await t.request<SitemapPage>("GET", "/v1/sitemap/tracks?limit=2");
    const b = await t.request<SitemapPage>("GET", "/v1/sitemap/tracks?limit=2&offset=2");
    const c = await t.request<SitemapPage>("GET", "/v1/sitemap/tracks?limit=2&offset=4");
    const all = [...a.body.items, ...b.body.items, ...c.body.items].map((i) => i.key);
    expect(all).toHaveLength(5);
    expect(new Set(all).size).toBe(5);
  });

  it("невідомий розділ — 422; приватні плейлисти не потрапляють", async () => {
    expect((await t.request("GET", "/v1/sitemap/users")).status).toBe(422);
    const res = await t.request<SitemapPage>("GET", "/v1/sitemap/playlists");
    expect(res.body).toEqual({ total: 0, items: [] });
  });
});
