/** Анонси, календар релізів, нагадування й журнал синхронізації. */
import { timingSafeEqual } from "node:crypto";
import { type Announcement, endpoints, type ReleaseSyncRun } from "@musicdb/contracts";
import {
  announcementArtists,
  announcementReminders,
  artistFollows,
  artists,
  catalogSyncRuns,
  type DbOrTx,
  releaseAnnouncements,
  releases,
} from "@musicdb/db";
import { and, asc, desc, eq, gt, gte, inArray, lt, or, sql } from "drizzle-orm";
import type { Context } from "hono";
import type { AppEnv, Deps } from "../../context";
import { offsetPage, readOffset } from "../../http/cursor";
import { implement } from "../../http/endpoint";
import { forbidden, notFound } from "../../http/errors";
import { viewerDay } from "../../http/zone";
import { runMaintenance } from "../../services/maintenance";
import { group, hydrateReleases, iso, releaseColumns } from "../catalog/hydrate";
import { audit } from "../moderation/audit";
import { growAlbums, growCatalog, growthStatus, hideInstrumentals, recountGenres } from "./grow";
import { runReleaseSync } from "./sync";
import { isoDay } from "./text";

type AnnouncementRow = typeof releaseAnnouncements.$inferSelect;

/** Рядки анонсів → модель API: виконавці, реліз (якщо вийшов), чи стоїть нагадування. */
export async function hydrateAnnouncements(
  db: DbOrTx,
  rows: AnnouncementRow[],
  userId: string | null,
): Promise<Announcement[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const releaseIds = rows.map((r) => r.releaseId).filter((x): x is string => !!x);
  const [credits, linked, mine] = await Promise.all([
    db
      .select({
        announcementId: announcementArtists.announcementId,
        id: artists.id,
        name: artists.name,
        slug: artists.slug,
        imageUrl: artists.imageUrl,
        position: announcementArtists.position,
      })
      .from(announcementArtists)
      .innerJoin(artists, eq(artists.id, announcementArtists.artistId))
      .where(inArray(announcementArtists.announcementId, ids))
      .orderBy(asc(announcementArtists.position)),
    releaseIds.length
      ? db
          .select({
            id: releases.id,
            title: releases.title,
            type: releases.type,
            coverUrl: releases.coverUrl,
            releaseDate: releases.releaseDate,
          })
          .from(releases)
          .where(inArray(releases.id, releaseIds))
      : Promise.resolve([]),
    userId
      ? db
          .select({ id: announcementReminders.announcementId })
          .from(announcementReminders)
          .where(
            and(eq(announcementReminders.userId, userId), inArray(announcementReminders.announcementId, ids)),
          )
      : Promise.resolve([]),
  ]);
  const byAnn = group(credits, (c) => c.announcementId);
  const releaseById = new Map(linked.map((r) => [r.id, r]));
  const reminded = new Set(mine.map((m) => m.id));
  return rows.map((r) => {
    const people = byAnn.get(r.id) ?? [];
    return {
      id: r.id,
      title: r.title,
      type: r.type,
      releaseDate: r.releaseDate,
      datePrecision: r.datePrecision,
      coverUrl: r.coverUrl,
      artists: people.map((p) => ({ id: p.id, name: p.name, slug: p.slug })),
      artistCredit: r.artistCredit,
      artistImage: people.find((p) => p.imageUrl)?.imageUrl ?? null,
      status: r.status,
      release: r.releaseId ? (releaseById.get(r.releaseId) ?? null) : null,
      source: r.source,
      sourceUrl: r.sourceUrl,
      reminderCount: r.reminderCount,
      viewer: userId ? { reminded: reminded.has(r.id) } : null,
    };
  });
}

/**
 * Анонси, які для відвідувача ще попереду. Реліз міг уже відкритися там, де ніч настала раніше, — у нього він
 * лишається анонсом, доки не настане його власний день.
 */
const stillAhead = (today: string) =>
  and(
    gte(releaseAnnouncements.releaseDate, today),
    or(
      eq(releaseAnnouncements.status, "upcoming"),
      and(eq(releaseAnnouncements.status, "released"), gt(releaseAnnouncements.releaseDate, today)),
    ),
  );

