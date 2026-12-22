"use client";
import { type GenreId, PRESETS, presetById, type TraitId } from "@musicdb/groove";
import { useCallback, useEffect } from "react";
import { familyBySlug } from "@/atlas/data";
import { useLevel } from "@/atlas/hooks";
import { useI18n } from "@/lib/i18n";
import { stopBeat } from "./player";
import { TRAITS } from "./texts";

/** Назва жанру мовою сайту. */
export function useGenreName() {
  const { locale } = useI18n();
  return useCallback((id: GenreId) => presetById(id)!.name[locale === "uk" ? "uk" : "en"], [locale]);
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
export function genreHue(id: GenreId): number {
  const { family } = presetById(id)!;
  const siblings = PRESETS.filter((p) => p.family === family);
  const n = siblings.findIndex((p) => p.id === id);
  return (familyBySlug(family)?.hue ?? 285) + (n - (siblings.length - 1) / 2) * 13;
}

/** Пішли зі сторінки — біт замовкає. */
export const useStopOnLeave = () => useEffect(() => stopBeat, []);
