"use client";
import { useSyncExternalStore } from "react";

/**
 * Розміри, які задає код, а не стилі. У CSS пікселі перетворюються на rem самі (postcss-rem.mjs), тут — цими
 * функціями: інакше на великому моніторі така річ лишиться дрібною серед збільшеного інтерфейсу.
 */
export const rem = (px: number) => `${px / 16}rem`;

/** У скільки разів інтерфейс зараз більший за звичайний. */
export const uiScale = () =>
  typeof document === "undefined"
    ? 1
    : Number.parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;

const onResize = (cb: () => void) => {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
};

/** Те саме для React: оновлюється, коли вікно змінило розмір або переїхало на інший монітор. */
export const useUiScale = () => useSyncExternalStore(onResize, uiScale, () => 1);
