/**
 * Квадратична мапа (squarified treemap): ділить прямокутник на плитки, площа яких пропорційна вазі,
 * а форма — якнайближча до квадрата. Вхід має бути відсортований від найбільшого.
 */
export type Rect = { x: number; y: number; w: number; h: number };

export function treemap<T>(items: T[], weight: (x: T) => number, box: Rect): { item: T; rect: Rect }[] {
  const total = items.reduce((n, x) => n + weight(x), 0);
  if (!total || box.w <= 0 || box.h <= 0) return [];
  const scale = (box.w * box.h) / total;
  const out: { item: T; rect: Rect }[] = [];
  let { x, y, w, h } = box;
  let row: { item: T; area: number }[] = [];
  let sum = 0;

  const worst = (areas: number[], s: number, side: number) =>
    Math.max(...areas.map((a) => Math.max((side * side * a) / (s * s), (s * s) / (side * side * a))));
  const flush = () => {
    if (!row.length) return;
    const across = w >= h;
    const side = across ? h : w;
    const depth = sum / side;
    let at = 0;
    for (const r of row) {
      const len = r.area / depth;
      out.push({
        item: r.item,
        rect: across ? { x, y: y + at, w: depth, h: len } : { x: x + at, y, w: len, h: depth },
      });
      at += len;
    }
    if (across) {
      x += depth;
      w -= depth;
    } else {
      y += depth;
      h -= depth;
    }
    row = [];
    sum = 0;
  };

  for (const item of items) {
    const area = weight(item) * scale;
    if (area <= 0) continue;
    const side = Math.min(w, h);
    const areas = row.map((r) => r.area);
    if (row.length && worst([...areas, area], sum + area, side) > worst(areas, sum, side)) flush();
    row.push({ item, area });
    sum += area;
  }
  flush();
  return out;
}
