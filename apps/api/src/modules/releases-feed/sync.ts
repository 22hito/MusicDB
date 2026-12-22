/**
 * Автоматична синхронізація: щодня (cron Vercel / таймер постійного сервера / кнопка в адмінці).
 *
 * 1. Анонси, чия дата настала, шукаються на Deezer, імпортуються й стають «вийшло» — сповіщення
 *    підписникам виконавця й тим, хто натиснув «Нагадати».
 * 2. ListenBrainz: майбутні релізи виконавців каталогу → анонси; світові новинки — свіжі альбоми з
 *    чарту Deezer і релізи/анонси 1000 найпрослуханіших за місяць виконавців ListenBrainz → у каталог.
 * 3. Виконавці каталогу по черзі (давно не перевірені — першими): дискографія Deezer — нове за 45 днів
 *    імпортується, дата в майбутньому — анонс; передзамовлення Apple Music — анонси.
 *
 * Робота обмежена бюджетом часу (функція Vercel живе 60 с): що не встигли — наступного запуску.
 */
import {
  announcementArtists,
  announcementReminders,
  artistFollows,
  artists,
  catalogSyncRuns,
  type Database,
  type ExternalIds,
  releaseAnnouncements,
  releaseArtists,
  releases,
  type SyncRunItem,
  type SyncRunStats,
} from "@musicdb/db";
import { and, asc, desc, eq, gt, inArray, lte, sql } from "drizzle-orm";
import type { Deps } from "../../context";
import { clearMemo } from "../../http/memo";
import { notify } from "../social/notify";
import { type ImportedRelease, importDeezerAlbum, resolveDeezerArtist } from "./importer";
import {
  baseTitle,
  caaCover,
  type DeezerAlbum,
  type DeezerAlbumHit,
  type DeezerArtist,
  deezer,
  deezerType,
  type FreshRelease,
  type ItunesCollection,
  itunes,
  itunesCover,
  itunesType,
  listenbrainz,
  listenbrainzStats,
  mbType,
} from "./sources";
import {
  addDays,
  dayIn,
  dedupeKey,
  normalizeName,
  parsePartialDate,
  primaryArtist,
  type ReleaseTypeValue,
  SOURCE_ZONE,
} from "./text";

export type SyncOptions = {
  trigger: "cron" | "worker" | "admin" | "test";
  /** Скільки мілісекунд можна працювати. */
  budgetMs?: number;
  /** «Сьогодні» (YYYY-MM-DD) — для тестів. */
  today?: string;
  /** Скільки виконавців каталогу перевірити за запуск (максимум). */
  artistLimit?: number;
  /** Лише виконавці каталогу, без світових новинок (додаткові денні запуски cron). */
  artistsOnly?: boolean;
  /** Скільки світових новинок імпортувати за запуск. */
  worldImports?: number;
  /** Скільки світових анонсів перевірити на Deezer (кожен — запит пошуку). */
  worldLookups?: number;
};

/** Скільки днів після дати виходу реліз ще вважається новим (імпорт і сповіщення). */
const FRESH_DAYS = 45;
/** Від скількох фанів на Deezer виконавець світового анонсу потрапляє в каталог (відсіює тезок). */
const WORLD_MIN_FANS = 20_000;

type Ctx = {
  deps: Deps;
  db: Database;
  today: string;
  deadline: number;
  stats: SyncRunStats;
  items: SyncRunItem[];
};

const left = (ctx: Ctx) => ctx.deadline - Date.now();

type AnnouncementInput = {
  title: string;
  type: ReleaseTypeValue;
  date: string;
  precision: "day" | "month" | "year";
  coverUrl: string | null;
  credit: string;
  artistIds: string[];
  source: "deezer" | "itunes" | "listenbrainz";
  sourceUrl: string | null;
  externalIds: ExternalIds;
};

async function followersOf(db: Database, artistIds: string[]): Promise<string[]> {
  if (artistIds.length === 0) return [];
  const rows = await db
    .selectDistinct({ id: artistFollows.userId })
    .from(artistFollows)
    .where(inArray(artistFollows.artistId, artistIds));
  return rows.map((r) => r.id);
}

