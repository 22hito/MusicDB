/**
 * «Жанр на слух»: пари уривків — «що ближче?». Після кожної відповіді оцінюються всі жанри, і наступна пара
 * обирається так, щоб відповідь розділила ще ймовірних кандидатів якомога рівніше.
 *
 * Модель: у людини є точка в просторі характеру музики (ear.ts); ймовірність обрати A замість B тим більша,
 * чим ближче A до цієї точки (логіт від різниці відстаней). Кожен жанр — гіпотеза про цю точку, відповіді —
 * свідчення.
 */
import { EAR_AXES, EAR_GENRES, type EarAxis, type EarGenre, type EarId, earGenre } from "./ear";

export type Answer = "a" | "b" | "both" | "none";
export type Round = { a: EarId; b: EarId };
export type Played = Round & { answer: Answer };

export const ROUNDS = 10;

const N = EAR_GENRES.length;
const index = new Map(EAR_GENRES.map((g, i) => [g.id, i]));

/** Темп, шорсткість і електронність чути одразу; складність — менш очевидна. */
const WEIGHT: Record<EarAxis, number> = {
  tempo: 0.8,
  energy: 1.1,
  electronic: 1.1,
  dance: 1,
  dark: 0.8,
  rough: 1.1,
  voice: 0.7,
  complexity: 0.6,
};
export function earDistance(a: EarGenre, b: EarGenre): number {
  if (a === b) return 0;
  const d = EAR_AXES.reduce((s, k) => s + WEIGHT[k] * (a.axes[k] - b.axes[k]) ** 2, 0);
  // Спільна родина — спільні інструменти й голос, яких шкали не ловлять.
  return Math.sqrt(d) + (a.family === b.family ? 0 : 0.18);
}

/** Попарні відстані між жанрами, нормовані до середньої. */
const D: number[][] = (() => {
  const raw = EAR_GENRES.map((a) => EAR_GENRES.map((b) => earDistance(a, b)));
  const mean = raw.flat().reduce((s, x) => s + x, 0) / (N * N - N);
  return raw.map((r) => r.map((x) => x / mean));
})();

/** Наскільки рішуче людина обирає ближче (вище — менше випадковості). */
const SHARPNESS = 3.2;
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

/** P(обрати a замість b | людині найближчий жанр g) — наперед для всіх трійок: тест перебирає їх щораунду. */
const PREFER_A = (() => {
  const t = new Float64Array(N * N * N);
  for (let a = 0; a < N; a++)
    for (let b = 0; b < N; b++)
      for (let g = 0; g < N; g++)
        t[(a * N + b) * N + g] = 0.05 + 0.9 * sigmoid(SHARPNESS * (D[g]![b]! - D[g]![a]!));
  return t;
})();

/** P(відповідь | людині найближчий жанр g). */
function likelihood(g: number, a: number, b: number, answer: Answer): number {
  if (answer === "a") return PREFER_A[(a * N + b) * N + g]!;
  if (answer === "b") return 1 - PREFER_A[(a * N + b) * N + g]!;
  // «Обидва» і «жоден» — про спільну відстань до пари: близько до обох чи далеко від обох.
  const near = sigmoid(SHARPNESS * (0.85 - (D[g]![a]! + D[g]![b]!) / 2));
  return 0.05 + 0.9 * (answer === "both" ? near : 1 - near);
}

/** Ймовірність кожного жанру після відповідей (сума 1, порядок — як у EAR_GENRES). */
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

/** Очікувана невизначеність після запитання про пару (менше — корисніша пара). Гарячий цикл: 2000+ пар. */
function expectedEntropy(p: number[], a: number, b: number): number {
  let massA = 0;
  let massB = 0;
  let sumA = 0;
  let sumB = 0;
  const at = (a * N + b) * N;
  for (let g = 0; g < N; g++) {
    const pa = PREFER_A[at + g]!;
    const x = p[g]! * pa;
    const y = p[g]! * (1 - pa);
    massA += x;
    massB += y;
    if (x > 0) sumA += x * Math.log2(x);
    if (y > 0) sumB += y * Math.log2(y);
  }
  // Σ m·H(x/m) = m·log₂m − Σ x·log₂x для кожної з двох відповідей.
  return massA * Math.log2(massA) - sumA + massB * Math.log2(massB) - sumB;
}

/**
 * Наступна пара. Жанри, які вже звучали, не повторюються, доки є інші. rnd — джерело випадковості: серед
 * кількох найкорисніших пар береться випадкова, щоб повторний тест був іншим.
 */
export function nextRound(played: Played[], rnd: () => number = Math.random): Round {
  const p = posterior(played);
  const heard = new Set(played.flatMap((r) => [r.a, r.b]));
  const fresh = EAR_GENRES.map((_, i) => i).filter((i) => !heard.has(EAR_GENRES[i]!.id));
  const pool = fresh.length >= 4 ? fresh : EAR_GENRES.map((_, i) => i);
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
    a: EAR_GENRES[flip ? pick.b : pick.a]!.id,
    b: EAR_GENRES[flip ? pick.a : pick.b]!.id,
  };
}

export type Taste = {
  /** Жанри від найближчого; share — ймовірність. */
  genres: { id: EarId; share: number }[];
  /** Родини атласу: сума по жанрах, від найбільшої. */
  families: { slug: string; share: number }[];
  /** Портрет слуху 0–1. */
  axes: Record<EarAxis, number>;
};

export function tasteOf(played: Played[]): Taste {
  const p = posterior(played);
  const genres = EAR_GENRES.map((x, i) => ({ id: x.id, share: p[i]! })).sort((a, b) => b.share - a.share);
  const fam = new Map<string, number>();
  for (const [i, x] of EAR_GENRES.entries()) fam.set(x.family, (fam.get(x.family) ?? 0) + p[i]!);
  return {
    genres,
    families: [...fam].map(([slug, share]) => ({ slug, share })).sort((a, b) => b.share - a.share),
    axes: Object.fromEntries(
      EAR_AXES.map((k) => [k, EAR_GENRES.reduce((s, x, i) => s + p[i]! * x.axes[k], 0)]),
    ) as Taste["axes"],
  };
}

export type EarTrait = { axis: EarAxis; high: boolean };

/** Чим слух людини відрізняється від середнього жанру — відповідь на «чому саме це». */
export function tasteTraits(taste: Taste, n = 3): EarTrait[] {
  return EAR_AXES.map((axis) => {
    const values = EAR_GENRES.map((g) => g.axes[axis]);
    const mean = values.reduce((s, x) => s + x, 0) / N;
    const spread = Math.sqrt(values.reduce((s, x) => s + (x - mean) ** 2, 0) / N);
    return { axis, z: (taste.axes[axis] - mean) / spread };
  })
    .sort((a, b) => Math.abs(b.z) - Math.abs(a.z))
    .slice(0, n)
    .map(({ axis, z }) => ({ axis, high: z > 0 }));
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
    const pa = earGenre(a);
    const pb = earGenre(b);
    if (!pa || !pb || pa === pb || !answer) return null;
    out.push({ a: pa.id, b: pb.id, answer });
  }
  return out.length <= 20 ? out : null;
}
