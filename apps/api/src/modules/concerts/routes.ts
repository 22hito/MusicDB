/** Концерти: список за датою, тури, міста, концерти улюблених виконавців і запуск оновлення. */
import { type Concert, type ConcertTour, endpoints } from "@musicdb/contracts";
import {
  artistFollows,
  artists,
  concertArtists,
  concerts,
  type DbOrTx,
  normalizeName,
  slugify,
} from "@musicdb/db";
import { and, asc, desc, eq, getTableColumns, inArray, sql } from "drizzle-orm";
import type { Context } from "hono";
import type { AppEnv, Deps } from "../../context";
import { offsetPage, readOffset } from "../../http/cursor";
import { implement } from "../../http/endpoint";
import { notFound } from "../../http/errors";
import { viewerDay } from "../../http/zone";
import { group } from "../catalog/hydrate";
import { cronOnly } from "../releases-feed/routes";
import { runConcertSync } from "./sync";

/** Без самих варіантів і складу: у списку досить знати, скільки їх, решту картка питає окремо. */
const { options: _options, lineup: _lineup, ...plain } = getTableColumns(concerts);
const CARD = {
  ...plain,
  options: sql<number>`coalesce(jsonb_array_length(${concerts.options}), 0)`,
  dates: sql<number>`(select count(distinct o->>'day')::int from jsonb_array_elements(coalesce(${concerts.options}, '[]')) o)`,
  acts: sql<number>`coalesce(jsonb_array_length(${concerts.lineup}), 0)`,
};
type Card = Omit<typeof concerts.$inferSelect, "options" | "lineup"> & {
  options: number;
  dates: number;
  acts: number;
};

/** Ще не минув: у фестивалю рахуємо останній день. */
const ahead = (today: string) => sql`coalesce(${concerts.until}, ${concerts.day}) >= ${today}`;

async function hydrate(db: DbOrTx, rows: Card[]): Promise<Concert[]> {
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
    until: r.until,
    time: r.time,
    doors: r.doors,
    city: r.city,
    cityEn: r.cityEn,
    country: r.country,
    venue: r.venue,
    address: r.address,
    price: r.price,
    priceMax: r.priceMax,
    currency: r.currency,
    options: r.options,
    dates: r.dates,
    acts: r.acts,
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
    .select(CARD)
    .from(concerts)
    .where(and(ahead(today), byArtist(db, artistId)))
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
      .select(CARD)
      .from(concerts)
      .where(
        and(
          ahead(viewerDay(c)),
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
    const touring = and(
      ahead(viewerDay(c)),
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
      .where(touring)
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
            touring,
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
      .where(ahead(viewerDay(c)))
      .groupBy(concerts.cityEn, concerts.country)
      .orderBy(desc(count), asc(concerts.cityEn));
    const countries = new Map<string, number>();
    for (const r of rows) if (r.country) countries.set(r.country, (countries.get(r.country) ?? 0) + r.count);
    return {
      countries: [...countries].map(([code, n]) => ({ code, count: n })).sort((a, b) => b.count - a.count),
      cities: rows,
    };
  }),

  /** Усе з афіші: кожен вид квитка й кожен учасник, а не лише ті, кого можна послухати. */
  implement(endpoints.concerts.detail, async ({ deps, params }) => {
    const { db } = deps;
    const [row] = await db.select().from(concerts).where(eq(concerts.id, params.id));
    if (!row) throw notFound("concert");
    const known = await db
      .select({ name: artists.name, key: artists.normalizedName, slug: artists.slug })
      .from(concertArtists)
      .innerJoin(artists, eq(artists.id, concertArtists.artistId))
      .where(eq(concertArtists.concertId, row.id))
      .orderBy(asc(concertArtists.position));
    const left = new Map(known.map((a) => [a.key, a]));
    const bySlug = new Map(known.map((a) => [a.slug, a]));
    const lineup = (row.lineup ?? []).map((name) => {
      const a = left.get(normalizeName(name)) ?? bySlug.get(slugify(name));
      if (a) left.delete(a.key);
      return { name: a?.name ?? name, slug: a?.slug ?? null };
    });
    return {
      id: row.id,
      options: (row.options ?? []).map((o) => ({ ...o, url: o.url ?? row.url })),
      // Кого впізнали під іншим написанням, той теж має бути в списку.
      lineup: [...[...left.values()].map(({ name, slug }) => ({ name, slug })), ...lineup],
    };
  }),

  implement(endpoints.concerts.mine, async ({ c, deps, query, user }) => {
    const { db } = deps;
    const rows = await db
      .select(CARD)
      .from(concerts)
      .where(
        and(
          ahead(viewerDay(c)),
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
