import "server-only";
import type { TranslationKey } from "@musicdb/i18n/core";
import type { Metadata } from "next";
import { getT } from "./server";

/** Заголовок і опис сторінки мовою відвідувача. */
export const pageMeta =
  (title: TranslationKey, description?: TranslationKey, extra: Metadata = {}) =>
  async (): Promise<Metadata> => {
    const t = await getT();
    return { title: t(title), ...(description ? { description: t(description) } : {}), ...extra };
  };

/** Сторінки, яким нема чого робити в пошуку. */
export const noIndex: Metadata = { robots: { index: false } };