/** Чи вже є в каталозі реліз з такою назвою в цього виконавця. */
async function releaseExists(db: Database, artistName: string, title: string): Promise<boolean> {
  const key = dedupeKey(artistName, title);
  const rows = await db
    .select({ title: releases.title, artist: artists.name })
    .from(releases)
    .innerJoin(releaseArtists, eq(releaseArtists.releaseId, releases.id))
    .innerJoin(artists, eq(artists.id, releaseArtists.artistId))
    .where(
      and(
        eq(artists.normalizedName, normalizeName(artistName)),
        sql`${releases.trackCount} > 0`,
        sql`lower(${releases.title}) like ${`${normalizeName(title).slice(0, 12).replace(/[%_]/g, "")}%`}`,
      ),
    )
    .limit(20);
  return rows.some((r) => dedupeKey(r.artist, r.title) === key);
}

/** Створює анонс (або уточнює наявний) і сповіщає підписників про новий. */
async function upsertAnnouncement(ctx: Ctx, a: AnnouncementInput): Promise<void> {
  if (a.date <= ctx.today) return;
  const key = dedupeKey(primaryArtist(a.credit), a.title);
  const db = ctx.db;
  const [found] = await db.select().from(releaseAnnouncements).where(eq(releaseAnnouncements.dedupeKey, key));
  if (found) {
    if (found.status !== "upcoming") return;
    const preciser =
      (found.datePrecision !== "day" && a.precision === "day") ||
      (found.datePrecision === a.precision && found.releaseDate !== a.date && a.source !== "listenbrainz");
    await db
      .update(releaseAnnouncements)
      .set({
        ...(preciser ? { releaseDate: a.date, datePrecision: a.precision } : {}),
        coverUrl: found.coverUrl ?? a.coverUrl,
        externalIds: { ...(found.externalIds ?? {}), ...a.externalIds },
      })
      .where(eq(releaseAnnouncements.id, found.id));
    if (a.artistIds.length)
      await db
        .insert(announcementArtists)
        .values(a.artistIds.map((artistId, i) => ({ announcementId: found.id, artistId, position: i })))
        .onConflictDoNothing();
    return;
  }
  if (await releaseExists(db, primaryArtist(a.credit), a.title)) return;
  const [row] = await db
    .insert(releaseAnnouncements)
    .values({
      title: a.title.trim(),
      type: a.type,
      releaseDate: a.date,
      datePrecision: a.precision,
      coverUrl: a.coverUrl,
      artistCredit: a.credit,
      source: a.source,
      sourceUrl: a.sourceUrl,
      externalIds: a.externalIds,
      dedupeKey: key,
    })
    .onConflictDoNothing()
    .returning({ id: releaseAnnouncements.id });
  if (!row) return;
  if (a.artistIds.length)
    await db
      .insert(announcementArtists)
      .values(
        [...new Set(a.artistIds)].map((artistId, i) => ({ announcementId: row.id, artistId, position: i })),
      );
  ctx.stats.announcementsCreated++;
  ctx.items.push({ kind: "announcement", id: row.id, title: a.title, artist: a.credit, date: a.date });
  const followers = await followersOf(db, a.artistIds);
  if (followers.length) {
    await notify(ctx.deps, followers, {
      type: "release_announced",
      entityType: "announcement",
      entityId: row.id,
      data: { title: a.title, artists: a.credit, date: a.date, precision: a.precision },
    });
    ctx.stats.notificationsSent += followers.length;
  }
  await db
    .update(releaseAnnouncements)
    .set({ announcedNotifiedAt: new Date() })
    .where(eq(releaseAnnouncements.id, row.id));
}

