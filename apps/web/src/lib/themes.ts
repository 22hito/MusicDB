import { GAME_DECADES } from "@musicdb/groove";
import type { Translate } from "@musicdb/i18n/core";

/** «rock» → «Рок», «1980» → «80-ті», «ua» → «Українська музика»: спільні назви для квізів і «Батлу тижня». */
export function themeName(t: Translate, id: string): string {
  if (GAME_DECADES.some((d) => String(d) === id)) return t(`themes.d${id}` as "themes.d1980");
  return t(`themes.${id}` as "themes.rock");
}
