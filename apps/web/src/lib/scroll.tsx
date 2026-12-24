"use client";
import { createContext, type ReactNode, useContext, useState, useSyncExternalStore } from "react";

type ScrollBox = {
  get(): HTMLElement | null;
  set(el: HTMLElement | null): void;
  subscribe(cb: () => void): () => void;
};

export function createScrollBox(): ScrollBox {
  let element: HTMLElement | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => element,
    set: (el) => {
      element = el;
      for (const l of listeners) l();
    },
    subscribe: (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
  };
}

/**
 * Головний прокручуваний контейнер сторінки — для віртуалізованих списків і «липких» шапок. У контексті
 * незмінна коробка, а не сам елемент: зміна контексту змусила б React оживити всю сторінку одним ривком.
 */
const ScrollContext = createContext<ScrollBox | null>(null);

export function ScrollProvider({ box, children }: { box: ScrollBox; children: ReactNode }) {
  return <ScrollContext.Provider value={box}>{children}</ScrollContext.Provider>;
}

export function useScrollElement() {
  const [none] = useState(createScrollBox);
  const box = useContext(ScrollContext) ?? none;
  return useSyncExternalStore(box.subscribe, box.get, () => null);
}
