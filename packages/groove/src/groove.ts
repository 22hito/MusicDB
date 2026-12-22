/**
 * Ґрув — один такт музики в числах: темп, свінг, перегруз, простір і сітка 6 доріжок × 16 кроків.
 * Саме за ним пакет упізнає жанр; звук із нього робить apps/web/src/lab/engine.ts.
 */

export const ROWS = ["kick", "snare", "hat", "perc", "bass", "chord"] as const;
export type Row = (typeof ROWS)[number];
export const STEPS = 16;

/** Сила удару: 0 — тиша, 1 — тихий («привид»), 2 — звичайний, 3 — акцент (для хета — відкритий). */
export type Hit = 0 | 1 | 2 | 3;
export type Pattern = Hit[];

export type Groove = {
  bpm: number;
  /** Свінг 0–1: 0 — рівно, 1 — тріольне «кульгання». */
  swing: number;
  /** Що саме «кульгає»: восьмі (блюз, джаз) чи шістнадцяті (хіп-хоп, UK garage). */
  swingUnit: 8 | 16;
  /** Перегруз і бруд звуку, 0–1. */
  drive: number;
  /** Простір (реверберація), 0–1. */
  space: number;
  rows: Record<Row, Pattern>;
};

export const BPM_MIN = 56;
export const BPM_MAX = 240;

const HITS: Record<string, Hit> = { ".": 0, o: 1, x: 2, X: 3 };

/** «x...x...» → масив ударів. */
export function pattern(text: string): Pattern {
  const out = Array.from(text, (c) => HITS[c]);
  if (out.length !== STEPS || out.some((h) => h === undefined))
    throw new Error(`Некоректний патерн: ${text}`);
  return out as Pattern;
}

export const emptyRow = (): Pattern => new Array<Hit>(STEPS).fill(0);

export function cloneGroove(g: Groove): Groove {
  return {
    ...g,
    rows: Object.fromEntries(ROWS.map((r) => [r, [...g.rows[r]]])) as Record<Row, Pattern>,
  };
}

/**
 * Коли звучить крок (у частках такту 0–1) з урахуванням свінгу. Свінг зсуває слабку половину кожної пари:
 * 0 — рівно посередині, 1 — на останню третину (тріоль).
 */
export function stepTime(step: number, g: Pick<Groove, "swing" | "swingUnit">): number {
  const pair = g.swingUnit === 8 ? 4 : 2; // кроків у парі, що «кульгає»
  const base = Math.floor(step / pair) * pair;
  const pos = (step - base) / pair; // 0..1 у парі
  const mid = 0.5 + g.swing / 6; // 0.5 → 0.667
  const warped = pos < 0.5 ? (pos / 0.5) * mid : mid + ((pos - 0.5) / 0.5) * (1 - mid);
  return (base + warped * pair) / STEPS;
}

/** Довжина такту в секундах. */
export const barSeconds = (bpm: number) => 240 / bpm;

// ─── Посилання ────────────────────────────────────────────────────────────

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Ґрув → короткий рядок для посилання: «124-10-8-20-30-» + по 8 шістнадцяткових цифр на доріжку. */
export function encodeGroove(g: Groove): string {
  const head = [g.bpm, g.swing * 100, g.swingUnit, g.drive * 100, g.space * 100].map((n) => Math.round(n));
  const rows = ROWS.map((r) => {
    let hex = "";
    for (let i = 0; i < STEPS; i += 2) hex += ((g.rows[r][i]! << 2) | g.rows[r][i + 1]!).toString(16);
    return hex;
  });
  return [...head, rows.join("")].join("-");
}

/** Рядок із посилання → ґрув; пошкоджений або чужий рядок — null. */
export function decodeGroove(text: string | null | undefined): Groove | null {
  const m = text?.match(/^(\d{1,3})-(\d{1,3})-(8|16)-(\d{1,3})-(\d{1,3})-([0-9a-f]{48})$/);
  if (!m) return null;
  const rows = Object.fromEntries(
    ROWS.map((r, n) => {
      const hits: Pattern = [];
      for (const c of m[6]!.slice(n * 8, n * 8 + 8)) {
        const v = Number.parseInt(c, 16);
        hits.push((v >> 2) as Hit, (v & 3) as Hit);
      }
      return [r, hits];
    }),
  ) as Record<Row, Pattern>;
  return {
    bpm: clamp(Number(m[1]), BPM_MIN, BPM_MAX),
    swing: clamp(Number(m[2]) / 100, 0, 1),
    swingUnit: m[3] === "8" ? 8 : 16,
    drive: clamp(Number(m[4]) / 100, 0, 1),
    space: clamp(Number(m[5]) / 100, 0, 1),
    rows,
  };
}
