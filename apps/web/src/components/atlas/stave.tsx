"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { type CSSProperties, Fragment, useRef } from "react";
import { useAtlas } from "@/atlas/hooks";
import { IconButton } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";

/**
 * Хронологія як нотний стан: кожен піджанр — нота на п'яти лінійках, відсортована за роком;
 * висота ноти — родина, тактові риски — десятиліття. Нота найближче до центру екрана найбільша
 * (scroll-driven view(inline)), ніби її зараз «грає» плейхед. Мишею стан можна тягнути.
 */
const ROMAN = [
  "",
  "I",
  "II",
  "III",
  "IV",
  "V",
  "VI",
  "VII",
  "VIII",
  "IX",
  "X",
  "XI",
  "XII",
  "XIII",
  "XIV",
  "XV",
  "XVI",
  "XVII",
  "XVIII",
  "XIX",
  "XX",
];

/** Такт стану: до 1900 — століття (XVIII ст.), далі — десятиліття (1970-ті). */
const barOf = (year: number) => (year < 1900 ? Math.floor(year / 100) * 100 : Math.floor(year / 10) * 10);

export function Stave() {
  const { allSubgenres, families } = useAtlas();
  const { t, locale } = useI18n();
  const barLabel = (bar: number) =>
    bar < 1900
      ? t("atlas.century", { n: locale === "uk" ? ROMAN[bar / 100 + 1]! : bar / 100 + 1 })
      : t("atlas.decade", { n: bar });
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  let lastDecade = 0;

  const scrollBy = (dir: number) =>
    track.current?.scrollBy({
      left: dir * Math.min(720, (track.current?.clientWidth ?? 600) * 0.8),
      behavior: "smooth",
    });

  return (
    <div className="relative">
      <div className="pointer-events-none absolute top-0 left-1/2 z-10 h-[120px] w-px bg-gradient-to-b from-transparent via-accent/70 to-transparent" />
      <div
        ref={track}
        className="stave-track overflow-x-auto pb-4"
        onPointerDown={(e) => {
          if (e.pointerType !== "mouse" || !track.current) return;
          drag.current = { x: e.clientX, left: track.current.scrollLeft, moved: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || !track.current) return;
          const dx = e.clientX - d.x;
          if (Math.abs(dx) > 4) {
            d.moved = true;
            track.current.dataset.drag = "true";
          }
          track.current.scrollLeft = d.left - dx;
        }}
        onPointerUp={() => {
          if (track.current) delete track.current.dataset.drag;
          setTimeout(() => {
            drag.current = null;
          }, 0);
        }}
        onPointerLeave={() => {
          if (track.current) delete track.current.dataset.drag;
          drag.current = null;
        }}
        onClickCapture={(e) => {
          if (drag.current?.moved) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
      >
        <div className="relative flex w-max items-start px-[45%]">
          <div className="stave-lines pointer-events-none absolute inset-x-0 top-0 h-[120px]" />
          {allSubgenres.map((s) => {
            const decade = barOf(s.year);
            const bar = decade !== lastDecade;
            lastDecade = decade;
            const k = families.indexOf(s.family) % 10;
            return (
              <Fragment key={`${s.family.slug}-${s.slug}`}>
                {bar ? (
                  <div className="relative h-[200px] w-16 shrink-0">
                    <div className="absolute top-0 left-1/2 h-[120px] w-[2px] -translate-x-1/2 bg-fg/30" />
                    <div className="absolute top-[128px] left-1/2 -translate-x-1/2 font-mono text-[11px] whitespace-nowrap text-subtle">
                      {barLabel(decade)}
                    </div>
                  </div>
                ) : null}
                <div className="stave-note relative w-[168px] shrink-0">
                  <Link
                    href={`/atlas/${s.family.slug}#${s.slug}`}
                    draggable={false}
                    className="stave-card atlas-hue group block"
                    style={{ "--h": s.family.hue } as CSSProperties}
                  >
                    <div className="relative h-[120px]">
                      {/* штиль і головка ноти */}
                      {/* як у нотах: вище середньої лінійки — штиль донизу зліва, нижче — догори справа */}
                      <div
                        className="absolute w-[2px] bg-[var(--c)]"
                        style={
                          k < 5
                            ? { top: 11 + k * 10, height: 46, left: "calc(50% - 11px)" }
                            : { top: 11 + k * 10 - 46, height: 46, left: "calc(50% + 10px)" }
                        }
                      />
                      <div
                        className="absolute left-1/2 h-[18px] w-[24px] -translate-x-1/2 -rotate-[20deg] rounded-[50%] bg-[var(--c)] shadow-[0_0_18px_-2px_var(--c)] transition-transform duration-300 group-hover:scale-125"
                        style={{ top: 2 + k * 10 }}
                      />
                    </div>
                    <div className="mt-2 rounded-xl border border-line/60 bg-surface-1/70 p-3 backdrop-blur transition-colors group-hover:border-[var(--c)]">
                      <div className="font-mono text-[11px] text-subtle">
                        {s.era} · {s.origin}
                      </div>
                      <div className="mt-0.5 font-semibold leading-tight">{s.name}</div>
                      <div className="mt-1 text-[11.5px] font-semibold text-[var(--c)]">{s.family.name}</div>
                    </div>
                  </Link>
                </div>
              </Fragment>
            );
          })}
        </div>
      </div>
      <div className="mt-2 flex justify-center gap-2">
        <IconButton label={t("atlas.earlier")} onClick={() => scrollBy(-1)}>
          <ChevronLeft className="size-5" />
        </IconButton>
        <IconButton label={t("atlas.later")} onClick={() => scrollBy(1)}>
          <ChevronRight className="size-5" />
        </IconButton>
      </div>
    </div>
  );
}
