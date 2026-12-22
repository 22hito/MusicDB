import { artists } from "@musicdb/db";
import { EAR_GENRES } from "@musicdb/groove";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { clearMemo } from "../src/http/memo";
import { ADMIN_EMAIL, createTestApp, seedCatalog, type TestApp } from "./harness";

let t: TestApp;
let seed: Awaited<ReturnType<typeof seedCatalog>>;
const realFetch = globalThis.fetch;
const known = EAR_GENRES[0]!.songs[0]![0];
let title = "";
let answer = true;
let admin = "";

beforeAll(async () => {
  t = await createTestApp();
  seed = await seedCatalog(t);
  await t.db
    .update(artists)
    .set({ externalIds: { deezer: "92" } })
    .where(eq(artists.id, seed.artists.lp.id));
  admin = (await t.signUp(ADMIN_EMAIL)).cookie;
  const page = await t.request("GET", `/v1/artists/${seed.artists.lp.slug}/tracks`);
  title = (page.body as { items?: { title: string }[] }).items?.[0]?.title ?? "";
  globalThis.fetch = (async (input: Parameters<typeof fetch>[0]) => {
    const url = String(input);
    if (!url.includes("api.deezer.com/track/")) return realFetch(input);
    if (!answer) return Response.json({ error: { code: 4 } });
    return Response.json({
      id: known,
      title: `${title.toUpperCase()} (Remastered)`,
      title_short: title.toUpperCase(),
      duration: 100,
      preview: "https://cdn/preview.mp3",
      artist: { id: 92, name: "Linkin Park" },
      album: { cover_big: "https://cdn/c.jpg" },
    });
  }) as typeof fetch;
});
afterEach(() => {
  answer = true;
  clearMemo();
});
afterAll(() => {
  globalThis.fetch = realFetch;
  return t.close();
});

type Body = { items: { id: number; url: string; track: { title: string } | null }[] };

describe("уривки для тесту на слух", () => {
  it("віддає уривок і цю ж пісню з каталогу; чужі id ігнорує", async () => {
    expect(title).not.toBe("");
    const r = await t.request("GET", `/v1/lab/excerpts?ids=${known},1`, { cookie: admin });
    expect(r.status).toBe(200);
    const { items } = r.body as Body;
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id: known, url: "https://cdn/preview.mp3", track: { title } });
  });

  it("поки розділ у роботі — лише для адмінів", async () => {
    const url = `/v1/lab/excerpts?ids=${known}`;
    expect((await t.request("GET", url)).status).toBe(401);
    const fan = await t.signUp("lab-fan@test.dev");
    expect((await t.request("GET", url, { cookie: fan.cookie })).status).toBe(403);
  });

  it("мовчання Deezer — порожній список, а не помилка; зіпсований запит відхилено", async () => {
    answer = false;
    expect((await t.request("GET", `/v1/lab/excerpts?ids=${known}`, { cookie: admin })).body).toEqual({
      items: [],
    });
    expect((await t.request("GET", "/v1/lab/excerpts?ids=1;drop", { cookie: admin })).status).toBe(422);
  });
});
