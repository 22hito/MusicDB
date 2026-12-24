"use client";
import { genreName } from "@musicdb/i18n/core";
import { useI18n } from "./i18n";

/** Назва жанру мовою сайту. У базі назва англійська, українську показуємо тут. */
export function GenreName({ name }: { name: string }) {
  return <>{genreName(name, useI18n().locale)}</>;
}

/** Те саме для рядків: підписи, заголовки плейлистів. */
export function useGenreName() {
  const { locale } = useI18n();
  return (name: string) => genreName(name, locale);
}
