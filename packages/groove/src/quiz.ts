/**
 * «Знайди свій жанр»: кілька пар бітів — «що ближче?». Після кожної відповіді оцінюються всі жанри, і
 * наступна пара обирається так, щоб відповідь розділила ще ймовірних кандидатів якомога рівніше.
 *
 * Модель: у людини є точка в просторі ритму; ймовірність обрати A замість B тим більша, чим ближче A до
 * цієї точки (логіт від різниці відстаней). Кожен жанр — гіпотеза про цю точку, відповіді — свідчення.
 */
import { distance } from "./classify";
import type { Groove } from "./groove";
import { type GenreId, PRESETS, presetById } from "./presets";
import { type TraitId, traitsOf } from "./traits";

export type Answer = "a" | "b" | "both" | "none";
export type Round = { a: GenreId; b: GenreId };
export type Played = Round & { answer: Answer };

export const ROUNDS = 8;

const N = PRESETS.length;
const index = new Map(PRESETS.map((p, i) => [p.id, i]));
/** Попарні відстані між еталонами, нормовані до середньої. */
const D: number[][] = (() => {
  const raw = PRESETS.map((a) => PRESETS.map((b) => distance(a.groove, b.groove)));
  const mean = raw.flat().reduce((s, x) => s + x, 0) / (N * N - N);
  return raw.map((r) => r.map((x) => x / mean));
})();

/** Наскільки рішуче людина обирає ближче (вище — менше випадковості). */
const SHARPNESS = 3.2;
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

/** P(відповідь | людині найближчий жанр g). */
function likelihood(g: number, a: number, b: number, answer: Answer): number {
  const pa = sigmoid(SHARPNESS * (D[g]![b]! - D[g]![a]!));
  // «Обидва» і «жоден» — про спільну відстань до пари: близько до обох чи далеко від обох.
  const near = sigmoid(SHARPNESS * (0.85 - (D[g]![a]! + D[g]![b]!) / 2));
  if (answer === "a") return 0.05 + 0.9 * pa;
  if (answer === "b") return 0.05 + 0.9 * (1 - pa);
  return 0.05 + 0.9 * (answer === "both" ? near : 1 - near);
}

/** Ймовірність кожного жанру після відповідей (сума 1, порядок — як у PRESETS). */
export function posterior(played: Played[]): number[] {
  const p = new Array<number>(N).fill(1 / N);
  for (const r of played) {
    const a = index.get(r.a)!;
    const b = index.get(r.b)!;
    let sum = 0;
    for (let g = 0; g < N; g++) {
      p[g]! *= likelihood(g, a, b, r.answer);
      sum += p[g]!;
    }
    for (let g = 0; g < N; g++) p[g]! /= sum;
  }
  return p;
}

const entropy = (p: number[]) => -p.reduce((s, x) => s + (x > 0 ? x * Math.log2(x) : 0), 0);

/** Очікувана невизначеність після запитання про пару (менше — корисніша пара). */
function expectedEntropy(p: number[], a: number, b: number): number {
  let total = 0;
  for (const answer of ["a", "b"] as const) {
    const joint = p.map((x, g) => x * likelihood(g, a, b, answer));
    const mass = joint.reduce((s, x) => s + x, 0);
    total += mass * entropy(joint.map((x) => x / mass));
  }
  return total;
}

/**
 * Наступна пара. Жанри, які вже звучали, не повторюються, доки є інші. rnd — джерело випадковості: серед
 * кількох найкорисніших пар береться випадкова, щоб повторний тест був іншим.
 */
export function nextRound(played: Played[], rnd: () => number = Math.random): Round {
  const p = posterior(played);
  const heard = new Set(played.flatMap((r) => [r.a, r.b]));
  const fresh = PRESETS.map((_, i) => i).filter((i) => !heard.has(PRESETS[i]!.id));
  const pool = fresh.length >= 4 ? fresh : PRESETS.map((_, i) => i);
  const pairs: { a: number; b: number; e: number }[] = [];
  for (let x = 0; x < pool.length; x++)
    for (let y = x + 1; y < pool.length; y++) {
      const a = pool[x]!;
      const b = pool[y]!;
      // Дві майже однакові — нудне й марне запитання.
      if (D[a]![b]! < 0.45) continue;
      pairs.push({ a, b, e: expectedEntropy(p, a, b) });
    }
  pairs.sort((x, y) => x.e - y.e);
  const pick = pairs[Math.floor(rnd() * Math.min(6, pairs.length))]!;
  const flip = rnd() < 0.5;
  return {
    a: PRESETS[flip ? pick.b : pick.a]!.id,
    b: PRESETS[flip ? pick.a : pick.b]!.id,
  };
}

