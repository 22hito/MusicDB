import { describe, expect, it } from "vitest";
import { families } from "../src/atlas/data";
import { familyOf } from "../src/atlas/family-of";
import { treemap } from "../src/lib/treemap";

describe("мапа жанрів", () => {
  it("ділить усю площу пропорційно вазі й без накладань", () => {
    const items = [50, 20, 12, 8, 5, 3, 2];
    const cells = treemap(items, (x) => x, { x: 0, y: 0, w: 300, h: 200 });
    expect(cells).toHaveLength(items.length);
    for (const { item, rect } of cells) expect(rect.w * rect.h).toBeCloseTo((item / 100) * 60_000, 3);
    for (const [i, a] of cells.entries())
      for (const b of cells.slice(i + 1)) {
        const overlapX = Math.min(a.rect.x + a.rect.w, b.rect.x + b.rect.w) - Math.max(a.rect.x, b.rect.x);
        const overlapY = Math.min(a.rect.y + a.rect.h, b.rect.y + b.rect.h) - Math.max(a.rect.y, b.rect.y);
        expect(Math.min(overlapX, overlapY)).toBeLessThan(1e-6);
      }
  });

  it("порожній набір чи контейнер — без плиток", () => {
    expect(treemap([], () => 1, { x: 0, y: 0, w: 10, h: 10 })).toEqual([]);
    expect(treemap([1], (x) => x, { x: 0, y: 0, w: 0, h: 10 })).toEqual([]);
  });

  it("жанр потрапляє до найточнішої родини", () => {
    const of = (slug: string) => familyOf({ slug, name: slug.replaceAll("-", " ") }, families)?.slug;
    expect(of("reggaeton")).toBe("latin");
    expect(of("reggae")).toBe("reggae");
    expect(of("alternative")).toBe("rock");
    expect(of("metalcore")).toBe("metal");
    expect(of("soundtracks")).not.toBe("rock");
  });
});