/** Анонс вийшов: прив'язка до релізу й одне сповіщення підписникам і тим, хто чекав. */
async function markReleased(
  ctx: Ctx,
  ann: { id: string; releasedNotifiedAt: Date | null; title: string; artistCredit: string },
  imported: ImportedRelease | null,
) {
  const db = ctx.db;
  await db
    .update(releaseAnnouncements)
    .set({ status: "released", releaseId: imported?.releaseId ?? null })
    .where(eq(releaseAnnouncements.id, ann.id));
  ctx.stats.announcementsReleased++;
  ctx.items.push({
    kind: "released",
    id: imported?.releaseId ?? ann.id,
    title: ann.title,
    artist: ann.artistCredit,
    date: imported?.releaseDate ?? null,
  });
  if (!imported || ann.releasedNotifiedAt) return;
  const linked = await db
    .select({ id: announcementArtists.artistId })
    .from(announcementArtists)
    .where(eq(announcementArtists.announcementId, ann.id));
  const reminded = await db
    .select({ id: announcementReminders.userId })
    .from(announcementReminders)
    .where(eq(announcementReminders.announcementId, ann.id));
  const recipients = [
    ...new Set([
      ...(await followersOf(db, [...linked.map((l) => l.id), ...imported.artistIds])),
      ...reminded.map((r) => r.id),
    ]),
  ];
  if (recipients.length) {
    await notify(ctx.deps, recipients, {
      type: "new_release",
      entityType: "release",
      entityId: imported.releaseId,
      data: { title: imported.title, artists: imported.artist, announced: true },
    });
    ctx.stats.notificationsSent += recipients.length;
  }
  await db
    .update(releaseAnnouncements)
    .set({ releasedNotifiedAt: new Date() })
    .where(eq(releaseAnnouncements.id, ann.id));
}

/** Після імпорту: закрити анонс (якщо був) або сповістити підписників про свіжий реліз. */
async function afterImport(ctx: Ctx, imported: ImportedRelease | null) {
  if (!imported) return;
  if (imported.created) ctx.stats.releasesImported++;
  ctx.stats.tracksImported += imported.tracks;
  ctx.stats.artistsCreated += imported.artistsCreated;
  const [ann] = await ctx.db
    .select()
    .from(releaseAnnouncements)
    .where(
      and(
        eq(releaseAnnouncements.dedupeKey, imported.dedupeKey),
        eq(releaseAnnouncements.status, "upcoming"),
      ),
    );
  if (ann) {
    await markReleased(ctx, ann, imported);
    return;
  }
  if (!imported.created) return;
  ctx.items.push({
    kind: "release",
    id: imported.releaseId,
    title: imported.title,
    artist: imported.artist,
    date: imported.releaseDate,
  });
  const fresh = !!imported.releaseDate && imported.releaseDate >= addDays(ctx.today, -14);
  if (!fresh) return;
  const followers = await followersOf(ctx.db, imported.artistIds);
  if (followers.length) {
    await notify(ctx.deps, followers, {
      type: "new_release",
      entityType: "release",
      entityId: imported.releaseId,
      data: { title: imported.title, artists: imported.artist },
    });
    ctx.stats.notificationsSent += followers.length;
  }
}

async function safeImportPrefetched(ctx: Ctx, album: DeezerAlbum) {
  try {
    return await importDeezerAlbum(ctx.db, album.id, { album });
  } catch (err) {
    ctx.stats.errors++;
    ctx.deps.log.warn({ err, albumId: album.id }, "release import failed");
    return null;
  }
}

async function safeImport(ctx: Ctx, albumId: string | number, refresh = false) {
  try {
    return await importDeezerAlbum(ctx.db, albumId, undefined, { refresh });
  } catch (err) {
    ctx.stats.errors++;
    ctx.deps.log.warn({ err, albumId }, "release import failed");
    return null;
  }
}

// ─── 1. Анонси, що вийшли ──────────────────────────────────────────────────

async function releaseDueAnnouncements(ctx: Ctx) {
  const due = await ctx.db
    .select()
    .from(releaseAnnouncements)
    .where(and(eq(releaseAnnouncements.status, "upcoming"), lte(releaseAnnouncements.releaseDate, ctx.today)))
    .orderBy(asc(releaseAnnouncements.releaseDate))
    .limit(40);
  for (const ann of due) {
    if (left(ctx) < 5000) return;
    let albumId = ann.externalIds?.deezer;
    if (!albumId) {
      const hit = await deezer.findAlbum(primaryArtist(ann.artistCredit), ann.title);
      if (hit?.release_date && hit.release_date <= ctx.today) albumId = String(hit.id);
    }
    const imported = albumId ? await safeImport(ctx, albumId) : null;
    if (imported) {
      if (imported.created) {
        ctx.stats.releasesImported++;
        ctx.stats.tracksImported += imported.tracks;
      }
      ctx.stats.artistsCreated += imported.artistsCreated;
      await markReleased(ctx, ann, imported);
    } else if (ann.releaseDate < addDays(ctx.today, -14)) {
      // Два тижні після дати, а реліз так і не з'явився — анонс більше не показуємо як майбутній.
      await markReleased(ctx, ann, null);
    }
  }
}

