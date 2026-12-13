/**
 * «Мій рік у N'Owl» — підсумки календарного року (у часовому поясі користувача): топи, хвилини за місяцями,
 * пікові день і місяць, перша пісня року, нові для себе виконавці й «характер слухача».
 */
import type { RecapPersona, YearRecap } from "@musicdb/contracts";
import { artists, type DbOrTx, genres } from "@musicdb/db";
import { inArray, sql } from "drizzle-orm";
import { artistColumns, loadTracks, rowsOf, toArtist } from "../catalog/hydrate";
import { safeZone } from "./stats";

/**
 * Характер слухача. Порядок важливий: перша умова, що спрацювала, і є відповіддю.
 * Пороги підібрані так, щоб «звичайний» рік давав steady, а не випадкову яскраву назву.
 */
export function persona(r: {
  plays: number;
  nightShare: number;
  morningShare: number;
  topArtistShare: number;
  artists: number;
  newArtists: number;
  genres: number;
}): RecapPersona {
  if (r.plays < 20) return "steady";
  if (r.nightShare >= 35) return "nightOwl";
  if (r.morningShare >= 40) return "earlyBird";
  if (r.topArtistShare >= 30) return "loyal";
  if (r.artists >= 15 && r.newArtists / r.artists >= 0.6) return "explorer";
  if (r.genres >= 12) return "genreHopper";
  return "steady";
}

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

