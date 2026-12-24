import { type Locale, type Translate, translatorOf } from "./core";
import { en } from "./en";
import { uk } from "./uk";

export * from "./core";
export { en, uk };
export const dictionaries = { uk, en } as const;

/** Перекладач з обома словниками під рукою: сервер і мобільний застосунок. */
export function createTranslator(requested: Locale): Translate {
  // Сторінка 404 всередині оболонки сайту отримує порожню мову — Intl.PluralRules("") падає.
  const locale: Locale = requested in dictionaries ? requested : "uk";
  return translatorOf(dictionaries[locale], locale);
}
