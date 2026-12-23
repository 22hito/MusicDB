/** Батл рояль: перемоги пісень і батли, які склали користувачі, зі спільною статистикою. */
import { type Battle, type BattleDetail, endpoints } from "@musicdb/contracts";
import {
  battleRuns,
  battles,
  battleTracks,
  battleWins,
  type DbOrTx,
  releases,
  tracks,
  users,
} from "@musicdb/db";
import { replayTournament } from "@musicdb/player/tournament";
import { and, asc, desc, eq, inArray, isNull, type SQL, sql } from "drizzle-orm";
import { offsetPage, readOffset } from "../../http/cursor";
import { implement } from "../../http/endpoint";
import { badRequest, forbidden, notFound } from "../../http/errors";
import { guardOwner } from "../../http/owner";
import { loadTracks, publishedTracks } from "../catalog/hydrate";

/** Скільки разів пісня ставала чемпіоном: усього й у цього користувача. */
async function winStats(db: DbOrTx, trackId: string, userId: string | null) {
  const [row] = await db
    .select({
      wins: sql<number>`count(*)::int`,
      mine: userId
        ? sql<number>`count(*) filter (where ${battleWins.userId} = ${userId})::int`
        : sql<number>`0`,
    })
    .from(battleWins)
    .where(eq(battleWins.trackId, trackId));
  return { trackId, wins: Number(row?.wins ?? 0), mine: Number(row?.mine ?? 0) };
}

type BattleRow = {
  id: string;
  title: string;
  playCount: number;
  createdAt: Date;
  authorId: string;
  username: string | null;
  name: string;
  image: string | null;
};

const selectBattles = (db: DbOrTx, where: SQL | undefined) =>
  db
    .select({
      id: battles.id,
      title: battles.title,
      playCount: battles.playCount,
      createdAt: battles.createdAt,
      authorId: users.id,
      username: users.username,
      name: users.name,
      image: users.image,
    })
    .from(battles)
    .innerJoin(users, eq(users.id, battles.authorId))
    .where(and(isNull(users.deletedAt), where));

/** Сила пісні в батлі: виграні турніри, далі частка виграних пар, далі порядок автора. */
const strongest = [
  desc(battleTracks.titles),
  desc(sql`${battleTracks.won}::float / greatest(1, ${battleTracks.played})`),
  asc(battleTracks.position),
];

async function hydrateBattles(db: DbOrTx, rows: BattleRow[]): Promise<Battle[]> {
  if (!rows.length) return [];
  const entries = await db
    .select({
      battleId: battleTracks.battleId,
      trackId: tracks.id,
      title: tracks.title,
      titles: battleTracks.titles,
      cover: releases.coverUrl,
    })
    .from(battleTracks)
    .innerJoin(tracks, eq(tracks.id, battleTracks.trackId))
    .leftJoin(releases, eq(releases.id, tracks.primaryReleaseId))
    .where(
      and(
        inArray(
          battleTracks.battleId,
          rows.map((r) => r.id),
        ),
        publishedTracks,
      ),
    )
    .orderBy(battleTracks.battleId, ...strongest);
  const byBattle = new Map<string, typeof entries>();
  for (const e of entries) byBattle.set(e.battleId, [...(byBattle.get(e.battleId) ?? []), e]);
  const leaders = rows.flatMap((r) => {
    const first = byBattle.get(r.id)?.[0];
    return r.playCount > 0 && first?.titles ? [first.trackId] : [];
  });
  const loaded = new Map((await loadTracks(db, leaders)).map((t) => [t.id, t]));
  return rows.map((r) => {
    const list = byBattle.get(r.id) ?? [];
    const leader = r.playCount > 0 && list[0]?.titles ? loaded.get(list[0].trackId) : undefined;
    return {
      id: r.id,
      title: r.title,
      author: { id: r.authorId, username: r.username, name: r.name, image: r.image },
      trackCount: list.length,
      playCount: r.playCount,
      covers: [...new Set(list.flatMap((e) => (e.cover ? [e.cover] : [])))].slice(0, 8),
      leader: leader
        ? { id: leader.id, title: leader.title, artists: leader.artists.map((a) => a.name).join(", ") }
        : null,
      createdAt: r.createdAt.toISOString(),
    };
  });
}

async function battleDetail(db: DbOrTx, id: string): Promise<BattleDetail> {
  const rows = await selectBattles(db, eq(battles.id, id));
  const [battle] = await hydrateBattles(db, rows);
  if (!battle) throw notFound("battle");
  const stats = await db
    .select()
    .from(battleTracks)
    .where(eq(battleTracks.battleId, id))
    .orderBy(...strongest);
  const byId = new Map(
    (
      await loadTracks(
        db,
        stats.map((x) => x.trackId),
      )
    ).map((t) => [t.id, t]),
  );
  return {
    ...battle,
    entries: stats.flatMap((x) => {
      const track = byId.get(x.trackId);
      return track ? [{ track, titles: x.titles, won: x.won, played: x.played }] : [];
    }),
  };
}