export async function yearRecap(
  db: DbOrTx,
  userId: string,
  year: number,
  tzInput?: string,
): Promise<YearRecap> {
  const tz = await safeZone(db, tzInput);
  // Межі року — північ 1 січня в часовому поясі користувача.
  const from = sql`(make_timestamp(${year}, 1, 1, 0, 0, 0) at time zone ${tz})`;
  const to = sql`(make_timestamp(${year + 1}, 1, 1, 0, 0, 0) at time zone ${tz})`;
  const mine = sql`p.user_id = ${userId} and p.played_at >= ${from} and p.played_at < ${to}`;
  const local = sql`(p.played_at at time zone ${tz})`;

  const [totalsRes, artistRes, trackRes, genreRes, monthRes, dayRes, hourRes, firstRes, newRes, ratingsRes] =
    await Promise.all([
      db.execute(sql`
        select count(*)::int plays, coalesce(sum(p.ms_played), 0)::float ms,
          count(distinct p.track_id)::int tracks, count(distinct ${local}::date)::int days
        from plays p where ${mine}`),
      db.execute(sql`
        select ta.artist_id id, count(*)::int n, coalesce(sum(p.ms_played), 0)::float ms
        from plays p join track_artists ta on ta.track_id = p.track_id
        where ${mine} group by 1 order by 2 desc, 1`),
      db.execute(sql`
        select p.track_id id, count(*)::int n from plays p where ${mine} group by 1 order by 2 desc, 1 limit 5`),
      db.execute(sql`
        select tg.genre_id id, count(*)::int n from plays p join track_genres tg on tg.track_id = p.track_id
        where ${mine} group by 1 order by 2 desc, 1`),
      db.execute(sql`
        select (extract(month from ${local})::int - 1) m, coalesce(sum(p.ms_played), 0)::float ms
        from plays p where ${mine} group by 1`),
      db.execute(sql`
        select to_char(${local}::date, 'YYYY-MM-DD') as day, count(*)::int n
        from plays p where ${mine} group by 1 order by 2 desc, 1 limit 1`),
      db.execute(sql`
        select extract(hour from ${local})::int h, count(*)::int n from plays p where ${mine} group by 1`),
      db.execute(sql`
        select p.track_id id, p.played_at at from plays p where ${mine} order by p.played_at, p.id limit 1`),
      // Нові для себе: перше прослуховування виконавця взагалі припало на цей рік.
      db.execute(sql`
        select count(*)::int n from (
          select ta.artist_id, min(p.played_at) first from plays p join track_artists ta on ta.track_id = p.track_id
          where p.user_id = ${userId} and p.played_at < ${to} group by 1
        ) f where f.first >= ${from}`),
      db.execute(sql`
        select count(*)::int n from track_ratings r
        where r.user_id = ${userId} and r.created_at >= ${from} and r.created_at < ${to}`),
    ]);

  const totals = rowsOf<{ plays: number; ms: number; tracks: number; days: number }>(totalsRes)[0] ?? {
    plays: 0,
    ms: 0,
    tracks: 0,
    days: 0,
  };
  const artistCounts = rowsOf<{ id: string; n: number; ms: number }>(artistRes);
  const trackCounts = rowsOf<{ id: string; n: number }>(trackRes);
  const genreCounts = rowsOf<{ id: string; n: number }>(genreRes);
  const first = rowsOf<{ id: string; at: Date | string }>(firstRes)[0];
  const topArtistIds = artistCounts.slice(0, 5).map((a) => a.id);
  const topGenreIds = genreCounts.slice(0, 5).map((g) => g.id);

  const [artistRows, trackRows, genreRows] = await Promise.all([
    topArtistIds.length
      ? db.select(artistColumns).from(artists).where(inArray(artists.id, topArtistIds))
      : [],
    loadTracks(db, [...new Set([...trackCounts.map((t) => t.id), ...(first ? [first.id] : [])])]),
    topGenreIds.length
      ? db
          .select({ id: genres.id, name: genres.name, slug: genres.slug })
          .from(genres)
          .where(inArray(genres.id, topGenreIds))
      : [],
  ]);
  const byArtist = new Map(artistRows.map((a) => [a.id, a]));
  const byTrack = new Map(trackRows.map((t) => [t.id, t]));
  const byGenre = new Map(genreRows.map((g) => [g.id, g]));

  const byMonth = Array.from({ length: 12 }, () => 0);
  for (const r of rowsOf<{ m: number; ms: number }>(monthRes)) byMonth[r.m] = Math.round(r.ms / 60000);
  const hours = Array.from({ length: 24 }, () => 0);
  for (const r of rowsOf<{ h: number; n: number }>(hourRes)) hours[r.h] = r.n;
  const night = [22, 23, 0, 1, 2, 3, 4].reduce((s, h) => s + (hours[h] ?? 0), 0);
  const morning = [5, 6, 7, 8, 9, 10].reduce((s, h) => s + (hours[h] ?? 0), 0);
  const peak = rowsOf<{ day: string; n: number }>(dayRes)[0];

  const nightShare = pct(night, totals.plays);
  const morningShare = pct(morning, totals.plays);
  const topArtistShare = pct(artistCounts[0]?.n ?? 0, totals.plays);
  const newArtists = rowsOf<{ n: number }>(newRes)[0]?.n ?? 0;
  const firstTrack = first ? byTrack.get(first.id) : undefined;
  const who = persona({
    plays: totals.plays,
    nightShare,
    morningShare,
    topArtistShare,
    artists: artistCounts.length,
    newArtists,
    genres: genreCounts.length,
  });
  const personaValue =
    who === "nightOwl"
      ? nightShare
      : who === "earlyBird"
        ? morningShare
        : who === "loyal"
          ? topArtistShare
          : who === "genreHopper"
            ? genreCounts.length
            : 0;

  return {
    year,
    totals: {
      plays: totals.plays,
      minutes: Math.round(totals.ms / 60000),
      tracks: totals.tracks,
      artists: artistCounts.length,
      genres: genreCounts.length,
      activeDays: totals.days,
      ratings: rowsOf<{ n: number }>(ratingsRes)[0]?.n ?? 0,
    },
    topArtists: artistCounts.slice(0, 5).flatMap((a) => {
      const row = byArtist.get(a.id);
      return row ? [{ artist: toArtist(row), plays: a.n, minutes: Math.round(a.ms / 60000) }] : [];
    }),
    topTracks: trackCounts.flatMap((x) => {
      const track = byTrack.get(x.id);
      return track ? [{ track, plays: x.n }] : [];
    }),
    topGenres: genreCounts.slice(0, 5).flatMap((g) => {
      const genre = byGenre.get(g.id);
      return genre ? [{ genre, plays: g.n }] : [];
    }),
    byMonth,
    peakDay: peak ? { date: peak.day, plays: peak.n } : null,
    firstTrack:
      first && firstTrack ? { track: firstTrack, playedAt: new Date(first.at).toISOString() } : null,
    newArtists,
    nightShare,
    morningShare,
    topArtistShare,
    persona: who,
    personaValue,
  };
}
