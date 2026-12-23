"use client";
/** Випадковий ключ браузера: щоб без акаунта рахувати людину в іграх і голосуванні один раз. */
const KEY = "nowl-player-key";
let memo: string | null = null;
export function playerKey(): string {
  if (memo) return memo;
  try {
    memo = localStorage.getItem(KEY);
    if (memo && /^[\w-]{16,40}$/.test(memo)) return memo;
  } catch {
    // приватний режим — ключ житиме до закриття вкладки
  }
  memo = crypto.randomUUID();
  try {
    localStorage.setItem(KEY, memo);
  } catch {
    // те саме
  }
  return memo;
}
