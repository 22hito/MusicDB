/**
 * Оновлення концертів (cron кожні дві години й кнопка в адмінці). Кожен запуск робить стільки, скільки встигне:
 *
 * 1. Афіші, де все є в списку (Вечорниці, numotamo, moemisto): двічі на день читаємо список і звіряємо з базою.
 * 2. Афіші, де подія описана на своїй сторінці (TicketsBox, Gastroli, SoldOut, mticket): нові й давно не перевірені
 *    сторінки читаємо по одній на секунду.
 * 3. Де в списку є не все (верхня ціна, двері, адреса), дочитуємо сторінки подій так само потроху.
 * 4. Світові концерти: двічі на день читаємо готовий список (world-file.ts) і беремо виконавців, які є в каталозі.
 *
 * Концерт зник зі списку — прибираємо. Джерела опитуються водночас: у кожного своя черга й своя пауза. Недоступне
 * джерело решті не заважає, а його концерти лишаються, доки воно не відповість.
 */
import {
  artistFollows,
  artists,
  concertArtists,
  concertChecks,
  concerts,
  type Database,
  normalizeName,
  notifications,
  slugify,
} from "@musicdb/db";
import { and, eq, gt, gte, inArray, isNotNull, isNull, lt, ne, or, sql } from "drizzle-orm";
import type { Deps } from "../../context";
import { addDays, dayIn, SOURCE_ZONE } from "../releases-feed/text";
import { notify } from "../social/notify";
import { billing, nameKeys, sameShow, titleKey } from "./match";
import { worldCity } from "./places";
import {
  DETAILS,
  FEEDS,
  type FeedEvent,
  type FeedName,
  LISTS,
  type ListName,
  pause,
  readDetails,
  readEvent,
  settle,
} from "./ukraine";
import { worldArtists, worldFile } from "./world";

export type ConcertSyncStats = {
  created: number;
  updated: number;
  removed: number;
  /** Прочитані цілком списки й сторінки подій. */
  lists: number;
  pages: number;
  notified: number;
  errors: string[];
};

type Row = Omit<typeof concerts.$inferInsert, "id" | "dedupeKey" | "createdAt" | "updatedAt">;
type Fresh = { artistIds: string[]; city: string };
type Ctx = {
  deps: Deps;
  db: Database;
  today: string;
  deadline: number;
  stats: ConcertSyncStats;
  fresh: Fresh[];
};

const RECHECK_LIST_HOURS = 11;
const RECHECK_PAGE_HOURS = 44;
/** Відтоді сторінки читаємо повністю: з усіма сеансами, видами квитків, дверима й адресою. */
const FULL_READ_SINCE = new Date("2026-12-30T18:00:00Z");
/** Афіша просить її не читати: цього запуску більше не чіпаємо. */
const REFUSED = / (401|403|429)$/;
/** Одному виконавцеві — не більше одного сповіщення про концерти за два тижні. */
const NOTIFY_DAYS = 14;

const staleSql = (hours: number) =>
  or(isNull(concertChecks.checkedAt), lt(concertChecks.checkedAt, new Date(Date.now() - hours * 3_600_000)));
const checked = (ctx: Ctx, key: string) =>
  ctx.db.update(concertChecks).set({ checkedAt: new Date() }).where(eq(concertChecks.key, key));

// ─── Запис ─────────────────────────────────────────────────────────────────

/** У фестивалю на кілька днів може бути й окремий запис на перший день. */
const span = (row: { festival?: boolean; day: string; until?: string | null }) =>
  row.festival && row.until ? `${row.day}..${row.until}` : row.day;

