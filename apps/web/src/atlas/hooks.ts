"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useI18n } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import type { Level } from "./data";
import { atlasFor } from "./locale";

/* ── Рівень пояснень: один на весь атлас, пам'ятається в браузері ─────────────── */

const KEY = "nowl-atlas-level";
const listeners = new Set<() => void>();

function readLevel(): Level {
  try {
    const raw = localStorage.getItem(KEY);
    const v = raw === null ? 1 : Number(raw);
    return v === 0 || v === 1 || v === 2 || v === 3 ? v : 1;
  } catch {
    return 1;
  }
}

export function setLevel(level: Level) {
  try {
    localStorage.setItem(KEY, String(level));
  } catch {
    /* приватний режим — рівень діє до перезавантаження */
  }
  memo = level;
  for (const l of listeners) l();
}

let memo: Level | null = null;
const snapshot = () => (memo ??= readLevel());

/** Поточний рівень (на сервері — 1 «Любитель», щоб текст був у SSR). */
export function useLevel(): Level {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    snapshot,
    () => 1 as Level,
  );
}

/* ── «Спокійний режим»: налаштування сайту + системне «зменшити рух» ─────────── */

export function useCalm(): boolean {
  const setting = useSettings((s) => s.motion);
  const [system, setSystem] = useState(false);
  useEffect(() => {
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setSystem(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return setting === "reduced" || (setting === "system" && system);
}

/** Чи видно елемент (для пауз нескінченних анімацій поза екраном). */
export function useInView<T extends Element>(margin = "120px") {
  const [el, setEl] = useState<T | null>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(!!e?.isIntersecting), { rootMargin: margin });
    io.observe(el);
    return () => io.disconnect();
  }, [el, margin]);
  return [setEl, visible] as const;
}

/** Атлас мовою сайту. */
export const useAtlas = () => atlasFor(useI18n().locale);
