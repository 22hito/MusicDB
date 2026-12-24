/**
 * «Пісня дня»: одна пісня на добу для всіх, шість спроб, щоразу довший уривок. Порядок пісень задає номер дня,
 * тож ні бази, ні адміна не потрібно. Відповідь рахує сервер (apps/api/src/modules/daily) — цей файл сторінка
 * використовує лише для списку варіантів.
 */
import { EAR_GENRES, type EarSong } from "./ear";
import { UA_EXTRA, UA_ROWS, WORLD_ROWS } from "./songs";

/** Скільки секунд чути на кожній спробі. */
export const DAILY_SECONDS = [1, 2, 4, 7, 11, 16] as const;

/** Перший день гри (№ 1). */
export const DAILY_START = "2026-12-23";

/**
 * Пісні, які впізнає багато людей; усі доступні в Європі. Нові дописуйте в кінець: порядок уже зіграних днів
 * тоді не зміниться, доки не почнеться нове коло. Лише пісні з вокалом: мелодію без слів угадати й назвати
 * значно важче.
 */
const DAILY_IDS: readonly number[] = [
  595034, 595056, 2265589, 3125932, 3668837162, 54790571, 69984808, 91071071, 3147914, 4006595, 1045565,
  2203627, 2298330, 602444242, 92720046, 78671026, 518458092, 92719900, 116914026, 131744724, 13693497,
  136340400, 15523335, 7675129, 4315310, 4315684, 417368992, 557625, 3803071362, 3121517, 134523750, 94613616,
  3819908, 676162, 778452, 68513610, 561836, 462775272, 706051, 6592988, 4127469, 734508762, 3138703, 679217,
  15391618, 1564465082, 1097366392, 1843514397, 3783071992, 994697, 2132919007, 105364500, 2182691847,
  1510293612, 953902, 77096688, 541322, 1044157, 1693337757, 142337683, 536421002, 14881633, 3529770711,
  495824392, 904732, 132196486, 540189172, 548876882, 3616131, 1560033, 139138743, 975366, 487484142, 1123844,
  717273862, 2055292027, 106506510, 13783449, 6628158, 3129775, 3133684, 106807216, 1626487942, 61639624,
  3380594201, 1580525, 81251344, 2376304835, 7927244, 2787097302, 143169092, 3786488302, 1787605117,
  3069857841, 530300751, 1106499012, 364292561, 548862752, 75388919, 14477354, 13174769, 13307848, 602454222,
  429989292, 68771815, 3165861441, 1741494317, 15515244, 722078532, 716219, 9938661, 139103999, 2478544551,
  741235352, 1153531602, 1454324742, 1969383807, 1642678862, 1591881611, 78453200, 515038072, 921886,
  384093711, 630595142,
];

export type DailySong = { id: number; artist: string; title: string; genre: string };

/** «Paranoid (2012 Remaster)» → «Paranoid»: службові дужки лише заважають шукати й упізнавати. */
const clean = (title: string) =>
  title
    .replace(/\s*\((?:[^)]*(?:remaster|feat\.|sunship)[^)]*)\)/gi, "")
    .replace(/ '88$/, "")
    .trim();

/** Приклади жанрів без вокалу (джаз, класика, техно): у «Жанрі на слух» потрібні, у цій грі — ні. */
const NO_VOICE: ReadonlySet<number> = new Set([
  11390027, 2711778, 3856158801, 67343982, 2184455747, 1031007, 3212473641, 570273, 761156822, 1130249,
  13166665, 3358366, 71119094, 735862, 123789736, 560721, 2949762631, 858208, 1044431, 2711780, 30685421,
  1015296, 848231, 438434912, 62721569, 3836805, 22348011, 11564047, 674055242, 29370381, 3121567, 139379915,
  2206349367, 4380868401, 13190016, 71701361, 88646549, 3187288361, 3187289481, 88016795, 92983118, 1454520,
  1453410, 548585982, 66613437, 1457007802, 2430837735, 90270219, 971838, 626307632, 65527242, 610397,
  747424922, 2328611, 62304826, 3491690131, 29369751, 8596564, 14965024, 2081497, 2333495335, 67344994,
  68285446, 65764416, 133579018, 67550131, 4224149802, 1160013,
]);

/** Усі пісні, які можна назвати у відповідь: набагато більше, ніж тих, що випадають. */
export const DAILY_SONGS: readonly DailySong[] = EAR_GENRES.flatMap((g) =>
  g.songs
    .filter(([id]: EarSong) => !NO_VOICE.has(id))
    .map(([id, artist, title]: EarSong) => ({ id, artist, title: clean(title), genre: g.id })),
);
const byId = new Map(DAILY_SONGS.map((s) => [s.id, s]));

/** all — спільна пісня для всіх, ua — українська. */
export const DAILY_MODES = ["all", "ua"] as const;
export type DailyMode = (typeof DAILY_MODES)[number];

/** Варіанти відповіді української гри: жанру там немає, підказка — лише «той самий виконавець». */
export const UA_SONGS: readonly DailySong[] = [...UA_ROWS, ...UA_EXTRA].map(([id, artist, title]) => ({
  id,
  artist,
  title,
  genre: "",
}));
const uaById = new Map(UA_SONGS.map((s) => [s.id, s]));
export const dailySong = (id: number, mode: DailyMode = "all") => (mode === "ua" ? uaById : byId).get(id);

/** Усе, для чого сервер віддає уривок у квізах і «Батлі тижня». */
export const GAME_SONG_IDS: ReadonlySet<number> = new Set([
  ...DAILY_SONGS.map((s) => s.id),
  ...UA_SONGS.map((s) => s.id),
  ...WORLD_ROWS.map((r) => r[0]),
]);

/** Крок, взаємно простий з довжиною списку, розносить сусідні за жанром пісні на різні тижні. */
const step = (n: number) => {
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  let s = Math.round(n * 0.618);
  while (gcd(s, n) !== 1) s++;
  return s;
};

const DAY = 86_400_000;
/** Номер гри для дати YYYY-MM-DD; до початку — нуль чи менше. */
export const dailyNumber = (day: string) => Math.round((Date.parse(day) - Date.parse(DAILY_START)) / DAY) + 1;

export function dailySongFor(number: number, mode: DailyMode = "all"): DailySong {
  if (mode === "ua") {
    const n = UA_ROWS.length;
    return uaById.get(UA_ROWS[((((number - 1) * step(n) + 7) % n) + n) % n]![0])!;
  }
  const n = DAILY_IDS.length;
  const i = ((((number - 1) * step(n) + 40) % n) + n) % n;
  return byId.get(DAILY_IDS[i]!)!;
}

export type DailyMark = "hit" | "near" | "genre" | "miss" | "skip";
export function dailyMark(said: DailySong | undefined, song: DailySong): DailyMark {
  if (!said) return "miss";
  // Різні видання тієї самої пісні мають різні id — людині це байдуже.
  if (said.id === song.id || (said.artist === song.artist && said.title === song.title)) return "hit";
  if (said.artist === song.artist) return "near";
  return song.genre && said.genre === song.genre ? "genre" : "miss";
}
/** Очки в рейтингу: з першої спроби — шість, з останньої — одне. */
export const dailyPoints = (solved: number) => (solved > 0 ? DAILY_SECONDS.length + 1 - solved : 0);
