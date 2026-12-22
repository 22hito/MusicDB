/** Часовий пояс пристрою й «сьогодні» відвідувача. Без "use client": сервер теж рахує дати цим кодом. */

/** Поки пояс відвідувача невідомий (перший візит), вважаємо, що людина в Україні. */
export const DEFAULT_ZONE = "Europe/Kyiv";
export const ZONE_COOKIE = "nowl-tz";

export function deviceZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || DEFAULT_ZONE;
}

/** Дата в поясі, YYYY-MM-DD. */
export function dayIn(zone: string, d = new Date()): string {
  const options = { year: "numeric", month: "2-digit", day: "2-digit" } as const;
  try {
    return new Intl.DateTimeFormat("en-CA", { ...options, timeZone: zone }).format(d);
  } catch {
    return new Intl.DateTimeFormat("en-CA", { ...options, timeZone: DEFAULT_ZONE }).format(d);
  }
}

/** «Київ, GMT+2» — щоб людина бачила, за чиїм годинником іде відлік. */
export function zoneLabel(zone: string, locale: string, at = new Date()): string {
  const kyiv = /^Europe\/(Kyiv|Kiev|Uzhgorod|Zaporozhye)$/.test(zone);
  const city = kyiv ? (locale === "uk" ? "Київ" : "Kyiv") : zone.split("/").pop()!.replaceAll("_", " ");
  const offset = new Intl.DateTimeFormat("en", { timeZone: zone, timeZoneName: "shortOffset" })
    .formatToParts(at)
    .find((p) => p.type === "timeZoneName")?.value;
  return offset && offset !== city ? `${city}, ${offset}` : city;
}