/** Найближчі анонси виконавця — для його сторінки. */
export async function upcomingForArtist(db: DbOrTx, artistId: string, userId: string | null, today: string) {
  const rows = await db
    .select({ a: releaseAnnouncements })
    .from(announcementArtists)
    .innerJoin(releaseAnnouncements, eq(releaseAnnouncements.id, announcementArtists.announcementId))
    .where(and(eq(announcementArtists.artistId, artistId), stillAhead(today)))
    .orderBy(asc(releaseAnnouncements.releaseDate))
    .limit(12);
  return hydrateAnnouncements(
    db,
    rows.map((r) => r.a),
    userId,
  );
}

function toRun(r: typeof catalogSyncRuns.$inferSelect): ReleaseSyncRun {
  return {
    id: r.id,
    trigger: r.trigger,
    status: r.status,
    stats: r.stats ?? null,
    items: r.items ?? [],
    error: r.error,
    startedAt: iso(r.startedAt),
    finishedAt: r.finishedAt ? iso(r.finishedAt) : null,
  };
}

async function setReminder(deps: Deps, userId: string, id: string, on: boolean) {
  const [ann] = await deps.db
    .select({ id: releaseAnnouncements.id })
    .from(releaseAnnouncements)
    .where(eq(releaseAnnouncements.id, id));
  if (!ann) throw notFound("announcement");
  if (on) {
    await deps.db.insert(announcementReminders).values({ userId, announcementId: id }).onConflictDoNothing();
  } else {
    await deps.db
      .delete(announcementReminders)
      .where(and(eq(announcementReminders.userId, userId), eq(announcementReminders.announcementId, id)));
  }
  const [row] = await deps.db
    .update(releaseAnnouncements)
    .set({
      reminderCount: sql`(select count(*)::int from ${announcementReminders} where ${announcementReminders.announcementId} = ${id})`,
    })
    .where(eq(releaseAnnouncements.id, id))
    .returning({ n: releaseAnnouncements.reminderCount });
  return { reminded: on, reminderCount: row?.n ?? 0 };
}

