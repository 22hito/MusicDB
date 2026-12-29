/** Концерти: список за датою, тури, міста, концерти улюблених виконавців і запуск оновлення. */
import { type Concert, type ConcertTour, endpoints } from "@musicdb/contracts";
import { artistFollows, artists, concertArtists, concerts, type DbOrTx } from "@musicdb/db";
import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import type { Context } from "hono";
import type { AppEnv, Deps } from "../../context";
import { offsetPage, readOffset } from "../../http/cursor";
import { implement } from "../../http/endpoint";
import { viewerDay } from "../../http/zone";
import { group } from "../catalog/hydrate";
import { cronOnly } from "../releases-feed/routes";
import { runConcertSync } from "./sync";

async function hydrate(db: DbOrTx, rows: (typeof concerts.$inferSelect)[]): Promise<Concert[]> {
  if (!rows.length) return [];
  const people = group(
    await db
      .select({
        concertId: concertArtists.concertId,
        id: artists.id,
        name: artists.name,
        slug: artists.slug,
        imageUrl: artists.imageUrl,
      })
      .from(concertArtists)
      .innerJoin(artists, eq(artists.id, concertArtists.artistId))
      .where(
        inArray(
          concertArtists.concertId,
          rows.map((r) => r.id),
        ),
      )
      .orderBy(asc(concertArtists.position)),
    (p) => p.concertId,
  );
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    festival: r.festival,
    artists: (people.get(r.id) ?? []).map(({ concertId: _, ...a }) => a),
    day: r.day,
    time: r.time,
    city: r.city,
    cityEn: r.cityEn,
    country: r.country,
    venue: r.venue,
    price: r.price,
    currency: r.currency,
    url: r.url,
    tickets: r.tickets,
    source: r.source,
  }));
}

const soonest = [asc(concerts.day), asc(concerts.time), asc(concerts.id)];
const byArtist = (db: DbOrTx, artistId: string) =>
  inArray(
    concerts.id,
    db
      .select({ id: concertArtists.concertId })
      .from(concertArtists)
      .where(eq(concertArtists.artistId, artistId)),
  );

/** Найближчі концерти виконавця — для його сторінки. */
export async function concertsForArtist(db: DbOrTx, artistId: string, today: string) {
  const rows = await db
    .select()
    .from(concerts)
    .where(and(gte(concerts.day, today), byArtist(db, artistId)))
    .orderBy(...soonest)
    .limit(60);
  return hydrate(db, rows);
}

const count = sql<number>`count(distinct ${concerts.id})::int`;

