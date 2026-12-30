/** Готовий список світових концертів і впізнавання їхніх виконавців у каталозі. */
import { artists, type Database, normalizeName, releaseArtists, releases } from "@musicdb/db";
import { and, eq, gt, inArray, or, sql } from "drizzle-orm";
import { baseTitle, deezer } from "../releases-feed/sources";
import type { WorldArtist, WorldFile } from "./world-file";

const FILE = "https://github.com/22hito/MusicDB/releases/download/world-concerts/world-concerts.json";

export async function worldFile(): Promise<WorldFile> {
  const res = await fetch(FILE, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`world-concerts ${res.status}`);
  return (await res.json()) as WorldFile;
}

const mbidOf = sql<string | null>`${artists.externalIds}->>'musicbrainz'`;

/**
 * MBID → виконавець каталогу. Самого імені замало: «Rome» — це і дует з Люксембургу, і Sublime with Rome. Тому далі
 * потрібен доказ: той самий номер Deezer або спільний альбом на його сторінці там. Сторінки ніхто не знає — вистачить
 * тієї самої країни чи імені з кількох слів. Знайдене запам'ятовуємо, тож удруге Deezer не питаємо.
 */
export async function worldArtists(db: Database, people: Record<string, WorldArtist>, deadline: number) {
  const out = new Map<string, string>();
  const ids = Object.keys(people);
  if (!ids.length) return out;
  const rows = await db
    .select({
      id: artists.id,
      name: artists.normalizedName,
      country: artists.country,
      mbid: mbidOf,
      // Номер Deezer пишуть і синхронізація релізів, і посилання зі сторінки артиста.
      deezer: sql<string | null>`coalesce(${artists.externalIds}->>'deezer', (
        select substring(l->>'url' from 'deezer\\.com/(?:[a-z]{2}/)?artist/(\\d+)')
        from jsonb_array_elements(case when jsonb_typeof(${artists.links}) = 'array' then ${artists.links} else '[]'::jsonb end) l
        where l->>'kind' = 'deezer' limit 1))`,
    })
    .from(artists)
    .where(
      and(
        gt(artists.trackCount, 0),
        or(
          inArray(mbidOf, ids),
          inArray(artists.normalizedName, [...new Set(ids.map((id) => normalizeName(people[id]!.name)))]),
        ),
      ),
    )
    .orderBy(sql`${artists.trackCount} desc`);
  for (const r of rows) if (r.mbid && people[r.mbid]) out.set(r.mbid, r.id);

  const save = async (mbid: string, artistId: string) => {
    out.set(mbid, artistId);
    await db
      .update(artists)
      .set({
        externalIds: sql`coalesce(${artists.externalIds}, '{}'::jsonb) || ${JSON.stringify({ musicbrainz: mbid })}::jsonb`,
      })
      .where(eq(artists.id, artistId));
  };
  const taken = new Set(out.values());
  const unsure: { mbid: string; artistId: string; pages: string[] }[] = [];
  for (const mbid of ids) {
    if (out.has(mbid)) continue;
    const { name, country, deezer: pages } = people[mbid]!;
    const same = rows.filter((r) => r.name === normalizeName(name) && !r.mbid && !taken.has(r.id));
    const proved = same.find((r) => r.deezer && pages.includes(r.deezer));
    if (proved) {
      await save(mbid, proved.id);
      continue;
    }
    const maybe = same.find((r) => !r.country || !country || r.country === country);
    if (!maybe) continue;
    // Номер інший ще не означає тезку: Deezer часом тримає дві сторінки одного гурту. Вирішать альбоми.
    if (pages.length) unsure.push({ mbid, artistId: maybe.id, pages });
    else if ((country && maybe.country === country) || /\S{2,}\s+\S{2,}/.test(name))
      await save(mbid, maybe.id);
  }
  if (!unsure.length) return out;

  const titles = new Map<string, Set<string>>();
  for (const r of await db
    .select({ artistId: releaseArtists.artistId, title: releases.title })
    .from(releaseArtists)
    .innerJoin(releases, eq(releases.id, releaseArtists.releaseId))
    .where(
      inArray(
        releaseArtists.artistId,
        unsure.map((u) => u.artistId),
      ),
    ))
    titles.set(r.artistId, (titles.get(r.artistId) ?? new Set()).add(baseTitle(r.title)));
  for (const u of unsure) {
    const ours = titles.get(u.artistId);
    if (!ours) continue;
    if (Date.now() > deadline) break;
    for (const page of u.pages) {
      const albums = await deezer.artistAlbums(page, 300);
      if (!albums.some((a) => ours.has(baseTitle(a.title)))) continue;
      await save(u.mbid, u.artistId);
      break;
    }
  }
  return out;
}
