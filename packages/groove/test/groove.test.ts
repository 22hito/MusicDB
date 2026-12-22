import { describe, expect, it } from "vitest";
import {
  bridge,
  classify,
  cloneGroove,
  decodeGroove,
  decodeQuiz,
  distance,
  EAR_GENRES,
  earDistance,
  earGenre,
  emptyRow,
  encodeGroove,
  encodeQuiz,
  explain,
  type Groove,
  type Hit,
  morph,
  nextRound,
  type Played,
  PRESETS,
  posterior,
  presetById,
  ROUNDS,
  ROWS,
  type Round,
  STEPS,
  stepTime,
  tasteOf,
  tasteTraits,
  traitsOf,
} from "../src/index";

/** Відтворювана випадковість: тест щоразу той самий. */
function random(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}
const g = (id: string) => presetById(id)!.groove;

function disturb(src: Groove, edits: number, rnd: () => number): Groove {
  const c = cloneGroove(src);
  for (let i = 0; i < edits; i++) {
    const row = ROWS[Math.floor(rnd() * ROWS.length)]!;
    const step = Math.floor(rnd() * STEPS);
    c.rows[row][step] = (c.rows[row][step] ? 0 : 2) as Hit;
  }
  const near = (v: number, by: number) => Math.min(1, Math.max(0, v + (rnd() - 0.5) * by));
  c.bpm *= 2 ** ((rnd() - 0.5) * 0.25);
  c.swing = near(c.swing, 0.3);
  c.drive = near(c.drive, 0.3);
  c.space = near(c.space, 0.4);
  return c;
}

describe("розпізнавання жанру", () => {
  it("кожен еталон упізнає себе", () => {
    for (const p of PRESETS) expect(classify(p.groove)[0]!.preset.id).toBe(p.id);
  });

  it("витримує чужу руку: 8 випадкових змін сітки, інший темп, свінг і звук", () => {
    const rnd = random(7);
    let top1 = 0;
    let top3 = 0;
    let n = 0;
    for (const p of PRESETS)
      for (let i = 0; i < 40; i++, n++) {
        const m = classify(disturb(p.groove, 8, rnd));
        if (m[0]!.preset.id === p.id) top1++;
        if (m.slice(0, 3).some((x) => x.preset.id === p.id)) top3++;
      }
    expect(top1 / n).toBeGreaterThan(0.9);
    expect(top3 / n).toBeGreaterThan(0.97);
  }, 60_000);

  it("той самий біт удвічі швидше лишається близьким, порожня сітка — без відповіді", () => {
    const trap = g("trap");
    expect(classify({ ...trap, bpm: 70 })[0]!.preset.id).toBe("trap");
    const silent = { ...trap, rows: Object.fromEntries(ROWS.map((r) => [r, emptyRow()])) as Groove["rows"] };
    expect(classify(silent)).toEqual([]);
  });

  it("відстань симетрична, до себе — нуль", () => {
    expect(distance(g("house"), g("house"))).toBeCloseTo(0);
    expect(distance(g("house"), g("ska"))).toBeCloseTo(distance(g("ska"), g("house")));
  });

  it("ознаки відповідають музичним означенням, а пояснення починається з найхарактернішої", () => {
    expect(traitsOf(g("house"))).toContain("four-floor");
    expect(traitsOf(g("roots-reggae"))).toContain("one-drop");
    expect(traitsOf(g("trap"))).toContain("half-time");
    expect(traitsOf(g("reggaeton"))).toContain("dembow");
    expect(traitsOf(g("bossa-nova"))).toContain("clave");
    expect(traitsOf(g("drum-and-bass"))).not.toContain("four-floor");
    expect(explain(g("roots-reggae"), "roots-reggae").because[0]).toBe("one-drop");
    const e = explain(g("house"), "techno");
    expect(e.missing).toContain("driving-bass");
    expect(e.extra).toContain("backbeat");
  });
});

describe("час і свінг", () => {
  it("рівний ритм — рівні кроки; повний свінг восьмих — тріоль", () => {
    expect(stepTime(6, { swing: 0, swingUnit: 16 })).toBeCloseTo(6 / 16);
    // Друга восьма першої долі: з 1/8 такту зсувається на 1/6.
    expect(stepTime(2, { swing: 1, swingUnit: 8 })).toBeCloseTo(1 / 6);
    for (const swingUnit of [8, 16] as const)
      for (let i = 1; i < STEPS; i++)
        expect(stepTime(i, { swing: 1, swingUnit })).toBeGreaterThan(
          stepTime(i - 1, { swing: 1, swingUnit }),
        );
  });
});

