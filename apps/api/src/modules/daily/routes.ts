/**
 * «Пісня дня» — гра без збереження стану: номер дня однозначно задає пісню, сервер віддає уривок без назви й
 * перевіряє відповіді, а спроби та серію пам'ятає браузер гравця. Нова пісня — опівночі за Києвом, для всіх
 * одночасно, щоб друзі порівнювали той самий день.
 */
import { endpoints } from "@musicdb/contracts";
import { dailyNumber, dailySong, dailySongFor } from "@musicdb/groove";
import { implement } from "../../http/endpoint";
import { ApiError, notFound } from "../../http/errors";
import { memo } from "../../http/memo";
import { DEFAULT_ZONE } from "../../http/zone";
import { loadTracks } from "../catalog/hydrate";
import { inCatalog } from "../lab/routes";
import { deezer } from "../releases-feed/sources";
import { addDays, dayIn } from "../releases-feed/text";

const today = () => dayIn(DEFAULT_ZONE, new Date());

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
function songOf(number: number) {
  if (number > dailyNumber(today())) throw notFound("daily");
  return dailySongFor(number);
}

export const dailyRoutes = [
  implement(endpoints.daily.today, async ({ deps }) => {
    const day = today();
    const number = dailyNumber(day);
    const song = await load(dailySongFor(number).id).catch((err) => {
      deps.log.warn({ err }, "daily song unavailable");
      throw new ApiError(503, "unavailable", "Уривок тимчасово недоступний, спробуйте за хвилину");
    });
    return { number, url: song.preview!, nextAt: nextMidnight(day).toISOString() };
  }),

  implement(endpoints.daily.guess, async ({ params, body }) => {
    const song = songOf(params.number);
    const said = dailySong(body.songId);
    return {
      correct: said?.id === song.id,
      sameArtist: said?.artist === song.artist,
      sameGenre: said?.genre === song.genre,
    };
  }),

  implement(endpoints.daily.answer, async ({ deps, params }) => {
    const song = songOf(params.number);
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
];