/** Зберігає концерт. Той самий концерт з іншої афіші не дублюється; афіша з квитками важливіша за MusicBrainz. */
async function save(ctx: Ctx, row: Row, artistIds: string[], quiet: boolean) {
  const { db } = ctx;
  const who = row.festival || !artistIds[0] ? titleKey(row.title) : artistIds[0];
  const values = { ...row, dedupeKey: `${span(row)}|${slugify(row.cityEn)}|${who}` };
  const near = await db
    .select({
      id: concerts.id,
      source: concerts.source,
      key: concerts.sourceKey,
      dedupeKey: concerts.dedupeKey,
      tickets: concerts.tickets,
      title: concerts.title,
      time: concerts.time,
    })
    .from(concerts)
    .where(
      or(
        and(eq(concerts.day, row.day), eq(concerts.cityEn, row.cityEn)),
        and(eq(concerts.source, row.source), eq(concerts.sourceKey, row.sourceKey)),
      ),
    );
  const same = near.find((k) => k.source === row.source && k.key === row.sourceKey);
  const twin = near.find(
    (k) =>
      k !== same &&
      (k.dedupeKey === values.dedupeKey ||
        // Ту саму програму назвали трохи інакше.
        ((k.time ? k.time === row.time || !row.time : k.source !== row.source) &&
          sameShow(k.title, row.title))),
  );
  if (twin && same) await db.delete(concerts).where(eq(concerts.id, same.id));
  const listed = twin?.tickets && twin.source !== "musicbrainz";
  if (twin && (listed || !row.tickets || row.source === "musicbrainz")) return;
  const target = twin ?? same;
  let id = target?.id;
  if (id) {
    // Інша афіша — інші й подробиці: старі не лишаємо, сторінку дочитаємо заново.
    const reset = twin && {
      priceMax: null,
      doors: null,
      address: null,
      options: null,
      lineup: null,
      detailsAt: null,
    };
    await db
      .update(concerts)
      .set({ ...reset, ...Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined)) })
      .where(eq(concerts.id, id));
    ctx.stats.updated++;
  } else {
    const [made] = await db
      .insert(concerts)
      .values(values)
      .onConflictDoNothing()
      .returning({ id: concerts.id });
    if (!made) return;
    id = made.id;
    ctx.stats.created++;
    if (!quiet && artistIds.length) ctx.fresh.push({ artistIds, city: row.city });
  }
  await db.delete(concertArtists).where(eq(concertArtists.concertId, id));
  if (artistIds.length)
    await db
      .insert(concertArtists)
      .values(artistIds.map((artistId, position) => ({ concertId: id, artistId, position })))
      .onConflictDoNothing();
}

const remove = async (ctx: Ctx, where: Parameters<ReturnType<Database["delete"]>["where"]>[0]) => {
  const gone = await ctx.db.delete(concerts).where(where).returning({ id: concerts.id });
  ctx.stats.removed += gone.length;
};

// ─── Українські афіші ──────────────────────────────────────────────────────

/**
 * Виконавці з назви афіші. Імені замало: «Queen», «Chico» чи «Lama» є в багатьох країнах, а в наших афішах під
 * світовими іменами часто грають триб'юти. Тому вагома ознака — артист з України або співає кирилицею. Без неї
 * досить точного імені лише для невеликого виконавця, про країну якого нічого не відомо, — і лише коли назва складається з
 * нього самого: «Billie Eilish & Lana Del Rey» грає місцевий оркестр. На гастролях за кордоном (touring) триб'юти під
 * чужим іменем не їздять, тож там вистачає точного імені.
 */
async function billedArtists(db: Database, groups: string[][], touring = false): Promise<string[]> {
  if (!groups.length) return [];
  const keys = groups.flat().map(nameKeys);
  const slugs = keys.map((k) => k.slug).filter((s) => s.length > 2 && s !== "item");
  const rows = await db
    .select({
      id: artists.id,
      name: artists.normalizedName,
      slug: artists.slug,
      tracks: artists.trackCount,
      country: artists.country,
      ours: sql<boolean>`(${artists.country} = 'UA' or ${artists.name} ~* '[а-яіїєґ]' or ${artists.country} is null and exists (
        select 1 from track_artists ta join tracks t on t.id = ta.track_id
        where ta.artist_id = ${artists.id} and t.title ~* '[а-яіїєґ]'))`,
    })
    .from(artists)
    .where(
      and(
        gt(artists.trackCount, 0),
        or(
          inArray(
            artists.normalizedName,
            keys.map((k) => k.name),
          ),
          slugs.length ? inArray(artists.slug, slugs) : undefined,
        ),
      ),
    );
  const pick = (variants: string[], whole = false) => {
    const k = variants.map(nameKeys);
    const same = (r: (typeof rows)[number]) => k.some((x) => x.name === r.name);
    return rows
      .filter((r) =>
        r.ours
          ? same(r) || (slugs.includes(r.slug) && k.some((x) => x.slug === r.slug))
          : whole && same(r) && (touring || (!r.country && r.tracks < 100 && r.name.length >= 5)),
      )
      .sort((a, b) => Number(b.ours) - Number(a.ours) || b.tracks - a.tracks)[0]?.id;
  };
  const whole = pick(groups[0]!, true);
  if (whole) return [whole];
  return [...new Set(groups.slice(1).flatMap((g) => pick(g) ?? []))];
}

