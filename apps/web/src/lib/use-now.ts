"use client";
/**
 * Годинник сторінки. «Сьогодні», «завтра» й відлік беруть час звідси, тож сторінка, відкрита ввечері,
 * опівночі сама перейде на новий день. Сервер рахує день у поясі з cookie, щоб гідрація збігалася.
 */
import { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";
import { DEFAULT_ZONE, dayIn, deviceZone } from "./zone";

export const ZoneContext = createContext<string>(DEFAULT_ZONE);

const subscribers = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
const tick = () => {
  for (const s of subscribers) s();
};

function subscribe(cb: () => void) {
  subscribers.add(cb);
  if (!timer) {
    timer = setInterval(tick, 20_000);
    document.addEventListener("visibilitychange", tick);
  }
  return () => {
    subscribers.delete(cb);
    if (subscribers.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
      document.removeEventListener("visibilitychange", tick);
    }
  };
}

/** Сьогоднішня дата відвідувача, YYYY-MM-DD. */
export function useToday(): string {
  const zone = useContext(ZoneContext);
  return useSyncExternalStore(
    subscribe,
    () => dayIn(deviceZone()),
    () => dayIn(zone),
  );
}

/** Поточний час; null до гідрації, бо серверний час показувати не можна. */
export function useNow(intervalMs: number) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    const id = setInterval(update, intervalMs);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", update);
    };
  }, [intervalMs]);
  return now;
}
