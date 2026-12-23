/** Пошук чужих записів «виконавець + назва» у каталозі: ті самі пісні всюди підписані трохи інакше. */
import type { ImportSong } from "@musicdb/contracts";
import { artists, type DbOrTx, normalizeName, trackArtists, tracks } from "@musicdb/db";
import { and, eq, inArray } from "drizzle-orm";
import { publishedTracks } from "../catalog/hydrate";
import { searchVariants } from "../discover/variants";

const NOISE =
  /\b(official|video|audio|lyrics?|visuali[sz]er|remaster(ed)?|version|explicit|hd|hq|4k|mv|feat|ft|prod|premiere|кліп|прем'єра|текст)\b/i;
const VARIANT = /\b(live|remix|acoustic|instrumental|karaoke|sped up|slowed|наживо|ремікс|акустика)\b/i;

/** «Song (Official Video) [Remastered 2011] - Radio Edit» → «song». Живі версії й ремікси лишаємо собою. */
export function titleKey(title: string): string {
  const base = normalizeName(title)
    .replace(/[([][^)\]]*[)\]]/g, (part) => (VARIANT.test(part) ? part : " "))
    .replace(/\s[-–—|]\s.*$/, (tail) =>
      NOISE.test(tail) || /\b(edit|mix|mono|stereo)\b/i.test(tail) ? "" : tail,
    )
    .replace(/\s(feat|ft)\.?\s.*$/i, "");
  return base.replace(/[^\p{L}\p{N}]+/gu, "") || normalizeName(title).replace(/\s+/g, "");
}

/** Під якими іменами шукати: увесь рядок («Simon & Garfunkel») і перший із переліку. */
export function artistKeys(artist: string): string[] {
  const full = artist
    .replace(/\s*-\s*topic$/i, "")
    .replace(/vevo$/i, "")
    .trim();
  const first = full.split(/\s*(?:,|;|&| feat\.? | ft\.? | x | та | і | and )\s*/i)[0]!.trim();
  const out = new Set<string>();
  for (const name of [full, first]) {
    const key = normalizeName(name);
    if (!key) continue;
    out.add(key);
    out.add(key.startsWith("the ") ? key.slice(4) : `the ${key}`);
    // Транслітеруємо до нормалізації: вона перетворює «й» на «и».
    for (const v of searchVariants(name)) out.add(normalizeName(v));
  }
  return [...out];
}

/** Для кожного запису — id пісні каталогу або null. */
export async function matchSongs(db: DbOrTx, items: ImportSong[]): Promise<(string | null)[]> {
  const keys = items.map((i) => artistKeys(i.artist));
  const names = [...new Set(keys.flat())];
  if (!names.length) return items.map(() => null);
  const people = await db
    .select({ id: artists.id, name: artists.normalizedName })
    .from(artists)
    .where(inArray(artists.normalizedName, names));
  if (!people.length) return items.map(() => null);
  const rows = await db
    .select({
      id: tracks.id,
      title: tracks.title,
      artistId: trackArtists.artistId,
      plays: tracks.playCount,
      video: tracks.youtubeVideoId,
    })
    .from(trackArtists)
    .innerJoin(tracks, eq(tracks.id, trackArtists.trackId))
    .where(
      and(
        inArray(
          trackArtists.artistId,
          people.map((p) => p.id),
        ),
        publishedTracks,
      ),
    );
  const nameOf = new Map(people.map((p) => [p.id, p.name]));
  const index = new Map<string, (typeof rows)[number][]>();
  for (const r of rows) {
    const key = `${nameOf.get(r.artistId)}\n${titleKey(r.title)}`;
    index.set(key, [...(index.get(key) ?? []), r]);
  }
  return items.map((item, i) => {
    const title = titleKey(item.title);
    const exact = normalizeName(item.title);
    const found = keys[i]!.flatMap((name) => index.get(`${name}\n${title}`) ?? []);
    found.sort(
      (a, b) =>
        Number(normalizeName(b.title) === exact) - Number(normalizeName(a.title) === exact) ||
        b.plays - a.plays ||
        Number(!!b.video) - Number(!!a.video),
    );
    return found[0]?.id ?? null;
  });
}