/** Від скількох упізнаних в одному списку віримо, що це справді учасники фестивалю, а не випадкові слова. */
const LINEUP_MIN = 3;

/**
 * Учасники фестивалю. Там світові імена справжні, тож досить точного збігу, — але лише коли в одному списку каталог
 * упізнав кількох. З однойменних беремо того, у кого більше пісень.
 */
async function festivalArtists(db: Database, lists: string[][]) {
  const names = lists.map((l) => [...new Set(l.map(normalizeName))]);
  if (!names.some((l) => l.length >= LINEUP_MIN)) return null;
  const rows = await db
    .select({ id: artists.id, name: artists.normalizedName })
    .from(artists)
    .where(and(gt(artists.trackCount, 0), inArray(artists.normalizedName, [...new Set(names.flat())])))
    .orderBy(artists.trackCount);
  const byName = new Map(rows.map((r) => [r.name, r.id]));
  const known = names.map((l) => l.flatMap((n) => byName.get(n) ?? []));
  if (!known.some((l) => l.length >= LINEUP_MIN)) return null;
  return {
    artistIds: [...new Set(known.filter((l) => l.length > 1).flat())],
    // Решта списку — теж учасники, просто їх ще немає в каталозі.
    lineup: [
      ...new Map(
        lists.flatMap((l, i) => (known[i]!.length > 1 ? l : [])).map((n) => [normalizeName(n), n]),
      ).values(),
    ],
  };
}

type Bill = { artistIds: string[]; lineup: string[] | null };

/** Чи концерт і хто на ньому; null — минув, скасовано або це не музика. */
async function readBill(ctx: Ctx, event: FeedEvent | null): Promise<Bill | null> {
  if (!event || (event.until ?? event.day) < ctx.today) return null;
  const { performers = [] } = event;
  if (event.festival) {
    // Назва самого фестивалю й місто — не учасники.
    const own = normalizeName(`${event.title} ${event.city} ${event.cityEn}`);
    const lists = [performers, ...(event.lineup ?? [])].map((l) =>
      l.filter((n) => !own.includes(normalizeName(n))),
    );
    const playing = await festivalArtists(ctx.db, lists);
    if (playing) return playing;
  }
  const title = normalizeName(event.title);
  // Кого афіша назвала сама — надійніше за здогад із назви. А якщо в назві його немає, то назва — про те, що грають.
  // На гастрольних афішах це радше те саме ім'я іншим письмом: «MUR» і «МУР».
  const covers =
    !event.touring && performers.length > 0 && !performers.some((p) => title.includes(normalizeName(p)));
  // «Монатик (Monatik)» — одна людина двома написаннями.
  const people = performers.map((p) => [p, ...p.split(/\s*[()]\s*/).filter((x) => x && x !== p)]);
  const named = people.length > 1 ? [[performers.join(" & ")], ...people] : people;
  const known = await billedArtists(ctx.db, named, event.touring);
  const artistIds =
    known.length || covers ? known : await billedArtists(ctx.db, billing(event.title), event.touring);
  return event.music || artistIds.length
    ? { artistIds, lineup: performers.length > 1 ? performers : null }
    : null;
}

async function savePage(
  ctx: Ctx,
  source: FeedName | ListName,
  url: string,
  quiet: boolean,
  read: FeedEvent | null,
) {
  const event = read && settle(read, ctx.today);
  const bill = await readBill(ctx, event);
  if (!event || !bill) {
    await remove(ctx, and(eq(concerts.source, source), eq(concerts.sourceKey, url)));
    return;
  }
  const { music: _, performers: __, touring: ___, ...facts } = event;
  await save(
    ctx,
    { ...facts, options: event.options ?? null, lineup: bill.lineup, source, sourceKey: url, url },
    bill.artistIds,
    quiet,
  );
}

const FACTS = [
  "title",
  "festival",
  "day",
  "until",
  "time",
  "doors",
  "city",
  "venue",
  "address",
  "price",
  "priceMax",
  "currency",
  "tickets",
] as const;
/** Чого афіша не каже (undefined), того й не порівнюємо: це могли дочитати зі сторінки події. */
const unchanged = (old: typeof concerts.$inferSelect, now: Partial<Row>) =>
  FACTS.every((f) => now[f] === undefined || old[f] === now[f]);

