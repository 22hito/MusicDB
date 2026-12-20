/** Дати релізів: ISO (YYYY-MM-DD) як локальна дата, без зсувів часового поясу. */

export const DAY_MS = 86_400_000;

export function localDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1);
}

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Скільки календарних днів до дати (0 — сьогодні, від'ємне — минула). */
export function daysUntil(iso: string): number {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((localDate(iso).getTime() - today.getTime()) / DAY_MS);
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
