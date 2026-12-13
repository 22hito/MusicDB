/** Перший рік, за який є підсумки (запуск v2 з перенесеною історією). */
export const FIRST_RECAP_YEAR = 2024;

/** Роки для перемикача підсумків: від найновішого до першого. */
export function recapYears(now = new Date()) {
  const years: number[] = [];
  for (let y = now.getFullYear(); y >= FIRST_RECAP_YEAR; y--) years.push(y);
  return years;
}
