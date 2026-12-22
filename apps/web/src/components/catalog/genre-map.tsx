"use client";
/**
 * Мапа каталогу: кожен жанр — ділянка, площа якої дорівнює його частці пісень. Жанри однієї родини атласу
 * лежать поруч і мають її колір. Натискання фільтрує таблицю під мапою.
 */
import type { Genre } from "@musicdb/contracts/client";
import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import { familyOf } from "@/atlas/family-of";
import { useAtlas } from "@/atlas/hooks";
import "@/atlas/atlas.css";
import { cn } from "@/lib/cn";
import { useGenreName } from "@/lib/genre-name";
import { useI18n } from "@/lib/i18n";
import { treemap } from "@/lib/treemap";

const GAP = 6;

export function GenreMap({
  genres,
  selected,
  onSelect,
}: {
  genres: Genre[];
  selected: string;
  onSelect: (slug: string) => void;
}) {
  const { t, locale } = useI18n();
  const label = useGenreName();
  const { families } = useAtlas();
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      if (e) setBox({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const cells = useMemo(() => {
    if (!box.w) return [];
    const top = [...genres].sort((a, b) => b.trackCount - a.trackCount).slice(0, box.w < 640 ? 20 : 46);
    const groups = new Map<string, { hue: number | null; list: Genre[]; sum: number }>();
    for (const g of top) {
      const f = familyOf(g, families);
      const key = f?.slug ?? "other";
      const group = groups.get(key) ?? { hue: f?.hue ?? null, list: [], sum: 0 };
      group.list.push(g);
      group.sum += g.trackCount;
      groups.set(key, group);
    }
    // Корінь, а не сама кількість: інакше поп і хіп-хоп забрали б пів мапи, а блюз зник би.
    const weight = (n: number) => n ** 0.6;
    const sorted = [...groups.values()]
      .map((g) => ({ ...g, w: g.list.reduce((n, x) => n + weight(x.trackCount), 0) }))
      .sort((a, b) => b.w - a.w);
    return treemap(sorted, (g) => g.w, { x: 0, y: 0, w: box.w + GAP, h: box.h + GAP }).flatMap(
      ({ item, rect }) =>
        treemap(item.list, (g) => weight(g.trackCount), {
          x: rect.x,
          y: rect.y,
          w: rect.w - GAP,
          h: rect.h - GAP,
        }).map((c) => ({ genre: c.item, rect: c.rect, hue: item.hue })),
    );
  }, [box, genres, families]);

  return (
    <div
      ref={ref}
      className="relative h-[340px] sm:h-[360px]"
      role="group"
      aria-label={t("catalog.mapLabel")}
    >
      {cells.map(({ genre, rect, hue }) => {
        const name = label(genre.name);
        const on = selected === genre.slug;
        const longest = Math.max(...name.split(/\s+/).map((w) => w.length));
        const wide = name === name.toUpperCase() ? 0.78 : 0.6;
        const counted = rect.h > 62 && rect.w > 58;
        // Найбільший кегль, з яким назва вміщається: по найдовшому слову й по кількості рядків.
        const fits = (s: number) => {
          const lines = Math.ceil(
            (name.length * wide * s) / Math.max(1, rect.w - 18) + (name.includes(" ") ? 0.3 : 0),
          );
          return longest * wide * s <= rect.w - 18 && lines * s * 1.08 <= rect.h - (counted ? 36 : 14);
        };
        const size = [34, 30, 26, 23, 20, 18, 16, 14, 12.5, 11].find(fits) ?? 0;
        const roomy = size > 0;
        return (
          <button
            key={genre.id}
            type="button"
            aria-pressed={on}
            aria-label={`${name}: ${t("release.songs", { count: genre.trackCount })}`}
            title={`${name}: ${t("release.songs", { count: genre.trackCount })}`}
            onClick={() => onSelect(on ? "" : genre.slug)}
            className={cn(
              "genre-plot absolute overflow-hidden text-left",
              hue !== null && "atlas-hue",
              on && "is-on",
              selected && !on && "is-off",
            )}
            style={
              {
                ...(hue === null ? {} : { "--h": hue }),
                left: rect.x,
                top: rect.y,
                width: Math.max(0, rect.w - 2),
                height: Math.max(0, rect.h - 2),
              } as CSSProperties
            }
          >
            {roomy ? (
              <span className="flex h-full flex-col justify-between p-[7px] sm:p-2">
                <span className="serif-title leading-[1.05]" style={{ fontSize: size }}>
                  {name}
                </span>
                {counted ? (
                  <span className="text-[13px] tabular-nums opacity-80">
                    {genre.trackCount.toLocaleString(locale)}
                  </span>
                ) : null}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
