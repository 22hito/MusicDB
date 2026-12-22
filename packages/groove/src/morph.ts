/**
 * Міст між жанрами: плавний шлях від одного ґруву до іншого. Темп змінюється в логарифмічній шкалі, свінг,
 * перегруз і простір — лінійно, а удари — по одному: спершу дрібні (між долями), каркас такту — останнім.
 */

import { classify } from "./classify";
import { cloneGroove, type Groove, type Hit, ROWS, type Row, STEPS } from "./groove";
import type { GenreId } from "./presets";

type Edit = { row: Row; step: number; to: Hit };

/** Метрична вага кроку: сильна доля — 4, шістнадцята між ними — 0. */
const metric = (step: number) =>
  step === 0 ? 4 : step % 8 === 0 ? 3 : step % 4 === 0 ? 2 : step % 2 === 0 ? 1 : 0;
const ROW_ORDER: Record<Row, number> = { perc: 0, chord: 0.5, hat: 1, bass: 1.5, snare: 2.5, kick: 3 };

export function edits(from: Groove, to: Groove): Edit[] {
  const list: Edit[] = [];
  for (const row of ROWS)
    for (let step = 0; step < STEPS; step++)
      if (from.rows[row][step] !== to.rows[row][step]) list.push({ row, step, to: to.rows[row][step]! });
  return list.sort(
    (a, b) => metric(a.step) + ROW_ORDER[a.row] - (metric(b.step) + ROW_ORDER[b.row]) || a.step - b.step,
  );
}

/** Точка на мосту: t = 0 — перший жанр, 1 — другий. */
export function morph(from: Groove, to: Groove, t: number): Groove {
  const k = Math.min(1, Math.max(0, t));
  if (k === 0) return cloneGroove(from);
  if (k === 1) return cloneGroove(to);
  const g = cloneGroove(from);
  const mix = (a: number, b: number) => a + (b - a) * k;
  g.bpm = Math.round(from.bpm * (to.bpm / from.bpm) ** k);
  g.swing = mix(from.swing, to.swing);
  // Одиниця свінгу — від того боку, де свінг помітніший.
  g.swingUnit = to.swing * k > from.swing * (1 - k) ? to.swingUnit : from.swingUnit;
  g.drive = mix(from.drive, to.drive);
  g.space = mix(from.space, to.space);
  const list = edits(from, to);
  for (const e of list.slice(0, Math.round(list.length * k))) g.rows[e.row][e.step] = e.to;
  return g;
}

export type BridgeSpan = { id: GenreId; from: number; to: number };

/** Що чує модель уздовж моста: відрізки, на яких найближчий той самий жанр. */
export function bridge(from: Groove, to: Groove, samples = 48): BridgeSpan[] {
  const spans: BridgeSpan[] = [];
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const id = classify(morph(from, to, t))[0]?.preset.id;
    if (!id) continue;
    const last = spans.at(-1);
    if (last?.id === id) last.to = t;
    else spans.push({ id, from: last ? last.to : 0, to: t });
  }
  return spans;
}
