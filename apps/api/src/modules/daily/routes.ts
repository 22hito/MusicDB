/**
 * «Пісня дня»: номер дня однозначно задає пісню, сервер віддає уривок без назви й перевіряє відповіді. Нова
 * пісня — опівночі за Києвом, для всіх одночасно, щоб друзі порівнювали той самий день. У базі лежить лише
 * підсумок зіграного дня: з нього «скільки людей вгадали» й рейтинг тижня серед друзів.
 */
import { type DailyStats, endpoints } from "@musicdb/contracts";
import { type DbOrTx, dailyResults, userFollows, users } from "@musicdb/db";
import {
  DAILY_SECONDS,
  type DailyMode,
  dailyMark,
  dailyNumber,
  dailyPoints,
  dailySong,
  dailySongFor,
} from "@musicdb/groove";
import { and, count, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { implement } from "../../http/endpoint";
import { ApiError, badRequest, notFound } from "../../http/errors";
import { memo } from "../../http/memo";
import { DEFAULT_ZONE } from "../../http/zone";
import { loadTracks, loadUserRefs } from "../catalog/hydrate";
import { inCatalog } from "../lab/routes";
import { deezer } from "../releases-feed/sources";
import { addDays, dayIn } from "../releases-feed/text";

export const today = () => dayIn(DEFAULT_ZONE, new Date());

/** Найближча північ за Києвом: перебираємо можливі зміщення поясу (узимку +2, улітку +3). */
export function nextMidnight(day: string): Date {
  const next = addDays(day, 1);
  for (const offset of [3, 2]) {
    const at = new Date(Date.parse(next) - offset * 3600_000);
    if (dayIn(DEFAULT_ZONE, at) === next) return at;
  }
  return new Date(Date.parse(next));
}

const load = (id: number) =>
  memo(`daily:${id}`, 5 * 60_000, async () => {
    const t = await deezer.track(id);
    if (!t?.preview) throw new Error(`daily ${id}: немає уривка`);
    return t;
  });

/** Майбутні дні — секрет. */
function songOf(number: number, mode: DailyMode) {
  if (number > dailyNumber(today())) throw notFound("daily");
  return dailySongFor(number, mode);
}

async function statsOf(db: DbOrTx, mode: DailyMode, number: number): Promise<DailyStats> {
  const rows = await db
    .select({ solved: dailyResults.solved, n: count() })
    .from(dailyResults)
    .where(and(eq(dailyResults.mode, mode), eq(dailyResults.number, number)))
    .groupBy(dailyResults.solved);
  const by = new Map(rows.map((r) => [r.solved, r.n]));
  return {
    players: rows.reduce((s, r) => s + r.n, 0),
    solved: DAILY_SECONDS.map((_, i) => by.get(i + 1) ?? 0),
  };
}

export const dailyRoutes = [
  implement(endpoints.daily.today, async ({ deps, query }) => {
    const day = today();
    const number = dailyNumber(day);
    const song = await load(dailySongFor(number, query.mode).id).catch((err) => {
      deps.log.warn({ err }, "daily song unavailable");
      throw new ApiError(503, "unavailable", "Уривок тимчасово недоступний, спробуйте за хвилину");
    });
    return { number, url: song.preview!, nextAt: nextMidnight(day).toISOString() };
  }),

  implement(endpoints.daily.board, async ({ deps, user, query }) => {
    const db = deps.db;
    const day = today();
    // Понеділок: getUTCDay рахує від неділі.
    const monday = addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
    const first = dailyNumber(monday);
    // Приватний профіль видно в рейтингу лише взаємним підписникам — як і його прослуховування.
    const people = await db
      .select({ id: users.id })
      .from(userFollows)
      .innerJoin(users, eq(users.id, userFollows.followeeId))
      .where(
        and(
          eq(userFollows.followerId, user.id),
          isNull(users.deletedAt),
          sql`(not ${users.isPrivate} or exists (
            select 1 from ${userFollows} back
            where back.follower_id = ${users.id} and back.followee_id = ${user.id}))`,
        ),
      );
    const ids = [user.id, ...people.map((p) => p.id)];
    const rows = await db
      .select({ userId: dailyResults.userId, number: dailyResults.number, solved: dailyResults.solved })
      .from(dailyResults)
      .where(
        and(
          eq(dailyResults.mode, query.mode),
          inArray(dailyResults.userId, ids),
          gte(dailyResults.number, first),
          lte(dailyResults.number, first + 6),
        ),
      );
    const days = new Map<string, (number | null)[]>([[user.id, Array(7).fill(null)]]);
    for (const r of rows) {
      const line = days.get(r.userId!) ?? Array(7).fill(null);
      line[r.number - first] = r.solved;
      days.set(r.userId!, line);
    }
    const refs = await loadUserRefs(db, [...days.keys()]);
    return {
      items: [...days]
        .flatMap(([id, line]) => {
          const ref = refs.get(id);
          return ref
            ? [{ user: ref, days: line, points: line.reduce<number>((s, x) => s + dailyPoints(x ?? 0), 0) }]
            : [];
        })
        .sort((a, b) => b.points - a.points)
        .slice(0, 50),
    };
  }),

  implement(endpoints.daily.guess, async ({ params, query, body }) => {
    const mark = dailyMark(dailySong(body.songId, query.mode), songOf(params.number, query.mode));
    return {
      correct: mark === "hit",
      sameArtist: mark === "hit" || mark === "near",
      sameGenre: mark === "hit" || mark === "genre",
    };
  }),

  implement(endpoints.daily.answer, async ({ deps, params, query }) => {
    const song = songOf(params.number, query.mode);
    const t = await load(song.id).catch(() => null);
    const trackId = t && (await inCatalog(deps.db, t));
    const [track] = trackId ? await loadTracks(deps.db, [trackId]) : [];
    return {
      songId: song.id,
      artist: song.artist,
      title: song.title,
      coverUrl: t?.album?.cover_big ?? null,
      track: track ?? null,
    };
  }),

  implement(endpoints.daily.stats, async ({ deps, params, query }) =>
    statsOf(deps.db, query.mode, params.number),
  ),

  implement(endpoints.daily.result, async ({ deps, user, params, query, body }) => {
    const { mode } = query;
    const now = dailyNumber(today());
    // Учорашню гру ще приймаємо: людина могла почати її до півночі.
    if (params.number > now || params.number < now - 1) throw badRequest("closed", "Цей день уже закрито");
    const song = dailySongFor(params.number, mode);
    const at = body.tries.findIndex((id) => id > 0 && dailyMark(dailySong(id, mode), song) === "hit");
    const over = at >= 0 ? at === body.tries.length - 1 : body.tries.length === DAILY_SECONDS.length;
    if (!over) throw badRequest("unfinished", "Гру ще не дограно");
    const guest = `g:${body.player}`;
    await deps.db.transaction(async (tx) => {
      if (user)
        // Зіграли гостем, а потім увійшли: це та сама людина.
        await tx
          .delete(dailyResults)
          .where(
            and(
              eq(dailyResults.mode, mode),
              eq(dailyResults.number, params.number),
              eq(dailyResults.player, guest),
            ),
          );
      await tx
        .insert(dailyResults)
        .values({
          mode,
          number: params.number,
          player: user ? `u:${user.id}` : guest,
          userId: user?.id ?? null,
          solved: at + 1,
        })
        .onConflictDoNothing();
    });
    return statsOf(deps.db, mode, params.number);
  }),
];
