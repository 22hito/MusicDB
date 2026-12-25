"use client";
import { useEffect, useState } from "react";
import { defaultCountry } from "./concert-country-default";
import { useI18n } from "./i18n";

const KEY = "nowl-concerts";
/** «Увесь світ» — теж вибір, тож порожній рядок відрізняємо від «ще не обирали». */
const read = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};
export function rememberCountry(code: string) {
  try {
    localStorage.setItem(KEY, code);
  } catch {
    // Приватне вікно: просто не запам'ятаємо.
  }
}

/** Країна, концерти якої показувати, доки людина не обрала іншу. На сервері — за мовою сайту. */
export function useConcertCountry(): string {
  const { locale } = useI18n();
  const [saved, setSaved] = useState<string | null>(null);
  useEffect(() => setSaved(read()), []);
  return saved ?? defaultCountry(locale);
}

export function countryName(code: string, locale: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}
