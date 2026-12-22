"use client";
/**
 * Шкала років: увесь каталог на одному екрані, поділка — рік. Можна натиснути, протягнути чи гортати
 * стрілками (Shift — одразу на десять років). Висота поділки — скільки пісень того року, у логарифмі:
 * інакше шістдесяті поруч із двотисячними було б не видно взагалі.
 */
import type { Timeline } from "@musicdb/contracts/client";
import { type KeyboardEvent, type PointerEvent, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";

export function Ruler({
  timeline,
  year,
  decade,
  onYear,
  onDecade,
}: {
  timeline: Timeline;
  year: number | null;
  decade: number;
  onYear: (year: number) => void;
  onDecade: (decade: number) => void;
}) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const counts = useMemo(
    () => new Map(timeline.decades.flatMap((d) => d.years.map((y) => [y.year, y.tracks] as const))),
    [timeline],
  );
  const first = timeline.decades[0]!.decade;
  const last = Math.max(...counts.keys());
  const years = useMemo(() => Array.from({ length: last - first + 1 }, (_, i) => first + i), [first, last]);
  const top = Math.log(Math.max(...counts.values()) + 1);
  const shown = drag ?? year;

  const at = (e: PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const i = Math.floor(((e.clientX - r.left) / r.width) * years.length);
    return years[Math.max(0, Math.min(years.length - 1, i))]!;
  };
  // Поки тягнуть, рік міняється миттєво, а дані запитуємо, коли палець зупинився чи відпустив.
  const latest = useRef(onYear);
  latest.current = onYear;
  useEffect(() => {
    if (drag === null) return;
    const id = setTimeout(() => latest.current(drag), 260);
    return () => clearTimeout(id);
  }, [drag]);

  const onKey = (e: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key];
    const to =
      e.key === "Home"
        ? first
        : e.key === "End"
          ? last
          : by
            ? (year ?? decade) + by * (e.shiftKey ? 10 : 1)
            : null;
    if (to === null) return;
    e.preventDefault();
    onYear(Math.max(first, Math.min(last, to)));
  };

  return (
    <div>
      <div
        ref={ref}
        role="slider"
        tabIndex={0}
        aria-label={t("timeMachine.pickYear")}
        aria-valuemin={first}
        aria-valuemax={last}
        aria-valuenow={shown ?? decade}
        aria-valuetext={shown ? String(shown) : t("timeMachine.decade", { decade: String(decade) })}
        onKeyDown={onKey}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDrag(at(e));
        }}
        onPointerMove={(e) => drag !== null && setDrag(at(e))}
        onPointerUp={() => {
          if (drag !== null) onYear(drag);
          setDrag(null);
        }}
        onPointerCancel={() => setDrag(null)}
        className="flex h-[88px] cursor-ew-resize touch-pan-y items-end rounded outline-offset-4 outline-[var(--ti)] select-none"
      >
        {years.map((y) => {
          const n = counts.get(y) ?? 0;
          const on = shown === y;
          const within = shown === null && Math.floor(y / 10) * 10 === decade;
          return (
            <span key={y} className="flex h-full flex-1 items-end justify-center" title={`${y}: ${n}`}>
              <span
                className={cn(
                  "w-[3px] rounded-full transition-[height,background-color] duration-150 max-sm:w-[2px]",
                  on
                    ? "w-[5px] bg-[var(--ta)] max-sm:w-[4px]"
                    : within
                      ? "bg-[var(--ta)]"
                      : y % 10 === 0
                        ? "bg-[var(--ti)]"
                        : "bg-[color-mix(in_srgb,var(--ti)_45%,transparent)]",
                )}
                style={{ height: on ? "100%" : `${n ? 12 + (Math.log(n + 1) / top) * 66 : 5}%` }}
              />
            </span>
          );
        })}
      </div>
      <div className="mt-2 grid" style={{ gridTemplateColumns: `repeat(${years.length}, minmax(0, 1fr))` }}>
        {timeline.decades.map((d) => (
          <button
            key={d.decade}
            type="button"
            onClick={() => onDecade(d.decade)}
            aria-pressed={decade === d.decade}
            title={t("release.songs", { count: d.tracks })}
            className={cn(
              "cond min-h-8 truncate rounded text-left text-[15px] text-[var(--ti)] sm:text-[17px]",
              decade === d.decade
                ? "font-semibold underline decoration-2 underline-offset-[6px]"
                : "opacity-75 hover:opacity-100",
            )}
            style={{
              gridColumn: `${d.decade - first + 1} / span ${Math.min(10, last - d.decade + 1)}`,
            }}
          >
            <span className="sm:hidden">{`’${String(d.decade).slice(2)}`}</span>
            <span className="max-sm:hidden">{t("timeMachine.decade", { decade: String(d.decade) })}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
