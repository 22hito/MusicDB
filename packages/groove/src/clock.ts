/** «Пісня дня» без самих пісень: секунди спроб і номер дня. Окремо, бо списки пісень важать десятки кілобайтів. */

/** Скільки секунд чути на кожній спробі. */
export const DAILY_SECONDS = [1, 2, 4, 7, 11, 16] as const;

/** Перший день гри (№ 1). */
export const DAILY_START = "2026-12-23";

const DAY = 86_400_000;
/** Номер гри для дати YYYY-MM-DD; до початку — нуль чи менше. */
export const dailyNumber = (day: string) => Math.round((Date.parse(day) - Date.parse(DAILY_START)) / DAY) + 1;
