/**
 * Часовий пояс відвідувача. Реліз виходить у «свій» день опівночі за місцевим часом, тож «сьогодні»,
 * «скоро» й «нове» рахуємо для того, хто дивиться, а не за годинником сервера.
 */
import type { Context } from "hono";
import { getCookie } from "hono/cookie";
import { dayIn } from "../modules/releases-feed/text";

/** Якщо пояс невідомий (перший візит, пошуковий робот), вважаємо, що людина в Україні. */
export const DEFAULT_ZONE = "Europe/Kyiv";

const known = new Map<string, boolean>();
export function validZone(zone: string) {
  if (!/^[A-Za-z0-9_+\-/]{1,64}$/.test(zone)) return false;
  const hit = known.get(zone);
  if (hit !== undefined) return hit;
  let ok = true;
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
  } catch {
    ok = false;
  }
  if (known.size < 1000) known.set(zone, ok);
  return ok;
}

export function viewerZone(c: Context): string {
  const zone = c.req.header("x-timezone") ?? getCookie(c, "nowl-tz");
  c.header("vary", "x-timezone", { append: true });
  return zone && validZone(zone) ? zone : DEFAULT_ZONE;
}

/** Сьогоднішня дата відвідувача, YYYY-MM-DD. */
export const viewerDay = (c: Context, now = new Date()) => dayIn(viewerZone(c), now);