export const concertRoutes = [
  implement(endpoints.concerts.list, async ({ c, deps, query }) => {
    const { db } = deps;
    const offset = readOffset(query.cursor);
    const rows = await db
      .select()
      .from(concerts)
      .where(
        and(
          gte(concerts.day, viewerDay(c)),
          query.country ? eq(concerts.country, query.country.toUpperCase()) : undefined,
          query.city ? eq(concerts.cityEn, query.city) : undefined,
          query.artistId ? byArtist(db, query.artistId) : undefined,
          query.known === "true"
            ? inArray(concerts.id, db.select({ id: concertArtists.concertId }).from(concertArtists))
            : undefined,
        ),
      )
      .orderBy(...soonest)
      .limit(query.limit + 1)
      .offset(offset);
    const page = offsetPage(rows, offset, query.limit);
    return { items: await hydrate(db, page.items), nextCursor: page.nextCursor };
  }),

  implement(endpoints.concerts.tours, async ({ c, deps, query }) => {
    const { db } = deps;
    const ahead = and(
      gte(concerts.day, viewerDay(c)),
      eq(concerts.festival, false),
      query.country ? eq(concerts.country, query.country.toUpperCase()) : undefined,
    );
    const rows = await db
      .select({
        id: artists.id,
        name: artists.name,
        slug: artists.slug,
        imageUrl: artists.imageUrl,
        count,
        first: sql<string>`min(${concerts.day})::text`,
        last: sql<string>`max(${concerts.day})::text`,
        cityCount: sql<number>`count(distinct ${concerts.cityEn})::int`,
      })
      .from(concerts)
      .innerJoin(
        concertArtists,
        and(eq(concertArtists.concertId, concerts.id), eq(concertArtists.position, 0)),
      )
      .innerJoin(artists, eq(artists.id, concertArtists.artistId))
      .where(ahead)
      .groupBy(artists.id)
      // Спершу відомі: у кого в каталозі більше слухачів і пісень; тоді — хто виступає раніше.
      .orderBy(desc(artists.followerCount), desc(artists.trackCount), sql`min(${concerts.day})`)
      .limit(query.limit);
    if (!rows.length) return { items: [] };
    const stops = group(
      await db
        .select({
          artistId: concertArtists.artistId,
          city: sql<string>`min(${concerts.city})`,
          cityEn: concerts.cityEn,
          first: sql<string>`min(${concerts.day})::text`,
        })
        .from(concerts)
        .innerJoin(
          concertArtists,
          and(eq(concertArtists.concertId, concerts.id), eq(concertArtists.position, 0)),
        )
        .where(
          and(
            ahead,
            inArray(
              concertArtists.artistId,
              rows.map((r) => r.id),
            ),
          ),
        )
        .groupBy(concertArtists.artistId, concerts.cityEn)
        .orderBy(sql`min(${concerts.day})`),
      (s) => s.artistId,
    );
    return {
      items: rows.map(
        ({ id, name, slug, imageUrl, ...tour }): ConcertTour => ({
          artist: { id, name, slug, imageUrl },
          ...tour,
          cities: (stops.get(id) ?? []).slice(0, 3).map(({ city, cityEn }) => ({ city, cityEn })),
        }),
      ),
    };
  }),

  implement(endpoints.concerts.places, async ({ c, deps }) => {
    const rows = await deps.db
      .select({
        city: sql<string>`min(${concerts.city})`,
        cityEn: concerts.cityEn,
        country: concerts.country,
        count,
      })
      .from(concerts)
      .where(gte(concerts.day, viewerDay(c)))
      .groupBy(concerts.cityEn, concerts.country)
      .orderBy(desc(count), asc(concerts.cityEn));
    const countries = new Map<string, number>();
    for (const r of rows) if (r.country) countries.set(r.country, (countries.get(r.country) ?? 0) + r.count);
    return {
      countries: [...countries].map(([code, n]) => ({ code, count: n })).sort((a, b) => b.count - a.count),
      cities: rows,
    };
  }),

  implement(endpoints.concerts.mine, async ({ c, deps, query, user }) => {
    const { db } = deps;
    const rows = await db
      .select()
      .from(concerts)
      .where(
        and(
          gte(concerts.day, viewerDay(c)),
          query.country ? eq(concerts.country, query.country.toUpperCase()) : undefined,
          inArray(
            concerts.id,
            db
              .select({ id: concertArtists.concertId })
              .from(concertArtists)
              .innerJoin(artistFollows, eq(artistFollows.artistId, concertArtists.artistId))
              .where(eq(artistFollows.userId, user.id)),
          ),
        ),
      )
      .orderBy(...soonest)
      .limit(60);
    return { items: await hydrate(db, rows) };
  }),

  implement(endpoints.admin.concertSync, ({ deps }) => runConcertSync(deps)),
];

/** Маршрут на Vercel живе 300 с (app/v1/cron/concerts/route.ts): майже весь час — паузи між запитами. */
const CRON_BUDGET_MS = 270_000;

export function cronConcertSync(deps: Deps) {
  return async (c: Context<AppEnv>) => {
    cronOnly(deps, c);
    return c.json(await runConcertSync(deps, { budgetMs: CRON_BUDGET_MS }));
  };
}