export const battleRoutes = [
  implement(endpoints.battle.list, async ({ deps, user, query }) => {
    if (query.mine === "true" && !user) return { items: [], nextCursor: null };
    const offset = readOffset(query.cursor);
    const rows = await selectBattles(
      deps.db,
      query.mine === "true" && user ? eq(battles.authorId, user.id) : undefined,
    )
      .orderBy(
        ...(query.sort === "popular" ? [desc(battles.playCount)] : []),
        desc(battles.createdAt),
        asc(battles.id),
      )
      .limit(query.limit + 1)
      .offset(offset);
    const page = offsetPage(rows, offset, query.limit);
    return { items: await hydrateBattles(deps.db, page.items), nextCursor: page.nextCursor };
  }),

  implement(endpoints.battle.get, async ({ deps, params }) => battleDetail(deps.db, params.id)),

  implement(endpoints.battle.create, async ({ deps, user, body }) => {
    const ids = [...new Set(body.trackIds)];
    const known = await deps.db
      .select({ id: tracks.id })
      .from(tracks)
      .where(and(inArray(tracks.id, ids), publishedTracks));
    const valid = new Set(known.map((x) => x.id));
    const list = ids.filter((id) => valid.has(id));
    if (list.length < 4) throw badRequest("too_few_tracks", "Потрібно щонайменше 4 різні пісні");
    const id = await deps.db.transaction(async (tx) => {
      const [b] = await tx
        .insert(battles)
        .values({ authorId: user.id, title: body.title })
        .returning({ id: battles.id });
      await tx
        .insert(battleTracks)
        .values(list.map((trackId, position) => ({ battleId: b!.id, trackId, position })));
      return b!.id;
    });
    const [battle] = await hydrateBattles(deps.db, await selectBattles(deps.db, eq(battles.id, id)));
    return battle!;
  }),

  implement(endpoints.battle.remove, async ({ deps, user, params }) => {
    const [b] = await deps.db
      .select({ authorId: battles.authorId })
      .from(battles)
      .where(eq(battles.id, params.id));
    if (!b) throw notFound("battle");
    if (b.authorId !== user.id && user.role !== "admin" && user.role !== "moderator") throw forbidden();
    await guardOwner(deps, user, b.authorId);
    await deps.db.delete(battles).where(eq(battles.id, params.id));
  }),

  implement(endpoints.battle.finish, async ({ deps, user, params, body }) => {
    const entries = await deps.db
      .select({ id: battleTracks.trackId })
      .from(battleTracks)
      .where(eq(battleTracks.battleId, params.id));
    if (!entries.length) throw notFound("battle");
    // Результат рахуємо самі: з клієнта — лише порядок і вибори, і лише пісні цього батлу.
    const own = new Set(entries.map((e) => e.id));
    const size = body.order.length;
    const fair =
      new Set(body.order).size === size &&
      body.order.every((id) => own.has(id)) &&
      body.choices.length === size - 1;
    const state = fair
      ? replayTournament(
          body.order,
          [...body.choices].map((c) => (c === "1" ? 1 : 0)),
        )
      : null;
    if (!state?.champion) throw badRequest("invalid_run", "Турнір не зіграно до кінця");
    const champion = state.champion;
    await deps.db.transaction(async (tx) => {
      const [run] = await tx
        .insert(battleRuns)
        .values({
          battleId: params.id,
          userId: user?.id ?? null,
          runKey: body.runKey,
          championId: champion,
          size,
        })
        .onConflictDoNothing({ target: [battleRuns.battleId, battleRuns.runKey] })
        .returning({ id: battleRuns.id });
      if (!run) return;
      const won = new Map<string, number>();
      for (const m of state.steps) won.set(m.winner, (won.get(m.winner) ?? 0) + 1);
      // Програти можна лише раз, тож зіграно пар — виграні плюс одна (у чемпіона — лише виграні).
      const values = body.order.map((id) => {
        const w = won.get(id) ?? 0;
        return sql`(${id}, ${id === champion ? 1 : 0}::int, ${w}::int, ${id === champion ? w : w + 1}::int)`;
      });
      await tx.execute(sql`
        update battle_tracks bt
        set titles = bt.titles + v.titles, won = bt.won + v.won, played = bt.played + v.played
        from (values ${sql.join(values, sql`, `)}) as v(track_id, titles, won, played)
        where bt.battle_id = ${params.id} and bt.track_id = v.track_id`);
      await tx
        .update(battles)
        .set({ playCount: sql`${battles.playCount} + 1` })
        .where(eq(battles.id, params.id));
    });
    return battleDetail(deps.db, params.id);
  }),

  implement(endpoints.battle.recordWin, async ({ deps, user, body }) => {
    const [track] = await deps.db
      .select({ id: tracks.id })
      .from(tracks)
      .where(and(eq(tracks.id, body.trackId), publishedTracks));
    if (!track) throw notFound("track");
    // Той самий турнір (оновили сторінку, повторили запит) — не зараховуємо вдруге.
    await deps.db
      .insert(battleWins)
      .values({
        trackId: body.trackId,
        userId: user.id,
        battleKey: body.battleKey,
        poolSize: body.poolSize,
        poolTitle: body.poolTitle ?? null,
      })
      .onConflictDoNothing({ target: [battleWins.userId, battleWins.battleKey] });
    return winStats(deps.db, body.trackId, user.id);
  }),

  implement(endpoints.battle.wins, async ({ deps, user, params }) => {
    return winStats(deps.db, params.id, user?.id ?? null);
  }),
];