describe("міст", () => {
  it("починається й закінчується самими жанрами, проміжне — між ними", () => {
    expect(morph(g("disco"), g("techno"), 0)).toEqual(g("disco"));
    expect(morph(g("disco"), g("techno"), 1)).toEqual(g("techno"));
    const mid = morph(g("house"), g("drum-and-bass"), 0.5);
    expect(mid.bpm).toBe(147);
  });

  it("від диско до техно дорога йде через хаус — як і в історії", () => {
    expect(bridge(g("disco"), g("techno")).map((s) => s.id)).toEqual(["disco", "house", "techno"]);
  });

  it("відрізки вкривають увесь міст без дірок", () => {
    const spans = bridge(g("swing"), g("house"));
    expect(spans[0]!.from).toBe(0);
    expect(spans.at(-1)!.to).toBe(1);
    for (let i = 1; i < spans.length; i++) expect(spans[i]!.from).toBe(spans[i - 1]!.to);
  });
});

describe("тест «знайди свій жанр»", () => {
  /** Слухач із відомим улюбленим жанром: обирає ближчий уривок, інколи помиляється. */
  function simulate(adaptive: boolean) {
    const rnd = random(11);
    let hit = 0;
    let n = 0;
    for (const target of EAR_GENRES)
      for (let k = 0; k < 3; k++, n++) {
        const played: Played[] = [];
        for (let r = 0; r < ROUNDS; r++) {
          let q: Round;
          if (adaptive) q = nextRound(played, rnd);
          else {
            const a = Math.floor(rnd() * EAR_GENRES.length);
            const b = (a + 1 + Math.floor(rnd() * (EAR_GENRES.length - 1))) % EAR_GENRES.length;
            q = { a: EAR_GENRES[a]!.id, b: EAR_GENRES[b]!.id };
          }
          const da = earDistance(target, earGenre(q.a)!);
          const db = earDistance(target, earGenre(q.b)!);
          played.push({ ...q, answer: rnd() < 1 / (1 + Math.exp((da - db) / 0.2)) ? "a" : "b" });
        }
        // Успіх — улюблена родина серед трьох перших: саме за нею сайт добирає пісні.
        if (
          tasteOf(played)
            .families.slice(0, 3)
            .some((x) => x.slug === target.family)
        )
          hit++;
      }
    return hit / n;
  }

  it("адаптивні пари знаходять родину частіше, ніж випадкові", () => {
    const smart = simulate(true);
    const blind = simulate(false);
    expect(smart).toBeGreaterThan(0.7);
    expect(smart).toBeGreaterThan(blind);
  }, 120_000);

  it("у кожного жанру є пісні-приклади, і вони не повторюються", () => {
    const ids = EAR_GENRES.flatMap((x) => x.songs.map((s) => s[0]));
    expect(new Set(ids).size).toBe(ids.length);
    for (const x of EAR_GENRES) expect(x.songs.length).toBeGreaterThanOrEqual(5);
  });

  it("ймовірності сумуються в 1, пари не повторюють почутого", () => {
    const rnd = random(3);
    const played: Played[] = [];
    const heard = new Set<string>();
    for (let r = 0; r < ROUNDS; r++) {
      const q = nextRound(played, rnd);
      expect(q.a).not.toBe(q.b);
      expect(heard.has(q.a) || heard.has(q.b)).toBe(false);
      heard.add(q.a).add(q.b);
      played.push({ ...q, answer: (["a", "b", "both", "none"] as const)[r % 4]! });
    }
    expect(posterior(played).reduce((s, x) => s + x, 0)).toBeCloseTo(1);
  });
});

describe("чому саме це", () => {
  it("хто обирає електроніку, той це й побачить у поясненні", () => {
    const taste = tasteOf([
      { a: "house", b: "roots-reggae", answer: "a" },
      { a: "techno", b: "swing", answer: "a" },
      { a: "trance", b: "honky-tonk", answer: "a" },
      { a: "bluegrass", b: "synth-pop", answer: "b" },
    ]);
    expect(taste.families[0]!.slug).toBe("electronic");
    expect(tasteTraits(taste)).toContainEqual({ axis: "electronic", high: true });
  });
});

describe("посилання", () => {
  it("біт і результат тесту відновлюються з посилання", () => {
    for (const p of PRESETS) {
      const back = decodeGroove(encodeGroove(p.groove))!;
      expect(back.rows).toEqual(p.groove.rows);
      expect(back.bpm).toBe(p.groove.bpm);
      expect(back.swing).toBeCloseTo(p.groove.swing);
    }
    const played: Played[] = [
      { a: "house", b: "doom", answer: "a" },
      { a: "ska", b: "trap", answer: "none" },
    ];
    expect(decodeQuiz(encodeQuiz(played))).toEqual(played);
  });

  it("чуже й зіпсоване відкидається", () => {
    for (const bad of [null, "", "x", "124-10-16-20-30-zz", `${encodeGroove(g("house"))}0`, "<script>"])
      expect(decodeGroove(bad)).toBeNull();
    expect(decodeGroove(`999-0-16-0-0-${"0".repeat(48)}`)!.bpm).toBe(240);
    for (const bad of [null, "", "house~house~a", "house~nope~a", "house~doom~z", "a".repeat(900)])
      expect(decodeQuiz(bad)).toBeNull();
  });
});