export type Taste = {
  /** Жанри від найближчого; share — ймовірність. */
  genres: { id: GenreId; share: number }[];
  /** Родини атласу: сума по жанрах, від найбільшої. */
  families: { slug: string; share: number }[];
  /** Портрет слуху 0–1. */
  axes: { tempo: number; swing: number; syncopation: number; density: number; drive: number; space: number };
};

/** Частка ударів, що падають повз долі, зважена силою (0 — марш, 1 — усе між долями). */
export function syncopation(g: Groove): number {
  let off = 0;
  let total = 0;
  for (const r of ["kick", "snare", "bass", "chord"] as const)
    for (const [i, h] of g.rows[r].entries()) {
      total += h;
      if (i % 4 !== 0) off += h * (i % 2 ? 1 : 0.7);
    }
  return total ? off / total : 0;
}

export function density(g: Groove): number {
  let n = 0;
  for (const r of ["kick", "snare", "hat", "perc", "bass"] as const)
    n += g.rows[r].filter((h) => h > 0).length;
  return Math.min(1, n / 44);
}

const AXES: Record<keyof Taste["axes"], (g: Groove) => number> = {
  tempo: (g) => Math.min(1, Math.max(0, Math.log2(g.bpm / 60) / 2)),
  swing: (g) => g.swing,
  syncopation,
  density,
  drive: (g) => g.drive,
  space: (g) => g.space,
};

export function tasteOf(played: Played[]): Taste {
  const p = posterior(played);
  const genres = PRESETS.map((x, i) => ({ id: x.id, share: p[i]! })).sort((a, b) => b.share - a.share);
  const fam = new Map<string, number>();
  for (const [i, x] of PRESETS.entries()) fam.set(x.family, (fam.get(x.family) ?? 0) + p[i]!);
  const axes = Object.fromEntries(
    Object.entries(AXES).map(([k, f]) => [k, PRESETS.reduce((s, x, i) => s + p[i]! * f(x.groove), 0)]),
  ) as Taste["axes"];
  return {
    genres,
    families: [...fam].map(([slug, share]) => ({ slug, share })).sort((a, b) => b.share - a.share),
    axes,
  };
}

/**
 * Ознаки, які людина обирала частіше, ніж їх узагалі трапляється серед жанрів, — відповідь на «чому саме це».
 */
export function tasteTraits(taste: Taste, n = 3): TraitId[] {
  const share = new Map(taste.genres.map((g) => [g.id, g.share]));
  const mine = new Map<TraitId, number>();
  const common = new Map<TraitId, number>();
  for (const p of PRESETS)
    for (const t of traitsOf(p.groove)) {
      mine.set(t, (mine.get(t) ?? 0) + (share.get(p.id) ?? 0));
      common.set(t, (common.get(t) ?? 0) + 1 / N);
    }
  const tempo = new Set<TraitId>(["very-slow", "slow", "medium", "dance-tempo", "fast", "very-fast"]);
  let hasTempo = false;
  return (
    [...mine]
      .filter(([, w]) => w > 0.35)
      .sort((a, b) => b[1] * Math.log(b[1] / common.get(b[0])!) - a[1] * Math.log(a[1] / common.get(a[0])!))
      .map(([t]) => t)
      // Про швидкість — лише раз: сусідні темпи поруч («швидко» й «шалено швидко») нічого не додають.
      .filter((t) => {
        if (!tempo.has(t)) return true;
        if (hasTempo) return false;
        hasTempo = true;
        return true;
      })
      .slice(0, n)
  );
}

// ─── Посилання на результат ────────────────────────────────────────────────

const LETTER: Record<Answer, string> = { a: "a", b: "b", both: "c", none: "d" };
const ANSWER: Record<string, Answer> = { a: "a", b: "b", c: "both", d: "none" };

/** Відповіді → рядок для посилання: результат відтворюється з самих відповідей. */
export const encodeQuiz = (played: Played[]) =>
  played.map((r) => `${r.a}~${r.b}~${LETTER[r.answer]}`).join(".");

export function decodeQuiz(text: string | null | undefined): Played[] | null {
  if (!text || text.length > 800) return null;
  const out: Played[] = [];
  for (const part of text.split(".")) {
    const [a, b, k] = part.split("~");
    const answer = ANSWER[k ?? ""];
    const pa = presetById(a);
    const pb = presetById(b);
    if (!pa || !pb || pa === pb || !answer) return null;
    out.push({ a: pa.id, b: pb.id, answer });
  }
  return out.length <= 20 ? out : null;
}
