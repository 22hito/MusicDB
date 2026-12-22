"use client";
/**
 * Портрет слуху: відповіді тесту «Жанр на слух». Лежить лише в браузері людини — тест працює без акаунта, а
 * сайт одразу знає, що їй запропонувати.
 */
import { decodeQuiz, encodeQuiz, type Played, type Taste, tasteOf } from "@musicdb/groove";
import { useMemo, useSyncExternalStore } from "react";

const KEY = "nowl-ear";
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

export const saveEar = (played: Played[]) => write(encodeQuiz(played));
export const clearEar = () => write(null);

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
