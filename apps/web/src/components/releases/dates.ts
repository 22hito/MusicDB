/**
 * Дати релізів: ISO (YYYY-MM-DD) як локальна дата, без зсувів часового поясу. «Сьогодні» сюди приходить
 * із useToday(): воно рахується в поясі відвідувача й саме оновлюється опівночі.
 */

export const DAY_MS = 86_400_000;

export function localDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1);
}

/** Скільки календарних днів до дати (0 — сьогодні, від'ємне — минула). */
export function daysUntil(iso: string, today: string): number {
  return Math.round((localDate(iso).getTime() - localDate(today).getTime()) / DAY_MS);
}

export function dayParts(iso: string, locale: string) {
  const d = localDate(iso);
  return {
    day: String(d.getDate()),
    month: new Intl.DateTimeFormat(locale, { month: "short" }).format(d).replace(".", ""),
    monthLong: new Intl.DateTimeFormat(locale, { month: "long" }).format(d),
    weekday: new Intl.DateTimeFormat(locale, { weekday: "short" }).format(d),
    year: String(d.getFullYear()),
  };
}

/** «26–28 черв», «30 черв – 2 лип»; один день — «26 черв». */
export function daySpan(from: string, to: string | null, locale: string) {
  const f = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" });
  return (to ? f.formatRange(localDate(from), localDate(to)) : f.format(localDate(from))).replace(/\./g, "");
}

/** «сб», «сб–пн». */
export function weekdaySpan(from: string, to: string | null, locale: string) {
  const f = new Intl.DateTimeFormat(locale, { weekday: "short" });
  return [from, ...(to ? [to] : [])].map((d) => f.format(localDate(d)).replace(".", "")).join("–");
}

export function formatLongDate(iso: string, locale: string, precision: "day" | "month" | "year" = "day") {
  const d = localDate(iso);
  if (precision === "year") return String(d.getFullYear());
  if (precision === "month")
    return new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(d);
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric" }).format(d);
}

export function monthIso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