/** Афіша, де все є в списку. Не встигли до кінця — наступний запуск пропустить уже збережене й продовжить. */
async function syncList(ctx: Ctx, source: ListName) {
  const { db } = ctx;
  const key = `list:${source}`;
  await db.insert(concertChecks).values({ key, source }).onConflictDoNothing();
  const [check] = await db.select().from(concertChecks).where(eq(concertChecks.key, key));
  if (check?.checkedAt && Date.now() - check.checkedAt.getTime() < RECHECK_LIST_HOURS * 3_600_000) return;
  let list: Awaited<ReturnType<(typeof LISTS)[ListName]>>;
  try {
    list = await LISTS[source]();
  } catch (err) {
    // Відмовили — не наполягаємо й питаємо аж за пів дня.
    if (err instanceof Error && REFUSED.test(err.message)) await checked(ctx, key);
    throw err;
  }
  const rows = await db
    .select({
      row: concerts,
      billed: sql<boolean>`exists (select 1 from ${concertArtists} where ${concertArtists.concertId} = ${concerts.id})`,
    })
    .from(concerts)
    .where(eq(concerts.source, source));
  const had = new Map(rows.map((r) => [r.row.sourceKey, r]));
  if (!list.size || list.size < had.size / 2) throw new Error(`${source}: у списку лише ${list.size}`);
  // Перше наповнення може тривати кілька запусків: доки список не дочитано, мовчимо.
  const quiet = !check?.checkedAt || !had.size;
  for (const [url, event] of list) {
    if (Date.now() > ctx.deadline - 3000) return;
    const old = had.get(url);
    const { options: _, lineup: __, ...facts } = event ?? {};
    const same = old && event && unchanged(old.row, facts);
    // Нічого не змінилося; артист без збігу міг тим часом з'явитися в каталозі, тож таких звіряємо щоразу.
    if (same && ((old.billed && !event.festival) || !(await readBill(ctx, event))?.artistIds.length))
      continue;
    await savePage(ctx, source, url, quiet, event);
  }
  const gone = [...had.keys()].filter((url) => !list.has(url));
  if (gone.length) await remove(ctx, and(eq(concerts.source, source), inArray(concerts.sourceKey, gone)));
  ctx.stats.lists++;
  await checked(ctx, key);
}

/** Дочитує сторінки подій: найближчі й ще не читані — першими. */
async function syncDetails(ctx: Ctx, source: ListName) {
  if (!DETAILS[source]) return;
  const queue = await ctx.db
    .select({ id: concerts.id, url: concerts.url })
    .from(concerts)
    .where(
      and(
        eq(concerts.source, source),
        or(
          isNull(concerts.detailsAt),
          lt(concerts.detailsAt, new Date(Date.now() - RECHECK_PAGE_HOURS * 3_600_000)),
        ),
      ),
    )
    .orderBy(sql`${concerts.detailsAt} asc nulls first`, concerts.day)
    .limit(250);
  for (const { id, url } of queue) {
    if (Date.now() > ctx.deadline - 3000) return;
    await pause();
    let found: Awaited<ReturnType<typeof readDetails>> = {};
    try {
      found = await readDetails(source, url);
      ctx.stats.pages++;
    } catch (err) {
      const text = err instanceof Error ? err.message : String(err);
      if (REFUSED.test(text)) throw err;
      ctx.stats.errors.push(text);
    }
    await ctx.db
      .update(concerts)
      .set({ ...found, detailsAt: new Date() })
      .where(eq(concerts.id, id));
  }
}

/**
 * Перший із кількох днів минув — показуємо наступний. Сеанси вже в базі, тож афішу для цього не питаємо; фестиваль, квиток
 * на який діє ще й сьогодні, лишається зі своїми днями.
 */
async function advance(ctx: Ctx) {
  const rows = await ctx.db
    .select()
    .from(concerts)
    .where(and(lt(concerts.day, ctx.today), gte(concerts.until, ctx.today), isNotNull(concerts.options)));
  for (const row of rows) {
    const now = settle(row, ctx.today);
    if (!now || (now.day === row.day && now.options?.length === row.options?.length)) continue;
    const { day, until, time, doors, price, priceMax, tickets, options } = now;
    const dedupeKey = [span(now), ...row.dedupeKey.split("|").slice(1)].join("|");
    const [taken] = await ctx.db
      .select({ id: concerts.id })
      .from(concerts)
      .where(and(eq(concerts.dedupeKey, dedupeKey), ne(concerts.id, row.id)));
    if (taken) await remove(ctx, eq(concerts.id, row.id));
    else
      await ctx.db
        .update(concerts)
        .set({ day, until, time, doors, price, priceMax, tickets, options, dedupeKey })
        .where(eq(concerts.id, row.id));
  }
}

