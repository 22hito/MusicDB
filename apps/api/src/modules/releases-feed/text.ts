import { normalizeName } from "@musicdb/db";

export { normalizeName };

export type ReleaseTypeValue = "album" | "single" | "ep" | "compilation";

/** «Artist|title» без регістру, діакритики й приміток — однаковий для Deezer, Apple Music і MusicBrainz. */
export function dedupeKey(artist: string, title: string): string {
  const t = normalizeName(
    title
      .replace(/ - (Single|EP)$/i, "")
      .replace(
        /\s*[([](feat\.?|ft\.?|with|deluxe|expanded|remaster(ed)?|explicit|clean|bonus)[^)\]]*[)\]]/gi,
        "",
      ),
  );
  return `${normalizeName(artist)}|${t}`;
}

/** Перший виконавець із запису «A & B», «A, B», «A feat. B». */
export function primaryArtist(credit: string): string {
  return credit.split(/\s*(?:,| & | x | feat\.? | ft\.? | featuring | and )\s*/i)[0]?.trim() || credit.trim();
}

/** ISO-дата (YYYY-MM-DD) у часовому поясі UTC. */
export const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** День у часовому поясі. Deezer відкриває релізи опівночі тієї країни, звідки його питають: наш сервер — у Франкфурті. */
export const SOURCE_ZONE = "Europe/Berlin";
export const dayIn = (zone: string, d = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return isoDay(d);
}

/** «2027», «2027-03», «2027-03-14» → дата й точність. */
export function parsePartialDate(
  value: string | undefined | null,
): { date: string; precision: "day" | "month" | "year" } | null {
  if (!value) return null;
  const m = value.match(/^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/);
  if (!m) return null;
  if (m[3]) return { date: `${m[1]}-${m[2]}-${m[3]}`, precision: "day" };
  if (m[2]) return { date: `${m[1]}-${m[2]}-01`, precision: "month" };
  return { date: `${m[1]}-01-01`, precision: "year" };
}