// ─── 2. ListenBrainz ───────────────────────────────────────────────────────

type CatalogMatch = Map<string, { id: string; name: string }[]>;

/** Виконавці каталогу для релізів ListenBrainz: за MBID, інакше за назвою першого виконавця. */
async function matchCatalog(db: Database, list: FreshRelease[]): Promise<CatalogMatch> {
  const mbids = [...new Set(list.flatMap((r) => r.artist_mbids))];
  const names = [...new Set(list.map((r) => normalizeName(primaryArtist(r.artist_credit_name))))];
  const byMb = new Map<string, { id: string; name: string }>();
  const byName = new Map<string, { id: string; name: string }>();
  for (let i = 0; i < mbids.length; i += 500) {
    const rows = await db
      .select({ id: artists.id, name: artists.name, mb: sql<string>`${artists.externalIds}->>'musicbrainz'` })
      .from(artists)
      .where(inArray(sql`${artists.externalIds}->>'musicbrainz'`, mbids.slice(i, i + 500)));
    for (const r of rows) byMb.set(r.mb, { id: r.id, name: r.name });
  }
  for (let i = 0; i < names.length; i += 500) {
    const rows = await db
      .select({ id: artists.id, name: artists.name, n: artists.normalizedName })
      .from(artists)
      .where(and(inArray(artists.normalizedName, names.slice(i, i + 500)), gt(artists.trackCount, 0)));
    for (const r of rows) byName.set(r.n, { id: r.id, name: r.name });
  }
  const result: CatalogMatch = new Map();
  for (const r of list) {
    const found = r.artist_mbids
      .map((m) => byMb.get(m))
      .filter((x): x is { id: string; name: string } => !!x);
    if (found.length === 0) {
      const n = byName.get(normalizeName(primaryArtist(r.artist_credit_name)));
      if (n) found.push(n);
    }
    if (found.length) result.set(r.release_mbid, found);
  }
  return result;
}

function lbAnnouncement(r: FreshRelease, artistIds: string[]): AnnouncementInput | null {
  const type = mbType(r.release_group_primary_type);
  const date = parsePartialDate(r.release_date);
  if (!type || !date) return null;
  return {
    title: r.release_name,
    type,
    date: date.date,
    precision: date.precision,
    coverUrl: caaCover(r),
    credit: r.artist_credit_name,
    artistIds,
    source: "listenbrainz",
    sourceUrl: `https://musicbrainz.org/release-group/${r.release_group_mbid}`,
    externalIds: { musicbrainz: r.release_group_mbid },
  };
}

type LbPlan = {
  ours: FreshRelease[];
  world: FreshRelease[];
  worldFuture: FreshRelease[];
  matched: CatalogMatch;
};

/** Дешева частина (2 запити): майбутні релізи виконавців каталогу стають анонсами. */
async function planListenBrainz(ctx: Ctx, worldImports: number): Promise<LbPlan> {
  const [future, recent, top] = await Promise.all([
    listenbrainz.fresh({ days: 90, past: false, future: true }),
    listenbrainz.fresh({ days: 10, past: true, future: false }),
    listenbrainzStats.topArtists(1000),
  ]);
  const matched = await matchCatalog(ctx.db, [...future, ...recent]);
  const popular = (r: FreshRelease) => r.artist_mbids.some((m) => top.has(m));
  const worldFuture: FreshRelease[] = [];
  for (const r of future) {
    const found = matched.get(r.release_mbid);
    if (!found) {
      if (popular(r) && mbType(r.release_group_primary_type)) worldFuture.push(r);
      continue;
    }
    const a = lbAnnouncement(
      r,
      found.map((f) => f.id),
    );
    if (a) await upsertAnnouncement(ctx, a);
  }
  const recentTyped = recent.filter(
    (r) => mbType(r.release_group_primary_type) && r.release_date <= ctx.today,
  );
  return {
    matched,
    ours: recentTyped.filter((r) => matched.has(r.release_mbid)),
    world: recentTyped
      .filter((r) => !matched.has(r.release_mbid) && popular(r))
      .sort((a, b) => b.listen_count - a.listen_count)
      .slice(0, worldImports * 3),
    worldFuture,
  };
}