async function syncFeed(ctx: Ctx, source: FeedName) {
  const { db } = ctx;
  const urls = await FEEDS[source]();
  const [had] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(concertChecks)
    .where(eq(concertChecks.source, source));
  // Порожній або раптом удвічі коротший список — радше збій сайту, ніж скасовані концерти.
  if (!urls.length || urls.length < had!.n / 2) throw new Error(`${source}: у списку лише ${urls.length}`);
  const seenAt = new Date();
  await db
    .insert(concertChecks)
    .values(urls.map((key) => ({ key, source, seenAt, quiet: had!.n === 0 })))
    .onConflictDoUpdate({ target: concertChecks.key, set: { seenAt } });
  const gone = await db
    .delete(concertChecks)
    .where(and(eq(concertChecks.source, source), lt(concertChecks.seenAt, seenAt)))
    .returning({ key: concertChecks.key });
  if (gone.length)
    await remove(
      ctx,
      and(
        eq(concerts.source, source),
        inArray(
          concerts.sourceKey,
          gone.map((g) => g.key),
        ),
      ),
    );
  const queue = await db
    .select({ key: concertChecks.key, quiet: concertChecks.quiet })
    .from(concertChecks)
    .where(
      and(
        eq(concertChecks.source, source),
        or(
          staleSql(RECHECK_PAGE_HOURS),
          // Фестивалі, прочитані до того, як ми навчилися діставати учасників з опису.
          sql`${concertChecks.key} ~* 'fest' and exists (select 1 from ${concerts} where ${concerts.source} = ${source}
            and ${concerts.sourceKey} = ${concertChecks.key} and not ${concerts.festival})`,
          // Прочитані до того, як ми навчилися зберігати всі сеанси й види квитків.
          lt(concertChecks.checkedAt, FULL_READ_SINCE),
        ),
      ),
    )
    .orderBy(sql`${concertChecks.checkedAt} asc nulls first`)
    .limit(250);
  for (const { key, quiet } of queue) {
    if (Date.now() > ctx.deadline - 3000) return;
    await pause();
    try {
      await savePage(ctx, source, key, quiet, await readEvent(key));
      ctx.stats.pages++;
    } catch (err) {
      const text = err instanceof Error ? err.message : String(err);
      if (REFUSED.test(text)) throw err;
      if (/ (404|410)$/.test(text))
        await remove(ctx, and(eq(concerts.source, source), eq(concerts.sourceKey, key)));
      else ctx.stats.errors.push(text);
    }
    await checked(ctx, key);
  }
}

// ─── Світові концерти ──────────────────────────────────────────────────────

async function syncWorld(ctx: Ctx) {
  const { db } = ctx;
  const source = "musicbrainz";
  const key = "world";
  await db.insert(concertChecks).values({ key, source }).onConflictDoNothing();
  // Раніше тут були відрізки часу, якими читали сам MusicBrainz.
  await db.delete(concertChecks).where(and(eq(concertChecks.source, source), ne(concertChecks.key, key)));
  const [check] = await db.select().from(concertChecks).where(eq(concertChecks.key, key));
  if (check?.checkedAt && Date.now() - check.checkedAt.getTime() < RECHECK_LIST_HOURS * 3_600_000) return;
  const file = await worldFile();
  if (!file.concerts.length) throw new Error("world-concerts: порожній список");
  const known = await worldArtists(db, file.artists, ctx.deadline - 60_000);
  const ahead = file.concerts.flatMap((c) => {
    const artistIds = [...new Set(c.who.flatMap((mbid) => known.get(mbid) ?? []))].slice(0, 60);
    return (c.until ?? c.day) >= ctx.today && artistIds.length ? [{ ...c, artistIds }] : [];
  });
  const rows = await db
    .select({
      row: concerts,
      artistIds: sql<
        string[]
      >`array(select ${concertArtists.artistId} from ${concertArtists} where ${concertArtists.concertId} = ${concerts.id} order by ${concertArtists.position})`,
    })
    .from(concerts)
    .where(eq(concerts.source, source));
  const had = new Map(rows.map((r) => [r.row.sourceKey, r]));
  const quiet = !check?.checkedAt || !had.size;
  for (const { artistIds, who, id, name, ...c } of ahead) {
    if (Date.now() > ctx.deadline - 3000) return;
    const row: Row = {
      ...c,
      ...worldCity(c.city),
      until: c.until ?? null,
      lineup: who.length > 1 ? who.map((mbid) => file.artists[mbid]!.name).slice(0, 150) : null,
      title: name,
      source,
      sourceKey: id,
    };
    const old = had.get(id);
    const same =
      old &&
      old.artistIds.join() === artistIds.join() &&
      old.row.url === row.url &&
      (old.row.lineup?.join() ?? null) === (row.lineup?.join() ?? null) &&
      unchanged(old.row, row);
    if (!same) await save(ctx, row, artistIds, quiet);
  }
  // Скасовані, перенесені на інші дні або видалені редакторами.
  const now = new Set(ahead.map((c) => c.id));
  const gone = [...had.keys()].filter((id) => !now.has(id));
  if (gone.length) await remove(ctx, and(eq(concerts.source, source), inArray(concerts.sourceKey, gone)));
  ctx.stats.lists++;
  await checked(ctx, key);
}