export const releasesFeedRoutes = [
  implement(endpoints.announcements.list, async ({ c, deps, query, user }) => {
    const db = deps.db;
    const offset = readOffset(query.cursor);
    const conds = [stillAhead(viewerDay(c))];
    if (query.type) conds.push(eq(releaseAnnouncements.type, query.type));
    if (query.artistId) {
      conds.push(
        inArray(
          releaseAnnouncements.id,
          db
            .select({ id: announcementArtists.announcementId })
            .from(announcementArtists)
            .where(eq(announcementArtists.artistId, query.artistId)),
        ),
      );
    }
    if (query.scope !== "all") {
      if (!user) return { items: [], nextCursor: null };
      conds.push(
        query.scope === "reminded"
          ? inArray(
              releaseAnnouncements.id,
              db
                .select({ id: announcementReminders.announcementId })
                .from(announcementReminders)
                .where(eq(announcementReminders.userId, user.id)),
            )
          : inArray(
              releaseAnnouncements.id,
              db
                .select({ id: announcementArtists.announcementId })
                .from(announcementArtists)
                .innerJoin(artistFollows, eq(artistFollows.artistId, announcementArtists.artistId))
                .where(eq(artistFollows.userId, user.id)),
            ),
      );
    }
    const rows = await db
      .select()
      .from(releaseAnnouncements)
      .where(and(...conds))
      .orderBy(
        asc(releaseAnnouncements.releaseDate),
        desc(releaseAnnouncements.reminderCount),
        asc(releaseAnnouncements.id),
      )
      .limit(query.limit + 1)
      .offset(offset);
    const page = offsetPage(rows, offset, query.limit);
    return {
      items: await hydrateAnnouncements(db, page.items, user?.id ?? null),
      nextCursor: page.nextCursor,
    };
  }),

  implement(endpoints.announcements.get, async ({ c, deps, params, user }) => {
    const db = deps.db;
    const [row] = await db.select().from(releaseAnnouncements).where(eq(releaseAnnouncements.id, params.id));
    if (!row) throw notFound("announcement");
    const [one] = await hydrateAnnouncements(db, [row], user?.id ?? null);
    const firstArtist = one!.artists[0]?.id;
    const more = firstArtist ? await upcomingForArtist(db, firstArtist, user?.id ?? null, viewerDay(c)) : [];
    return { ...one!, moreUpcoming: more.filter((m) => m.id !== row.id).slice(0, 6) };
  }),

  implement(endpoints.announcements.remind, ({ deps, params, user }) =>
    setReminder(deps, user.id, params.id, true),
  ),
  implement(endpoints.announcements.unremind, ({ deps, params, user }) =>
    setReminder(deps, user.id, params.id, false),
  ),

  implement(endpoints.releases.calendar, async ({ deps, query, user }) => {
    const db = deps.db;
    const from = `${query.month}-01`;
    const next = new Date(`${from}T00:00:00Z`);
    next.setUTCMonth(next.getUTCMonth() + 1);
    const to = isoDay(next);
    const [annRows, relRows] = await Promise.all([
      db
        .select()
        .from(releaseAnnouncements)
        .where(
          and(
            gte(releaseAnnouncements.releaseDate, from),
            lt(releaseAnnouncements.releaseDate, to),
            // Вийшлі анонси показуються як релізи (якщо вже в каталозі).
            sql`(${releaseAnnouncements.status} = 'upcoming' or ${releaseAnnouncements.releaseId} is null)`,
            sql`${releaseAnnouncements.status} <> 'cancelled'`,
          ),
        )
        .orderBy(asc(releaseAnnouncements.releaseDate), desc(releaseAnnouncements.reminderCount))
        .limit(400),
      db
        .select(releaseColumns)
        .from(releases)
        .where(
          and(gte(releases.releaseDate, from), lt(releases.releaseDate, to), sql`${releases.trackCount} > 0`),
        )
        .orderBy(asc(releases.releaseDate), desc(releases.trackCount))
        .limit(400),
    ]);
    const [anns, rels] = await Promise.all([
      hydrateAnnouncements(db, annRows, user?.id ?? null),
      hydrateReleases(db, relRows),
    ]);
    const days = new Map<string, { date: string; announcements: Announcement[]; releases: typeof rels }>();
    const day = (date: string) => {
      const found = days.get(date);
      if (found) return found;
      const created = { date, announcements: [] as Announcement[], releases: [] as typeof rels };
      days.set(date, created);
      return created;
    };
    const monthOnly: Announcement[] = [];
    for (const a of anns) {
      if (a.datePrecision === "day") day(a.releaseDate).announcements.push(a);
      else monthOnly.push(a);
    }
    for (const r of rels) if (r.releaseDate) day(r.releaseDate).releases.push(r);
    return {
      month: query.month,
      days: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)),
      monthOnly,
    };
  }),

  implement(endpoints.admin.growth, async ({ deps, query }) => growthStatus(deps, query.target)),

  implement(endpoints.admin.grow, async ({ deps, body }) =>
    body.albums?.length
      ? growAlbums(deps, body.target, body.albums, body.skip)
      : growCatalog(deps, { target: body.target }),
  ),

  implement(endpoints.admin.hideInstrumentals, async ({ deps, user, body }) => {
    let hidden = 0;
    for (let i = 0; i < body.ids.length; i += 500)
      hidden += await hideInstrumentals(deps, body.ids.slice(i, i + 500));
    if (body.finish) await recountGenres(deps);
    if (hidden)
      await audit(deps.db, {
        actorId: user.id,
        action: "tracks.hide_instrumentals",
        entityType: "track",
        data: { hidden },
      });
    return { hidden };
  }),

  implement(endpoints.admin.releaseSync, async ({ deps }) => {
    const run = await runReleaseSync(deps, { trigger: "admin" });
    return { run: run ? toRun(run) : null };
  }),

  implement(endpoints.admin.releaseSyncRuns, async ({ deps }) => {
    const rows = await deps.db
      .select()
      .from(catalogSyncRuns)
      .orderBy(desc(catalogSyncRuns.startedAt))
      .limit(30);
    return { items: rows.map(toRun) };
  }),
];

/**
 * Cron (Vercel Cron Jobs викликає GET з `Authorization: Bearer $CRON_SECRET`). Без секрету в
 * налаштуваннях маршрут вимкнений, щоб сторонні не запускали синхронізацію.
 */
function sameSecret(got: string, want: string) {
  const a = Buffer.from(got);
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function cronOnly(deps: Deps, c: Context<AppEnv>) {
  const secret = deps.env.CRON_SECRET;
  if (!secret || !sameSecret(c.req.header("authorization") ?? "", `Bearer ${secret}`)) throw forbidden();
}

export function cronReleaseSync(deps: Deps, artistsOnly = false) {
  return async (c: Context<AppEnv>) => {
    cronOnly(deps, c);
    await runMaintenance(deps);
    const run = await runReleaseSync(deps, { trigger: "cron", budgetMs: 45_000, artistsOnly });
    return c.json({ run: run ? toRun(run) : null });
  };
}
