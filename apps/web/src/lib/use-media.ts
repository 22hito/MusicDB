"use client";
import { useCallback, useSyncExternalStore } from "react";

/**
 * Чи виконується умова @media. Лише там, де від ширини залежить, що саме малювати чи вантажити:
 * сам вигляд перемикають класи, без цього гачка. На сервері екран вважаємо звичайним комп'ютерним.
 */
export function useMedia(query: string, onServer = true) {
  const subscribe = useCallback(
    (cb: () => void) => {
      const mq = matchMedia(query);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => matchMedia(query).matches,
    () => onServer,
  );
}
