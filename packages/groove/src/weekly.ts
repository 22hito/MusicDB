/**
 * «Батл тижня»: вісім пісень на одну тему, голосують усі. Чвертьфінал — два дні, півфінал — два, фінал — три.
 * Тему й склад однозначно задає номер тижня, тож зберігати треба лише голоси.
 */
import { GAME_DECADES, GAME_GENRES, UA_ROWS, WORLD_ROWS } from "./songs";

/** Четвер: перший день першого батлу. Тиждень іде з четверга по середу, тож фінал припадає на вихідні й початок тижня. */
export const WEEKLY_START = "2026-12-24";
export const WEEKLY_THEMES = [
  "ua",
  "1980",
  "rock",
  "2000",
  "metal",
  "1990",
  "hiphop",
  "disco",
  "2010",
  "pop",
  "1970",
  "electronic",
  "indie",
  "2020",
  "soul",
  "1960",
] as const;
export type WeeklyTheme = (typeof WEEKLY_THEMES)[number];

export type WeeklySong = { id: number; artist: string; title: string };

const DAY = 86_400_000;
export const weekNumber = (day: string) =>
  Math.max(1, Math.floor((Date.parse(day) - Date.parse(WEEKLY_START)) / DAY / 7) + 1);

/** Який день тижня батлу: 0–6. До старту — нульовий: чвертьфінал відкрито завчасно. */
const dayOfWeek = (day: string) => {
  const d = Math.round((Date.parse(day) - Date.parse(WEEKLY_START)) / DAY);
  return d < 0 ? 0 : d % 7;
};
/** 0 — чвертьфінал, 1 — півфінал, 2 — фінал. */
export const weekStage = (day: string) => {
  const d = dayOfWeek(day);
  return d < 2 ? 0 : d < 4 ? 1 : 2;
};
/** Дата, з якої починається наступний етап. */
export function stageEnds(day: string): string {
  const base = Math.max(Date.parse(day), Date.parse(WEEKLY_START));
  const d = dayOfWeek(day);
  return new Date(base + ((d < 2 ? 2 : d < 4 ? 4 : 7) - d) * DAY).toISOString().slice(0, 10);
}
export const stageOfMatch = (m: number) => (m < 4 ? 0 : m < 6 ? 1 : 2);

export const weekTheme = (week: number): WeeklyTheme => WEEKLY_THEMES[(week - 1) % WEEKLY_THEMES.length]!;

/** Передбачувана «випадковість»: той самий тиждень — ті самі пісні на кожному сервері. */
function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

export function weekSongs(week: number): WeeklySong[] {
  const theme = weekTheme(week);
  const pool: WeeklySong[] =
    theme === "ua"
      ? UA_ROWS.map(([id, artist, title]) => ({ id, artist, title }))
      : WORLD_ROWS.filter(([, , , decade, genres]) =>
          GAME_DECADES.some((d) => String(d) === theme)
            ? String(decade) === theme
            : genres.includes(String(GAME_GENRES.indexOf(theme as (typeof GAME_GENRES)[number]))),
        )
          // Список іде від найвідоміших: рідкісні пісні в голосуванні нікому не цікаві.
          .slice(0, 60)
          .map(([id, artist, title]) => ({ id, artist, title }));
  const rnd = random(week * 7919);
  const seen = new Set<string>();
  return pool
    .map((s) => ({ s, k: rnd() }))
    .sort((a, b) => a.k - b.k)
    .map((x) => x.s)
    .filter((s) => !seen.has(s.artist) && seen.add(s.artist))
    .slice(0, 8);
}

export type WeekMatch = {
  a: number | null;
  b: number | null;
  votes: [number, number];
  winner: number | null;
};

/** Сітка: хто з ким грає і хто пройшов далі. Нічия — на користь пісні, що стоїть у парі першою. */
export function weekBracket(
  votes: readonly (readonly [number, number])[],
  stage: 0 | 1 | 2 | 3,
): WeekMatch[] {
  const out: WeekMatch[] = [];
  const won = (m: number) => out[m]?.winner ?? null;
  const pairs: [() => number | null, () => number | null][] = [
    ...[0, 2, 4, 6].map((i) => [() => i, () => i + 1] as [() => number, () => number]),
    [() => won(0), () => won(1)],
    [() => won(2), () => won(3)],
    [() => won(4), () => won(5)],
  ];
  pairs.forEach(([a, b], m) => {
    const v = votes[m] ?? [0, 0];
    const over = stage > stageOfMatch(m);
    const [x, y] = [a(), b()];
    out.push({ a: x, b: y, votes: [v[0], v[1]], winner: over ? (v[1] > v[0] ? y : x) : null });
  });
  return out;
}
