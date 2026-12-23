"use client";
/** Спроби «Пісні дня» — лише в браузері гравця: грати можна без акаунта. */
import { DAILY_SECONDS } from "@musicdb/groove";
import { create } from "zustand";

/** «near» — вгадано виконавця, «genre» — жанр. */
export type Mark = "hit" | "near" | "genre" | "miss" | "skip";
export type Try = { mark: Mark; songId?: number };
export type Game = { number: number; tries: Try[] };

const KEY = "nowl-daily";
const KEEP = 400;

type State = { ready: boolean; games: Game[] };
export const useDaily = create<State>(() => ({ ready: false, games: [] }));

/** Читаємо після монтування: на сервері історії немає, тож перша відмальовка мусить збігтися. */
export function hydrateDaily() {
  if (useDaily.getState().ready) return;
  let games: Game[] = [];
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    if (Array.isArray(raw))
      games = raw.filter((g) => typeof g?.number === "number" && Array.isArray(g.tries));
  } catch {
    // пошкоджене збереження — починаємо з чистого аркуша
  }
  useDaily.setState({ ready: true, games });
}

export const isWon = (g: Game | undefined) => g?.tries.at(-1)?.mark === "hit";
export const isDone = (g: Game | undefined) => !!g && (isWon(g) || g.tries.length >= DAILY_SECONDS.length);

export function addTry(number: number, t: Try) {
  useDaily.setState((s) => {
    const old = s.games.find((g) => g.number === number);
    if (isDone(old)) return s;
    const game = { number, tries: [...(old?.tries ?? []), t] };
    const games = [...s.games.filter((g) => g.number !== number), game].slice(-KEEP);
    try {
      localStorage.setItem(KEY, JSON.stringify(games));
    } catch {
      // приватний режим: гра йде, але після закриття вкладки забудеться
    }
    return { games };
  });
}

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