/**
 * Щойно вийшле: релізи виконавців каталогу (з ListenBrainz) — завжди; світові новинки — свіжі альбоми
 * зі світового чарту Deezer і з ListenBrainz, якщо виконавець популярний (від 50 тис. фанів).
 */
async function importListenBrainz(
  ctx: Ctx,
  plan: LbPlan,
  opts: { worldImports: number; worldLookups: number },
) {
  for (const r of plan.ours) {
    if (left(ctx) < 6000) return;
    const artist = primaryArtist(r.artist_credit_name);
    if (await releaseExists(ctx.db, artist, r.release_name)) continue;
    const hit = await deezer.findAlbum(artist, r.release_name);
    if (hit) await afterImport(ctx, await safeImport(ctx, hit.id));
  }

  let worldDone = 0;
  const freshFrom = addDays(ctx.today, -FRESH_DAYS);
  for (const hit of await deezer.chartAlbums(60)) {
    if (left(ctx) < 6000 || worldDone >= opts.worldImports) break;
    const [known] = await ctx.db
      .select({ id: releases.id })
      .from(releases)
      .where(sql`${releases.externalIds}->>'deezer' = ${String(hit.id)}`)
      .limit(1);
    if (known) continue;
    const album = await deezer.album(hit.id);
    if (!album?.release_date || album.release_date < freshFrom || album.release_date > ctx.today) continue;
    if (await releaseExists(ctx.db, album.artist.name, album.title)) continue;
    const imported = await safeImportPrefetched(ctx, album);
    if (imported?.created) worldDone++;
    await afterImport(ctx, imported);
  }
  for (const r of plan.world) {
    if (left(ctx) < 6000 || worldDone >= opts.worldImports) break;
    const artist = primaryArtist(r.artist_credit_name);
    if (await releaseExists(ctx.db, artist, r.release_name)) continue;
    const hit = await deezer.findAlbum(artist, r.release_name);
    if (!hit) continue;
    const imported = await safeImport(ctx, hit.id);
    if (imported?.created) worldDone++;
    await afterImport(ctx, imported);
  }

  // Майбутні релізи популярних виконавців поза каталогом: виконавець потрапляє в каталог разом з
  // останнім релізом, щоб його сторінка не була порожньою.
  let lookups = 0;
  const seen = new Set<string>();
  for (const r of plan.worldFuture) {
    if (left(ctx) < 6000 || lookups >= opts.worldLookups) return;
    const name = primaryArtist(r.artist_credit_name);
    const norm = normalizeName(name);
    if (seen.has(norm) || !mbType(r.release_group_primary_type)) continue;
    seen.add(norm);
    lookups++;
    const candidates = (await deezer.searchArtist(name)).filter((c) => normalizeName(c.name) === norm);
    const best = candidates.sort((a, b) => (b.nb_fan ?? 0) - (a.nb_fan ?? 0))[0];
    if (!best || (best.nb_fan ?? 0) < WORLD_MIN_FANS) continue;
    const resolved = await resolveDeezerArtist(
      ctx.db,
      best,
      r.artist_mbids[0] ? { musicbrainz: r.artist_mbids[0] } : {},
    );
    if (resolved.created) ctx.stats.artistsCreated++;
    // Останній уже виданий реліз — але не сам анонсований (Deezer інколи видає передзамовлення частинами).
    const latest = (await deezer.artistAlbums(best.id, 6)).find(
      (x) =>
        x.release_date && x.release_date <= ctx.today && baseTitle(x.title) !== baseTitle(r.release_name),
    );
    if (latest) await afterImport(ctx, await safeImport(ctx, latest.id));
    const a = lbAnnouncement(r, [resolved.id]);
    if (a) await upsertAnnouncement(ctx, a);
  }
}

