"use client";
import {
  EAR_GENRES,
  type EarId,
  earGenre,
  type GenreId,
  PRESETS,
  presetById,
  type TraitId,
} from "@musicdb/groove";
import { useCallback, useEffect } from "react";
import { familyBySlug } from "@/atlas/data";
import { useLevel } from "@/atlas/hooks";
import { useI18n } from "@/lib/i18n";
import { stopExcerpt } from "./excerpt";
import { stopBeat } from "./player";
import { TRAITS } from "./texts";

/** Назва жанру мовою сайту. */
export function useGenreName() {
  const { locale } = useI18n();
  return useCallback(
    (id: GenreId | EarId) => (presetById(id) ?? earGenre(id))!.name[locale === "uk" ? "uk" : "en"],
    [locale],
  );
}

/** Ознаки словами — просто чи термінами, залежно від рівня пояснень в атласі. */
export function useTraitText() {
  const { locale } = useI18n();
  const level = useLevel();
  return useCallback(
    (id: TraitId) => TRAITS[id][locale === "uk" ? "uk" : "en"][level >= 2 ? "term" : "plain"],
    [locale, level],
  );
}

/** Колір жанру: відтінок його родини в атласі, трохи зсунутий, щоб сусіди по родині не зливалися. */
export function genreHue(id: GenreId | EarId): number {
  const list: { id: string; family: string }[] = earGenre(id) ? EAR_GENRES : PRESETS;
  const { family } = list.find((p) => p.id === id)!;
  const siblings = list.filter((p) => p.family === family);
  const n = siblings.findIndex((p) => p.id === id);
  return (
    (familyBySlug(family)?.hue ?? 285) + ((n - (siblings.length - 1) / 2) * 40) / Math.max(4, siblings.length)
  );
}

/** Ґрув лабораторії до жанру тесту: свій або найближчий у родині (для малюнків, не для висновків). */
export const grooveFor = (id: EarId) =>
  (presetById(id) ?? PRESETS.find((p) => p.family === earGenre(id)?.family) ?? presetById("ambient"))!.groove;

/** Пішли зі сторінки — біт і уривок замовкають. */
export const useStopOnLeave = () =>
  useEffect(
    () => () => {
      stopBeat();
      stopExcerpt();
    },
    [],
  );
