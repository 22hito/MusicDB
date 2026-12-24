"use client";
/** Спроби «Пісні дня» — у браузері гравця: грати можна без акаунта. На сервер іде лише підсумок дня. */
import type { DailyMark, DailyMode } from "@musicdb/groove";
import { DAILY_SECONDS } from "@musicdb/groove/clock";
import { create } from "zustand";

export type Mark = DailyMark;
export type Try = { mark: Mark; songId?: number };
/** sent — від чийого імені підсумок уже записано на сервері (id акаунта або «guest»). */
export type Game = { number: number; tries: Try[]; sent?: string };

const KEYS: Record<DailyMode, string> = { all: "nowl-daily", ua: "nowl-daily-ua" };
const KEEP = 400;

type State = { ready: boolean } & Record<DailyMode, Game[]>;
export const useDaily = create<State>(() => ({ ready: false, all: [], ua: [] }));

function read(mode: DailyMode): Game[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEYS[mode]) ?? "[]") as unknown;
    if (Array.isArray(raw)) return raw.filter((g) => typeof g?.number === "number" && Array.isArray(g.tries));
  } catch {
    // пошкоджене збереження — починаємо з чистого аркуша
  }
  return [];
}

/** Читаємо після монтування: на сервері історії немає, тож перша відмальовка мусить збігтися. */
export function hydrateDaily() {
  if (!useDaily.getState().ready) useDaily.setState({ ready: true, all: read("all"), ua: read("ua") });
}

export const isWon = (g: Game | undefined) => g?.tries.at(-1)?.mark === "hit";
export const isDone = (g: Game | undefined) => !!g && (isWon(g) || g.tries.length >= DAILY_SECONDS.length);

function put(mode: DailyMode, game: Game) {
  useDaily.setState((s) => {
    const games = [...s[mode].filter((g) => g.number !== game.number), game]
      .sort((a, b) => a.number - b.number)
      .slice(-KEEP);
    try {
      localStorage.setItem(KEYS[mode], JSON.stringify(games));
    } catch {
      // приватний режим: гра йде, але після закриття вкладки забудеться
    }
    return { [mode]: games };
  });
}

export function addTry(mode: DailyMode, number: number, t: Try) {
  const old = useDaily.getState()[mode].find((g) => g.number === number);
  if (!isDone(old)) put(mode, { number, tries: [...(old?.tries ?? []), t] });
}
export const markSent = (mode: DailyMode, game: Game, as: string) => put(mode, { ...game, sent: as });

export function dailyStats(games: Game[], today: number) {
  const done = games.filter(isDone);
  const won = new Set(done.filter(isWon).map((g) => g.number));
  // Сьогоднішню ще не зіграли — серія жива від учора.
  let streak = 0;
  for (let n = won.has(today) ? today : today - 1; won.has(n); n--) streak++;
  let best = 0;
  for (const n of won) {
    if (won.has(n - 1)) continue;
    let len = 1;
    while (won.has(n + len)) len++;
    best = Math.max(best, len);
  }
  return { played: done.length, won: won.size, streak, best };
}

const SQUARE: Record<Mark, string> = { hit: "🟩", near: "🟨", genre: "🟧", miss: "🟥", skip: "⬛" };

export function shareText(title: string, game: Game, url: string) {
  const total = DAILY_SECONDS.length;
  const score = isWon(game) ? game.tries.length : "×";
  const row = Array.from({ length: total }, (_, i) => (game.tries[i] ? SQUARE[game.tries[i].mark] : "⬜"));
  return `🦉 N'Owl · ${title} №${game.number} · ${score}/${total}\n${row.join("")}\n${url}`;
}
