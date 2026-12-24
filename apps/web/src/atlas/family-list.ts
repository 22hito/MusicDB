"use client";
/**
 * Родини жанрів без текстів атласу: назва, відтінок, фото, ключові слова. Колесу, каталогу, батлу й пошуку
 * цього досить, а повний атлас двома мовами важить у десять разів більше.
 */
import type { Locale } from "@musicdb/i18n/core";
import { useI18n } from "@/lib/i18n";
import { FAMILY_ROWS } from "./family-list.generated";
import type { PhotoId } from "./photos";

export type FamilyLite = {
  slug: string;
  name: string;
  hue: number;
  keywords: readonly string[];
  photos: readonly [PhotoId, PhotoId, ...PhotoId[]];
  /** Піджанри з власним місцем в атласі (їхні slug). */
  subs: readonly string[];
};

const listIn = (locale: Locale): FamilyLite[] =>
  FAMILY_ROWS.map(({ name, nameEn, ...f }) => ({ ...f, name: locale === "en" ? nameEn : name }));
const lists: Record<Locale, FamilyLite[]> = { uk: listIn("uk"), en: listIn("en") };

export const useFamilyList = () => lists[useI18n().locale];