// ─── 3. Виконавці каталогу ─────────────────────────────────────────────────

type CatalogArtist = {
  id: string;
  name: string;
  externalIds: ExternalIds | null;
  imageUrl: string | null;
};
type ArtistNews = { found: DeezerArtist | null; albums: DeezerAlbumHit[] };

/** Мережева частина перевірки виконавця: лише запити до Deezer, без бази — можна кілька водночас. */
async function fetchArtist(artist: CatalogArtist): Promise<ArtistNews> {
  let deezerId = artist.externalIds?.deezer;
  let found: DeezerArtist | null = null;
  if (!deezerId) {
    const norm = normalizeName(artist.name);
    found =
      (await deezer.searchArtist(artist.name))
        .filter((c) => normalizeName(c.name) === norm)
        .sort((a, b) => (b.nb_fan ?? 0) - (a.nb_fan ?? 0))[0] ?? null;
    if (found) deezerId = String(found.id);
  }
  return { found, albums: deezerId ? await deezer.artistAlbums(deezerId, 15) : [] };
}

/** Запис результату: анонси, свіжі релізи, позначка «перевірено». */
async function applyArtist(ctx: Ctx, artist: CatalogArtist, news: ArtistNews, preorders: ItunesCollection[]) {
  const db = ctx.db;
  const best = news.found;
  if (best) {
    await db
      .update(artists)
      .set({
        externalIds: { ...(artist.externalIds ?? {}), deezer: String(best.id) },
        imageUrl:
          artist.imageUrl ??
          (best.picture_xl && !/d41d8cd98f00b204e9800998ecf8427e|\/artist\/\//.test(best.picture_xl)
            ? best.picture_xl
            : null),
      })
      .where(eq(artists.id, artist.id));
  }
  for (const album of news.albums) {
    const date = album.release_date;
    if (!date || date === "0000-00-00") continue;
    if (date > ctx.today) {
      await upsertAnnouncement(ctx, {
        title: album.title,
        type: deezerType(album.record_type, album.title),
        date,
        precision: "day",
        coverUrl: album.cover_xl ?? album.cover_big ?? null,
        credit: album.artist?.name ?? artist.name,
        artistIds: [artist.id],
        source: "deezer",
        sourceUrl: `https://www.deezer.com/album/${album.id}`,
        externalIds: { deezer: String(album.id) },
      });
    } else if (date >= addDays(ctx.today, -FRESH_DAYS)) {
      await afterImport(ctx, await safeImport(ctx, album.id, true));
    }
    if (left(ctx) < 3000) break;
  }
  for (const c of preorders) {
    const date = c.releaseDate?.slice(0, 10);
    if (!date || date <= ctx.today || !c.collectionName) continue;
    await upsertAnnouncement(ctx, {
      title: c.collectionName.replace(/ - (Single|EP)$/i, ""),
      type: itunesType(c.collectionName, c.trackCount),
      date,
      precision: "day",
      coverUrl: itunesCover(c.artworkUrl100),
      credit: c.artistName ?? artist.name,
      artistIds: [artist.id],
      source: "itunes",
      sourceUrl: c.collectionViewUrl ?? null,
      externalIds: { itunes: String(c.collectionId) },
    });
  }
  await db.update(artists).set({ releasesSyncedAt: new Date() }).where(eq(artists.id, artist.id));
  ctx.stats.artistsChecked++;
}

/** Скільки виконавців питаємо водночас: увесь час перевірки — це очікування відповіді Deezer. */
const ARTIST_BATCH = 10;

