/**
 * Ритмічні ознаки — те, за чим жанр упізнають на слух («бочка на кожну долю», «скенк між долями»).
 * Ознаки рахуються із самого ґруву, а не з назви жанру: тому пояснення працює й для біту, який
 * людина намалювала сама.
 */
import { type Groove, type Pattern, ROWS } from "./groove";

export type TraitId =
  | "four-floor"
  | "backbeat"
  | "half-time"
  | "one-drop"
  | "broken-kick"
  | "sparse-kick"
  | "running-kick"
  | "open-offbeat"
  | "eighth-hats"
  | "dense-hats"
  | "dembow"
  | "tresillo"
  | "clave"
  | "skank"
  | "syncopated-bass"
  | "walking-bass"
  | "driving-bass"
  | "swing-triplet"
  | "swing-light"
  | "straight"
  | "no-drums"
  | "distorted"
  | "clean"
  | "spacious"
  | "very-slow"
  | "slow"
  | "medium"
  | "dance-tempo"
  | "fast"
  | "very-fast";

const on = (p: Pattern, i: number) => p[i]! >= 2;
const all = (p: Pattern, steps: number[]) => steps.every((i) => on(p, i));
const count = (p: Pattern, min = 2) => p.filter((h) => h >= min).length;
const exact = (p: Pattern, steps: number[]) => all(p, steps) && count(p) === steps.length;

export function traitsOf(g: Groove): Set<TraitId> {
  const { kick, snare, hat, perc, bass, chord } = g.rows;
  const t = new Set<TraitId>();
  const drums = count(kick, 1) + count(snare, 1) + count(hat, 1) + count(perc, 1);
  const straight = g.swing < 0.12;

  if (drums === 0) t.add("no-drums");
  if (all(kick, [0, 4, 8, 12]) && count(kick) <= 6) t.add("four-floor");
  if (all(snare, [4, 12]) && !on(snare, 0)) t.add("backbeat");
  if (on(snare, 8) && !on(snare, 4) && !on(snare, 12) && on(kick, 0)) t.add("half-time");
  if (on(kick, 8) && !on(kick, 0) && (on(snare, 8) || on(perc, 8))) t.add("one-drop");
  if (count(kick) >= 9) t.add("running-kick");
  else if (count(kick) > 0 && !t.has("four-floor") && !t.has("one-drop")) {
    const off = kick.filter((h, i) => h >= 2 && i % 4 !== 0).length;
    if (off >= 1 && on(kick, 0)) t.add("broken-kick");
    else if (count(kick) <= 2) t.add("sparse-kick");
  }
  if ([2, 6, 10, 14].filter((i) => hat[i] === 3).length >= 3) t.add("open-offbeat");
  if (count(hat, 1) >= 12) t.add("dense-hats");
  else if (all(hat, [0, 2, 4, 6, 8, 10, 12, 14])) t.add("eighth-hats");
  if (all(snare, [6, 14]) && !on(snare, 4) && !on(snare, 12) && on(kick, 0)) t.add("dembow");
  if ([hat, bass, perc].some((r) => all(r, [0, 3, 6]) && !on(r, 4) && !on(r, 2))) t.add("tresillo");
  if (exact(perc, [0, 3, 6, 10, 12]) || exact(perc, [0, 3, 6, 10, 13])) t.add("clave");
  if (exact(chord, [2, 6, 10, 14])) t.add("skank");
  if (exact(bass, [0, 4, 8, 12])) t.add("walking-bass");
  else if (count(bass) >= 8 && (all(bass, [0, 2, 4, 6, 8, 10, 12, 14]) || count(bass) >= 11))
    t.add("driving-bass");
  else if (bass.filter((h, i) => h >= 2 && i % 4 !== 0).length >= 2) t.add("syncopated-bass");

  if (straight) t.add("straight");
  else t.add(g.swing >= 0.5 ? "swing-triplet" : "swing-light");
  if (g.drive >= 0.6) t.add("distorted");
  else if (g.drive <= 0.05) t.add("clean");
  if (g.space >= 0.55) t.add("spacious");
  t.add(
    g.bpm < 72
      ? "very-slow"
      : g.bpm < 96
        ? "slow"
        : g.bpm < 116
          ? "medium"
          : g.bpm < 146
            ? "dance-tempo"
            : g.bpm < 180
              ? "fast"
              : "very-fast",
  );
  return t;
}

/** Чи є в ґруві взагалі щось чутне. */
export const isSilent = (g: Groove) => ROWS.every((r) => g.rows[r].every((h) => h === 0));
