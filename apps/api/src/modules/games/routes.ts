/** Квізи (уривки й обкладинки пісень із закритого списку) і «Батл тижня» зі спільним голосуванням. */
import { endpoints, type WeeklyBattle } from "@musicdb/contracts";
import { weeklyVotes } from "@musicdb/db";
import {
  GAME_SONG_IDS,
  stageEnds,
  stageOfMatch,
  weekBracket,
  weekNumber,
  weekSongs,
  weekStage,
  weekTheme,
} from "@musicdb/groove";
import { and, count, eq, inArray } from "drizzle-orm";
import type { Deps, SessionUser } from "../../context";
import { implement } from "../../http/endpoint";
import { badRequest } from "../../http/errors";
import { memo } from "../../http/memo";
import { loadTracks } from "../catalog/hydrate";
import { nextMidnight, today } from "../daily/routes";
import { inCatalog } from "../lab/routes";
import { deezer } from "../releases-feed/sources";
import { addDays } from "../releases-feed/text";

async function votesOf(deps: Deps, week: number): Promise<[number, number][]> {
  const rows = await deps.db
    .select({ match: weeklyVotes.match, choice: weeklyVotes.choice, n: count() })
    .from(weeklyVotes)
    .where(eq(weeklyVotes.week, week))
    .groupBy(weeklyVotes.match, weeklyVotes.choice);
  const out = Array.from({ length: 7 }, () => [0, 0] as [number, number]);
  for (const r of rows) if (out[r.match] && r.choice < 2) out[r.match]![r.choice] = r.n;
  return out;
}

/** Попередній переможець не зміниться, тож рахуємо раз на годину. */
const previousOf = (deps: Deps, week: number) =>
  week < 2
    ? Promise.resolve(null)
    : memo(`weekly-winner:${week - 1}`, 60 * 60_000, async () => {
        const votes = await votesOf(deps, week - 1);
        if (!votes.flat().some(Boolean)) return null;
        const song = weekSongs(week - 1)[weekBracket(votes, 3)[6]!.winner!]!;
        return { theme: weekTheme(week - 1), songId: song.id, artist: song.artist, title: song.title };
      });

async function weekly(deps: Deps, user: SessionUser | null, key: string | undefined): Promise<WeeklyBattle> {
  const day = today();
  const week = weekNumber(day);
  const stage = weekStage(day);
  const voters = [...(user ? [`u:${user.id}`] : []), ...(key ? [`g:${key}`] : [])];
  const [votes, mine, previous] = await Promise.all([
    votesOf(deps, week),
    voters.length
      ? deps.db
          .select({ match: weeklyVotes.match, choice: weeklyVotes.choice, voter: weeklyVotes.voter })
          .from(weeklyVotes)
          .where(and(eq(weeklyVotes.week, week), inArray(weeklyVotes.voter, voters)))
      : [],
    previousOf(deps, week),
  ]);
  const chosen = new Map<number, number>();
  // Голос акаунта важливіший за гостьовий із того самого браузера.
  for (const v of [...mine].sort((a, b) => Number(a.voter[0] === "u") - Number(b.voter[0] === "u")))
    chosen.set(v.match, v.choice);
  return {
    week,
    theme: weekTheme(week),
    stage,
    stageEndsAt: nextMidnight(addDays(stageEnds(day), -1)).toISOString(),
    songs: weekSongs(week),
    matches: weekBracket(votes, stage).map((m, i) => ({ ...m, mine: chosen.get(i) ?? null })),
    previous,
  };
}

export const gameRoutes = [
  implement(endpoints.games.clips, async ({ deps, query }) => {
    const found = await Promise.all(
      query.ids
        .filter((id) => GAME_SONG_IDS.has(id))
        .map((id) =>
          memo(`clip:${id}`, 5 * 60_000, async () => {
            const t = await deezer.track(id);
            // Порожню відповідь не запам'ятовуємо: Deezer міг лише перевантажитися.
            if (!t?.preview) throw new Error(`clip ${id}: немає уривка`);
            return { id, url: t.preview, coverUrl: t.album?.cover_big ?? null };
          }).catch((err) => {
            deps.log.warn({ err }, "clip unavailable");
            return null;
          }),
        ),
    );
    return { items: found.filter((x) => x !== null) };
  }),

  implement(endpoints.games.track, async ({ deps, params }) => {
    if (!GAME_SONG_IDS.has(params.id)) return { track: null };
    const t = await deezer.track(params.id);
    const id = t && (await inCatalog(deps.db, t));
    const [track] = id ? await loadTracks(deps.db, [id]) : [];
    return { track: track ?? null };
  }),

  implement(endpoints.games.weekly, async ({ deps, user, query }) => weekly(deps, user, query.voter)),

  implement(endpoints.games.vote, async ({ deps, user, body }) => {
    const day = today();
    if (stageOfMatch(body.match) !== weekStage(day))
      throw badRequest("stage_closed", "Голосування в цій парі не триває");
    const week = weekNumber(day);
    const guest = `g:${body.voter}`;
    await deps.db.transaction(async (tx) => {
      if (user)
        await tx
          .delete(weeklyVotes)
          .where(
            and(eq(weeklyVotes.week, week), eq(weeklyVotes.match, body.match), eq(weeklyVotes.voter, guest)),
          );
      await tx
        .insert(weeklyVotes)
        .values({
          week,
          match: body.match,
          voter: user ? `u:${user.id}` : guest,
          userId: user?.id ?? null,
          choice: body.choice,
        })
        .onConflictDoUpdate({
          target: [weeklyVotes.week, weeklyVotes.match, weeklyVotes.voter],
          set: { choice: body.choice },
        });
    });
    return weekly(deps, user, body.voter);
  }),
];
