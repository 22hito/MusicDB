"use client";
import { type CSSProperties, useEffect, useState } from "react";
import { familyBySlug } from "@/atlas/data";
import { useCalm, useInView } from "@/atlas/hooks";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";

/** 16-крокові патерни: «x» — удар. Рядки: бочка, малий, хай-хет, скенк/клеп, бас. */
const PATTERNS = [
  {
    family: "electronic",
    name: "atlas.seqTechno",
    bpm: 128,
    rows: [
      "x...x...x...x...",
      "....x.......x...",
      "..x...x...x...x.",
      "....x.......x...",
      ".x.x.x.x.x.x.x.x",
    ],
  },
  {
    family: "hip-hop",
    name: "atlas.seqBoomBap",
    bpm: 92,
    rows: [
      "x.....x...x.....",
      "....x.......x...",
      "x.x.x.x.x.x.x.x.",
      "................",
      "x.....x.x.......",
    ],
  },
  {
    family: "reggae",
    name: "atlas.seqReggae",
    bpm: 76,
    rows: [
      "........x.......",
      "........x.......",
      "x.x.x.x.x.x.x.x.",
      "..x...x...x...x.",
      "x.....x.x...x...",
    ],
  },
  {
    family: "electronic",
    name: "atlas.seqDnb",
    bpm: 172,
    rows: [
      "x.........x.....",
      "....x.......x...",
      "xxxxxxxxxxxxxxxx",
      "......x.......x.",
      "x.........x..x..",
    ],
  },
] as const;
const LABELS = [
  "atlas.rowKick",
  "atlas.rowSnare",
  "atlas.rowHat",
  "atlas.rowSkank",
  "atlas.rowBass",
] as const;

/**
 * Драм-секвенсор героя (ідея — «сітка з клітинками, що спалахують», але музична): 16 кроків × 5
 * доріжок, плейхед біжить у темпі жанру, удари спалахують кольором родини. Раз на 4 такти
 * патерн змінюється: техно → бум-бап → реггі → драм-енд-бейс. Усе — CSS-анімації з затримками,
 * JS лише перемикає патерн; поза екраном і в режимі «зменшений рух» стоїть.
 */
export function Sequencer({ className }: { className?: string }) {
  const [ref, live] = useInView<HTMLDivElement>();
  const calm = useCalm();
  const t = useT();
  const [i, setI] = useState(0);
  const p = PATTERNS[i % PATTERNS.length] ?? PATTERNS[0];
  const fam = familyBySlug(p.family);
  const step = 60 / p.bpm / 4;
  const run = live && !calm;

  useEffect(() => {
    if (!run) return;
    const t = setTimeout(() => setI((n) => n + 1), step * 16 * 4 * 1000);
    return () => clearTimeout(t);
  }, [run, step]);

  return (
    <div
      ref={ref}
      data-live={run}
      className={cn("atlas-hue relative select-none", className)}
      style={{ "--h": fam?.hue ?? 285, "--step": `${step}s`, "--bar": `${step * 16}s` } as CSSProperties}
      aria-hidden
    >
      <div className="mb-3 flex items-baseline justify-between font-mono text-[11px] text-subtle">
        <span>
          <span className="text-[var(--c)]">●</span> {t(p.name)}
        </span>
        <span>♩ = {p.bpm}</span>
      </div>
      <div key={i} className="seq relative grid grid-cols-[3.2rem_1fr] gap-x-2 gap-y-1.5">
        {p.rows.map((row, r) => (
          <div key={LABELS[r]} className="contents">
            <div className="self-center font-mono text-[10px] text-subtle">{t(LABELS[r]!)}</div>
            <div className="grid grid-cols-16 gap-1">
              {Array.from(row).map((c, s) => (
                <span
                  key={s}
                  className={cn(
                    "seq-cell aspect-square rounded-[4px] border",
                    s % 4 === 0 ? "border-line-strong/70" : "border-line/50",
                    c === "x" && "is-on",
                  )}
                  style={{ "--s": s } as CSSProperties}
                />
              ))}
            </div>
          </div>
        ))}
        <div className="seq-head pointer-events-none absolute top-0 bottom-0 left-[calc(3.2rem+0.5rem)] w-[calc((100%-3.7rem+4px)/16)] rounded-[5px]" />
      </div>
    </div>
  );
}
