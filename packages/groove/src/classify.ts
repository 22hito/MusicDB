/**
 * «Який це жанр?» — порівняння ґруву з еталонами в просторі ритму.
 *
 * Відстань складається з: малюнка ударів кожної доріжки (з м'яким допуском на сусідній крок), темпу в
 * логарифмічній шкалі (подвоєння темпу — близький родич: 70 і 140 рахують той самий біт), свінгу, перегрузу
 * й простору. Модель навмисно прозора: кожну відповідь можна пояснити ознаками, а не «так сказала мережа».
 */
import { type Groove, type Pattern, ROWS, type Row, STEPS } from "./groove";
import { type GenreId, type GenrePreset, PRESETS } from "./presets";
import { isSilent, type TraitId, traitsOf } from "./traits";

const ROW_WEIGHT: Record<Row, number> = {
  kick: 1.25,
  snare: 1.25,
  hat: 0.6,
  perc: 0.45,
  bass: 0.6,
  chord: 0.55,
};
const TEMPO_WEIGHT = 2.6;
const SWING_WEIGHT = 0.8;
const DRIVE_WEIGHT = 0.8;
const SPACE_WEIGHT = 0.35;
/** Наскільки різко відстань перетворюється на впевненість (підібрано на збурених еталонах, див. тести). */
const TEMPERATURE = 0.28;

const HIT_LEVEL = [0, 0.35, 1, 1.15];

/** Удари, розмиті на сусідні кроки: зсув на шістнадцяту — «майже те саме», а не «зовсім інше». */
function soft(p: Pattern): number[] {
  return p.map((_, i) => {
    const at = (k: number) => HIT_LEVEL[p[(i + k + STEPS) % STEPS]!]!;
    return at(0) + 0.3 * (at(-1) + at(1));
  });
}

function rowDistance(a: Pattern, b: Pattern): number {
  const x = soft(a);
  const y = soft(b);
  let dot = 0;
  let nx = 0;
  let ny = 0;
  for (let i = 0; i < STEPS; i++) {
    dot += x[i]! * y[i]!;
    nx += x[i]! ** 2;
    ny += y[i]! ** 2;
  }
  if (nx === 0 && ny === 0) return 0;
  if (nx === 0 || ny === 0) return 1;
  // Тихіша чи рідша доріжка з тим самим малюнком — теж різниця, але менша.
  const shape = 1 - dot / Math.sqrt(nx * ny);
  const energy = 1 - Math.min(nx, ny) / Math.max(nx, ny);
  return 0.8 * shape + 0.2 * energy;
}

export function tempoDistance(a: number, b: number): number {
  const d = Math.log2(a / b);
  return Math.min(Math.abs(d), Math.abs(d - 1) + 0.3, Math.abs(d + 1) + 0.3);
}

export function distance(a: Groove, b: Groove): number {
  let d = 0;
  for (const r of ROWS) d += ROW_WEIGHT[r] * rowDistance(a.rows[r], b.rows[r]);
  const unit = a.swing > 0.12 && b.swing > 0.12 && a.swingUnit !== b.swingUnit ? 0.35 : 0;
  return (
    d +
    TEMPO_WEIGHT * tempoDistance(a.bpm, b.bpm) +
    SWING_WEIGHT * (Math.abs(a.swing - b.swing) + unit) +
    DRIVE_WEIGHT * Math.abs(a.drive - b.drive) +
    SPACE_WEIGHT * Math.abs(a.space - b.space)
  );
}

export type Match = { preset: GenrePreset; distance: number; score: number };

/** Усі жанри від найближчого; score — частка впевненості (сума 1). Порожня сітка — порожній список. */
export function classify(g: Groove): Match[] {
  if (isSilent(g)) return [];
  const list = PRESETS.map((preset) => ({ preset, distance: distance(g, preset.groove) }));
  const best = Math.min(...list.map((m) => m.distance));
  const raw = list.map((m) => Math.exp(-(m.distance - best) / TEMPERATURE));
  const sum = raw.reduce((s, x) => s + x, 0);
  return list.map((m, i) => ({ ...m, score: raw[i]! / sum })).sort((a, b) => a.distance - b.distance);
}

/** Від якої відстані біт уже ні на що не схожий — тоді чесніше сказати «власний стиль». */
export const FAR = 2.1;

// ─── Пояснення ────────────────────────────────────────────────────────────

const presetTraits = new Map<GenreId, Set<TraitId>>(PRESETS.map((p) => [p.id, traitsOf(p.groove)]));
const traitCount = new Map<TraitId, number>();
for (const set of presetTraits.values()) for (const t of set) traitCount.set(t, (traitCount.get(t) ?? 0) + 1);

/** Рідкісніша ознака — сильніший доказ (one drop каже більше, ніж «рівний ритм»). */
const rarity = (t: TraitId) => Math.log((PRESETS.length + 1) / ((traitCount.get(t) ?? 0) + 0.5));

export type Explanation = {
  /** Ознаки біту, які є і в жанрі, — від найпереконливішої. */
  because: TraitId[];
  /** Чого бракує до еталона. */
  missing: TraitId[];
  /** Що в біті є зайвого для жанру. */
  extra: TraitId[];
};

export function explain(g: Groove, id: GenreId): Explanation {
  const mine = traitsOf(g);
  const theirs = presetTraits.get(id)!;
  const rank = (list: TraitId[]) => list.sort((a, b) => rarity(b) - rarity(a));
  return {
    because: rank([...mine].filter((t) => theirs.has(t))),
    missing: rank([...theirs].filter((t) => !mine.has(t))),
    extra: rank([...mine].filter((t) => !theirs.has(t))),
  };
}

/** Найближчі родичі жанру (для «спробуйте перетворити на…»). */
export function neighbours(id: GenreId, n = 3): GenrePreset[] {
  const self = PRESETS.find((p) => p.id === id)!;
  return PRESETS.filter((p) => p.id !== id)
    .map((p) => ({ p, d: distance(self.groove, p.groove) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, n)
    .map((x) => x.p);
}