// ─── Сповіщення ────────────────────────────────────────────────────────────

async function announce(ctx: Ctx) {
  const { db } = ctx;
  const cities = new Map<string, Set<string>>();
  for (const f of ctx.fresh)
    for (const id of f.artistIds) cities.set(id, (cities.get(id) ?? new Set()).add(f.city));
  if (!cities.size) return;
  const fans = await db
    .select({
      artistId: artistFollows.artistId,
      userId: artistFollows.userId,
      name: artists.name,
      slug: artists.slug,
    })
    .from(artistFollows)
    .innerJoin(artists, eq(artists.id, artistFollows.artistId))
    .where(inArray(artistFollows.artistId, [...cities.keys()]));
  const told = await db
    .select({ userId: notifications.userId, slug: notifications.entityId })
    .from(notifications)
    .where(
      and(
        eq(notifications.type, "concert_announced"),
        gt(notifications.createdAt, new Date(Date.now() - NOTIFY_DAYS * 86_400_000)),
      ),
    );
  const already = new Set(told.map((r) => `${r.userId}|${r.slug}`));
  for (const [artistId, where] of cities) {
    const mine = fans.filter((f) => f.artistId === artistId && !already.has(`${f.userId}|${f.slug}`));
    if (!mine[0]) continue;
    const list = [...where];
    await notify(
      ctx.deps,
      mine.map((f) => f.userId),
      {
        type: "concert_announced",
        entityType: "artist_concerts",
        entityId: mine[0].slug,
        data: {
          artist: mine[0].name,
          cities: list.slice(0, 3).join(", ") + (list.length > 3 ? ` +${list.length - 3}` : ""),
        },
      },
    );
    ctx.stats.notified += mine.length;
  }
}

// ─── Запуск ────────────────────────────────────────────────────────────────

export async function runConcertSync(
  deps: Deps,
  opts: { budgetMs?: number; today?: string } = {},
): Promise<ConcertSyncStats> {
  const stats: ConcertSyncStats = {
    created: 0,
    updated: 0,
    removed: 0,
    lists: 0,
    pages: 0,
    notified: 0,
    errors: [],
  };
  const ctx: Ctx = {
    deps,
    db: deps.db,
    today: opts.today ?? dayIn(SOURCE_ZONE),
    deadline: Date.now() + (opts.budgetMs ?? 45_000),
    stats,
    fresh: [],
  };
  // Учорашній концерт ще може бути сьогоднішнім за океаном.
  await remove(ctx, sql`coalesce(${concerts.until}, ${concerts.day}) < ${addDays(ctx.today, -1)}`);
  await advance(ctx);
  const guard = async (name: string, work: Promise<void>) => {
    try {
      await work;
    } catch (err) {
      stats.errors.push(err instanceof Error ? err.message : String(err));
      deps.log.warn({ err, source: name }, "concert source failed");
    }
  };
  await Promise.all([
    ...(Object.keys(LISTS) as ListName[]).map((f) =>
      guard(
        f,
        syncList(ctx, f).then(() => syncDetails(ctx, f)),
      ),
    ),
    ...(Object.keys(FEEDS) as FeedName[]).map((f) => guard(f, syncFeed(ctx, f))),
    guard("world", syncWorld(ctx)),
  ]);
  await announce(ctx);
  deps.log.info({ ...stats }, "concert sync");
  return stats;
}