async function syncArtists(ctx: Ctx, limit: number) {
  const list = await ctx.db
    .select({
      id: artists.id,
      name: artists.name,
      externalIds: artists.externalIds,
      imageUrl: artists.imageUrl,
    })
    .from(artists)
    .where(gt(artists.trackCount, 0))
    // Виконавці, на яких хтось підписаний, — щодня (на них чекають сповіщення), решта — по черзі.
    .orderBy(
      sql`(${artists.followerCount} > 0 and coalesce(${artists.releasesSyncedAt}, 'epoch') < now() - interval '20 hours') desc`,
      sql`${artists.releasesSyncedAt} asc nulls first`,
      desc(artists.followerCount),
    )
    .limit(limit);
  for (let i = 0; i < list.length; i += ARTIST_BATCH) {
    if (left(ctx) < 4000) return;
    const batch = list.slice(i, i + ARTIST_BATCH);
    const [news, preorders] = await Promise.all([
      Promise.all(batch.map(fetchArtist)),
      itunes.artistAlbums(batch.flatMap((a) => a.externalIds?.itunes ?? [])),
    ]);
    // У базу — по одному: спільний реліз двох виконавців не створиться двічі.
    for (const [n, artist] of batch.entries()) {
      if (left(ctx) < 3000) return;
      try {
        await applyArtist(ctx, artist, news[n]!, preorders.get(artist.externalIds?.itunes ?? "") ?? []);
      } catch (err) {
        ctx.stats.errors++;
        ctx.deps.log.warn({ err, artist: artist.id }, "artist release sync failed");
      }
    }
  }
}

// ─── Запуск ────────────────────────────────────────────────────────────────

export async function runReleaseSync(deps: Deps, opts: SyncOptions) {
  const db = deps.db;
  // Запуск, який обірвав ліміт часу платформи, сам себе не закриє — інакше в журналі він «триває» вічно.
  await db
    .update(catalogSyncRuns)
    .set({ status: "failed", error: "Перервано: процес зупинили до завершення", finishedAt: new Date() })
    .where(
      and(
        eq(catalogSyncRuns.status, "running"),
        lte(catalogSyncRuns.startedAt, new Date(Date.now() - 15 * 60_000)),
      ),
    );
  // Інший запуск ще працює (cron і таймер збіглися) — не дублюємо.
  const [running] = await db
    .select({ id: catalogSyncRuns.id })
    .from(catalogSyncRuns)
    .where(
      and(
        eq(catalogSyncRuns.status, "running"),
        gt(catalogSyncRuns.startedAt, new Date(Date.now() - 10 * 60_000)),
      ),
    )
    .limit(1);
  if (running) return null;

  const stats: SyncRunStats = {
    artistsChecked: 0,
    releasesImported: 0,
    tracksImported: 0,
    artistsCreated: 0,
    announcementsCreated: 0,
    announcementsReleased: 0,
    notificationsSent: 0,
    errors: 0,
  };
  const [run] = await db.insert(catalogSyncRuns).values({ trigger: opts.trigger }).returning();
  const ctx: Ctx = {
    deps,
    db,
    today: opts.today ?? dayIn(SOURCE_ZONE),
    deadline: Date.now() + (opts.budgetMs ?? 50_000),
    stats,
    items: [],
  };
  let status: "done" | "failed" = "done";
  let error: string | null = null;
  try {
    await releaseDueAnnouncements(ctx);
    const budget = opts.budgetMs ?? 50_000;
    const worldImports = opts.worldImports ?? 12;
    // Дешеве спершу (анонси виконавців каталогу зі світового списку), далі кожен виконавець каталогу,
    // а світові новинки — на залишок часу (близько 40 % бюджету).
    const artistLimit = opts.artistLimit ?? 400;
    if (opts.artistsOnly) await syncArtists(ctx, artistLimit);
    else {
      const plan = await planListenBrainz(ctx, worldImports);
      await syncArtists({ ...ctx, deadline: ctx.deadline - budget * 0.4 }, artistLimit);
      await importListenBrainz(ctx, plan, { worldImports, worldLookups: opts.worldLookups ?? 15 });
    }
  } catch (err) {
    status = "failed";
    error = err instanceof Error ? err.message : String(err);
    deps.log.error({ err }, "release sync failed");
  }
  const [done] = await db
    .update(catalogSyncRuns)
    .set({ status, stats, items: ctx.items.slice(0, 300), error, finishedAt: new Date() })
    .where(eq(catalogSyncRuns.id, run!.id))
    .returning();
  // Нові релізи мають з'явитися на головній одразу, без очікування кешу.
  if (stats.releasesImported || stats.announcementsCreated || stats.announcementsReleased) clearMemo();
  return done!;
}
