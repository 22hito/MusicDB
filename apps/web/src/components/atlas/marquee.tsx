"use client";
import Link from "next/link";
import type { CSSProperties } from "react";
import { useAtlas, useInView } from "@/atlas/hooks";
import type { Atlas } from "@/atlas/locale";

function Band({
  items,
  reverse,
  dur,
  tilt,
  tone,
}: {
  items: Atlas["allSubgenres"];
  reverse?: boolean;
  dur: number;
  tilt: number;
  tone: "solid" | "ghost";
}) {
  const [ref, live] = useInView<HTMLDivElement>("0px");
  const row = (hidden: boolean) => (
    <div className="marquee-track items-center" aria-hidden={hidden || undefined}>
      {items.map((s) => (
        <Link
          key={`${s.family.slug}-${s.slug}`}
          href={`/atlas/${s.family.slug}#${s.slug}`}
          tabIndex={hidden ? -1 : undefined}
          className="atlas-hue group inline-flex items-center gap-3 whitespace-nowrap"
          style={{ "--h": s.family.hue } as CSSProperties}
        >
          <span className="size-2.5 rounded-full bg-[var(--c)] transition-transform duration-300 group-hover:scale-150" />
          <span
            className={
              tone === "solid"
                ? "serif-title text-[26px] text-fg transition-colors group-hover:text-[var(--c)] sm:text-[34px]"
                : "serif-title text-[26px] text-transparent [-webkit-text-stroke:1px_var(--n-text-muted)] transition-colors group-hover:text-[var(--c)] sm:text-[34px]"
            }
          >
            {s.name}
          </span>
        </Link>
      ))}
    </div>
  );
  return (
    <div
      ref={ref}
      className="marquee relative left-[-5%] w-[110%] border-y border-line/60 py-3.5"
      data-reverse={reverse}
      data-live={live}
      style={
        {
          "--dur": `${dur}s`,
          transform: `rotate(${tilt}deg)`,
          background: tone === "solid" ? "var(--n-surface-1)" : "var(--n-bg)",
        } as CSSProperties
      }
    >
      {row(false)}
      {row(true)}
    </div>
  );
}

/**
 * Дві нахилені стрічки з усіма піджанрами атласу, що їдуть назустріч одна одній
 * (як смуга логотипів у героя motion.design, тільки з жанрів). Наведення зупиняє стрічку,
 * натискання веде до піджанру.
 */
export function GenreMarquee() {
  const { allSubgenres } = useAtlas();
  const half = Math.ceil(allSubgenres.length / 2);
  const a = allSubgenres.filter((_, i) => i % 2 === 0).slice(0, half);
  const b = allSubgenres.filter((_, i) => i % 2 === 1).reverse();
  return (
    <div className="relative -mx-4 overflow-hidden py-8 sm:-mx-6">
      <div className="relative z-10">
        <Band items={a} dur={90} tilt={-2.6} tone="solid" />
      </div>
      <div className="-mt-5">
        <Band items={b} dur={110} tilt={1.8} tone="ghost" reverse />
      </div>
    </div>
  );
}
