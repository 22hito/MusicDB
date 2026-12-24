/**
 * Форма сектора колеса й її перетворення на прямокутник афіші.
 *
 * Усе рахується від центра колеса в частках радіуса: сектор 30°, між сусідами рівна щілина, кути заокруглені.
 * Контур розбито на чотири сторони, тож ті самі точки лягають на сторони прямокутника: браузер плавно
 * перетягує одну фігуру в іншу (clip-path із однаковою кількістю точок).
 */
type Point = readonly [x: number, y: number];

/** Градусів на один сектор. Низ колеса схований, тож 360 на кількість жанрів ділитися не мусить. */
export const STEP = 30;
const INNER = 0.29;
const GAP = 0.012;
const CORNER = 0.035;

const HALF = (STEP / 2) * (Math.PI / 180);
/** Рамка сектора в частках радіуса: за нею рахуються розміри елемента в CSS. */
export const SECTOR_W = 2 * Math.sin(HALF);
export const SECTOR_H = 1 - INNER * Math.cos(HALF);

/** Кут правого краю сектора на відстані r: щілина однакова завширшки вздовж усього краю. */
const edge = (r: number) => HALF - Math.asin(GAP / 2 / r);
const at = (r: number, a: number): Point => [Math.sin(a) * r, -Math.cos(a) * r];
const span = (n: number, f: (t: number) => Point) => Array.from({ length: n }, (_, i) => f(i / (n - 1)));
const corner = (a: Point, b: Point, c: Point) =>
  span(9, (t) => {
    const u = 1 - t;
    return [
      u * u * a[0] + 2 * u * t * b[0] + t * t * c[0],
      u * u * a[1] + 2 * u * t * b[1] + t * t * c[1],
    ] as const;
  });
const mirror = (list: Point[]) => list.map(([x, y]) => [-x, y] as const).reverse();

/** Сторони контуру за годинниковою стрілкою: верх, право, низ, ліво. */
const sides: Point[][] = (() => {
  const outer = corner(at(1, edge(1) - CORNER), at(1, edge(1)), at(1 - CORNER, edge(1 - CORNER)));
  const inner = corner(
    at(INNER + CORNER, edge(INNER + CORNER)),
    at(INNER, edge(INNER)),
    at(INNER, edge(INNER) - CORNER / INNER),
  );
  const arc = (r: number, a: number) => span(13, (t) => at(r, -a + 2 * a * t));
  const top = [...mirror(outer.slice(0, 5)), ...arc(1, edge(1) - CORNER), ...outer.slice(0, 5)];
  const right = [...outer.slice(4), ...inner.slice(0, 5)];
  const bottom = [
    ...inner.slice(4),
    ...arc(INNER, edge(INNER) - CORNER / INNER).reverse(),
    ...mirror(inner.slice(4)),
  ];
  return [top, right, bottom, mirror(right)];
})();

const polygon = (points: string[]) => `polygon(${points.join(",")})`;

/** Контур сектора у відсотках його рамки: однаковий для всіх секторів і будь-якого розміру колеса. */
export const SECTOR_CLIP = polygon(
  sides
    .flat()
    .map(
      ([x, y]) => `${((x / SECTOR_W + 0.5) * 100).toFixed(2)}% ${(((y + 1) / SECTOR_H) * 100).toFixed(2)}%`,
    ),
);

/** Верхній сектор колеса в пікселях сцени: звідси афіша починає розгортатися. */
export const sectorIn = (cx: number, cy: number, radius: number) =>
  polygon(
    sides.flat().map(([x, y]) => `${(cx + x * radius).toFixed(1)}px ${(cy + y * radius).toFixed(1)}px`),
  );

/** Уся сцена тими самими точками. */
export const stageIn = (w: number, h: number) => {
  const corners: Point[] = [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ];
  return polygon(
    sides.flatMap((side, s) =>
      side.map((_, i) => {
        const [a, b] = [corners[s]!, corners[(s + 1) % 4]!];
        const t = i / (side.length - 1);
        return `${(a[0] + (b[0] - a[0]) * t).toFixed(1)}px ${(a[1] + (b[1] - a[1]) * t).toFixed(1)}px`;
      }),
    ),
  );
};

/** Фарби афіш: сусідні завжди різні, тож сектори не зливаються, навіть коли всі жанри з однієї родини. */
const PAPER = ["#ff6a4d", "#ffc233", "#4fc9a4", "#ff8fbf", "#5fb4ff", "#d5e04f", "#b79bff", "#f3e3c3"];

export function paperFor(i: number, n: number) {
  // Остання стоїть поруч із першою: якщо фарба випала та сама, беремо з середини набору.
  if (i === n - 1 && i > 0 && i % PAPER.length === 0) return PAPER[4]!;
  return PAPER[i % PAPER.length]!;
}

/** Кегль назви в частках радіуса: найдовше слово має влізти в сектор. */
export const nameSize = (name: string) =>
  Math.min(0.098, 0.37 / (Math.max(...name.split(/[\s/-]+/).map((w) => w.length)) * 0.56));
