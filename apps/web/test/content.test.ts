/** Дані, які легко розсинхронізувати руками: переклад атласу й аранжування лабораторії. */
import { EAR_AXES, PRESETS } from "@musicdb/groove";
import { describe, expect, it } from "vitest";
import { allSubgenres, families } from "@/atlas/data";
import { familiesEn } from "@/atlas/data.en";
import { ERAS, eraOf } from "@/atlas/eras";
import { lineage } from "@/atlas/lineage";
import { atlasFor } from "@/atlas/locale";
import { ARRANGEMENTS, parseBar, parseChord, voicing } from "@/lab/arrange";
import { LOUDNESS } from "@/lab/loudness";
import samples from "@/lab/samples.json";
import { EAR_TRAITS } from "@/lab/texts";
import tone from "@/lab/tone.json";

const CYRILLIC = /[А-Яа-яІіЇїЄєҐґ]/;

describe("атлас двома мовами", () => {
  it("кожна родина, піджанр, приклад і зв'язок мають англійський текст", () => {
    for (const f of families) {
      const en = familiesEn[f.slug]!;
      expect(en, f.slug).toBeDefined();
      expect(Object.keys(en.subgenres).sort()).toEqual(f.subgenres.map((s) => s.slug).sort());
      expect(en.examples).toHaveLength(f.examples.length);
      expect(en.instruments).toHaveLength(f.instruments.length);
    }
  });

  it("в англійській версії немає кирилиці, разом із прикладами", () => {
    const { families: list, levelInfo, photos, relations: links, allSubgenres } = atlasFor("en");
    const text = JSON.stringify([
      list,
      Object.values(levelInfo),
      Object.values(photos).map((p) => p.alt),
      links,
      allSubgenres.map((s) => [s.name, s.era, s.origin, s.text, s.family.name]),
    ]);
    expect(text.match(CYRILLIC)).toBeNull();
  });
});

describe("зв'язки й хронологія", () => {
  it("кожен зв'язок веде між справжніми родинами, має джерело й старшу пісню-попередника", () => {
    const known = new Set(families.map((f) => f.slug));
    const seen = new Set<string>();
    for (const l of lineage) {
      const key = `${l.from}>${l.to}`;
      expect(known.has(l.from) && known.has(l.to) && l.from !== l.to, key).toBe(true);
      expect(seen.has(key), key).toBe(false);
      seen.add(key);
      expect(l.source).toMatch(/^https:\/\//);
      if (l.before) expect(l.before.year, key).toBeLessThan(l.after.year);
    }
    // Жодна родина не лишилася без зв'язків: інакше на карті для неї порожньо.
    for (const slug of known)
      expect(
        lineage.some((l) => l.from === slug || l.to === slug),
        slug,
      ).toBe(true);
  });

  it("кожен піджанр потрапляє в одну з діб", () => {
    const starts = new Set(ERAS.map((e) => e.start));
    for (const s of allSubgenres) expect(starts.has(eraOf(s.year)), s.slug).toBe(true);
  });
});

describe("аранжування лабораторії", () => {
  it("є для кожного жанру; ноти, акорди й інструменти справжні", () => {
    for (const { id } of PRESETS) {
      const a = ARRANGEMENTS[id];
      expect(LOUDNESS[id], id).toBeTypeOf("number");
      expect((tone as Record<string, number[]>)[id], id).toHaveLength(9);
      for (const c of a.chords.flatMap((x) => x.split(" ")))
        expect(voicing(parseChord(c), 48).length).toBeGreaterThan(1);
      for (const p of a.parts ?? []) {
        if (!p.voice.startsWith("~")) expect(Object.keys(samples.inst)).toContain(p.voice);
        for (const n of p.bars.flatMap(parseBar)) {
          expect(n.step).toBeLessThan(16);
          for (const m of n.midi) expect(m > 30 && m < 100).toBe(true);
        }
      }
    }
  });

  it("акорди розкладаються від найнижчої ноти", () => {
    expect(voicing(parseChord("Am7"), 57)).toEqual([57, 60, 64, 67]);
    expect(voicing(parseChord("E5"), 40)).toEqual([40, 47, 52]);
    expect(parseBar("A4@0/3 C5+E5@8/2")).toEqual([
      { step: 0, midi: [69], len: 3 },
      { step: 8, midi: [72, 76], len: 2 },
    ]);
  });

  it("кожна шкала слуху пояснена обома мовами", () => {
    for (const a of EAR_AXES) expect([...EAR_TRAITS[a].uk, ...EAR_TRAITS[a].en]).toHaveLength(4);
  });
});
