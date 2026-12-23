"use client";
/** Найкращі результати квізів — у браузері гравця. */
import { create } from "zustand";
import type { QuizId } from "./quiz";

const KEY = "nowl-quiz";
type Best = Partial<Record<QuizId, number>>;
export const useBest = create<{ best: Best }>(() => ({ best: {} }));

export function hydrateBest() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Best;
    if (raw && typeof raw === "object") useBest.setState({ best: raw });
  } catch {
    // пошкоджене збереження — рекорди почнуться заново
  }
}

/** true — новий рекорд. */
export function saveBest(id: QuizId, score: number): boolean {
  const { best } = useBest.getState();
  const old = best[id] ?? 0;
  if (score <= old) return false;
  const next = { ...best, [id]: score };
  useBest.setState({ best: next });
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // приватний режим
  }
  return old > 0;
}
