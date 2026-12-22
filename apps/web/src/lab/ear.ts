"use client";
/**
 * Портрет слуху: відповіді тесту «Жанр на слух». Лежить лише в браузері людини — тест працює без акаунта, а
 * сайт одразу знає, що їй запропонувати.
 */
import { decodeQuiz, EAR_SONG_IDS, encodeQuiz, type Played, type Taste, tasteOf } from "@musicdb/groove";
import { useMemo, useSyncExternalStore } from "react";

const KEY = "nowl-ear";
const SONGS_KEY = "nowl-ear-songs";
const listeners = new Set<() => void>();
let memo: string | null | undefined;

function read(): string | null {
  if (memo !== undefined) return memo;
  try {
    memo = localStorage.getItem(KEY);
  } catch {
    memo = null;
  }
  return memo;
}

function write(value: string | null) {
  memo = value;
  try {
    if (value) localStorage.setItem(KEY, value);
    else localStorage.removeItem(KEY);
  } catch {
    /* приватний режим — результат живе до закриття вкладки */
  }
  for (const l of listeners) l();
}

/** Зберігає відповіді й пісні, які людина обрала. */
export function saveEar(played: Played[], songs: number[]) {
  write(encodeQuiz(played));
  try {
    localStorage.setItem(SONGS_KEY, songs.join(","));
  } catch {
    /* приватний режим */
  }
}
export function clearEar() {
  write(null);
  try {
    localStorage.removeItem(SONGS_KEY);
  } catch {
    /* приватний режим */
  }
}
/** id обраних пісень (Deezer); порожньо, якщо результат чужий або старий. */
export function chosenSongs(): number[] {
  try {
    return (localStorage.getItem(SONGS_KEY) ?? "")
      .split(",")
      .map(Number)
      .filter((id) => EAR_SONG_IDS.has(id));
  } catch {
    return [];
  }
}

/** Збережений результат: undefined — ще не прочитано (сервер), null — тест не пройдено. */
export function useEar(): { played: Played[]; taste: Taste } | null | undefined {
  const raw = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    read,
    () => undefined,
  );
  return useMemo(() => {
    if (raw === undefined) return undefined;
    const played = decodeQuiz(raw);
    return played?.length ? { played, taste: tasteOf(played) } : null;
  }, [raw]);
}
