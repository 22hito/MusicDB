/**
 * Зони сайту: слухати, грати, афіша, дізнатися. Адреси сторінок від поділу не змінилися — зону визначає шлях.
 * Спільні сторінки (виконавець, пошук, налаштування) своєї зони не мають: меню лишається таким, яким було.
 */
import { create } from "zustand";

export const ZONES = ["listen", "play", "events", "learn"] as const;
export type SiteZone = (typeof ZONES)[number];

export const ZONE_HOME: Record<SiteZone, string> = {
  listen: "/",
  play: "/play",
  events: "/afisha",
  learn: "/learn",
};

const ROOTS: Record<SiteZone, string[]> = {
  listen: [
    "/top",
    "/catalog",
    "/artists",
    "/recommendations",
    "/library",
    "/collection",
    "/playlist",
    "/import",
  ],
  play: ["/play", "/daily", "/quiz", "/battle", "/wheel", "/lab"],
  events: ["/afisha", "/concerts", "/releases"],
  learn: ["/learn", "/atlas", "/time-machine", "/taste", "/stats", "/community"],
};

export const under = (path: string, root: string) => path === root || path.startsWith(`${root}/`);

/** Зона сторінки або null, якщо сторінка спільна для всіх. */
export function zoneOf(path: string): SiteZone | null {
  if (path === "/") return "listen";
  return ZONES.find((z) => ROOTS[z].some((root) => under(path, root))) ?? null;
}

type Places = {
  /** Остання зона, де була людина: її меню видно на спільних сторінках. */
  zone: SiteZone | null;
  /** Де людина зупинилася в кожній зоні. Живе, доки відкрита вкладка. */
  last: Partial<Record<SiteZone, string>>;
};
export const usePlaces = create<Places>(() => ({ zone: null, last: {} }));

/** Запам'ятати місце: під час переходу й перед стрибком в іншу зону (адреса могла змінити параметри). */
export function rememberPlace() {
  const { pathname, search } = window.location;
  const zone = zoneOf(pathname);
  if (zone) usePlaces.setState((s) => ({ zone, last: { ...s.last, [zone]: pathname + search } }));
}

/** Зона, чиє меню зараз показуємо. */
export function useSiteZone(path: string): SiteZone {
  const last = usePlaces((s) => s.zone);
  return zoneOf(path) ?? last ?? "listen";
}
