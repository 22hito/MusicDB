"use client";
import type { CSSProperties } from "react";
import { useAtlas, useInView } from "@/atlas/hooks";
import Link from "@/components/ui/link";

/**
 * Стрічка з усіма піджанрами атласу. Наведення зупиняє її, натискання веде до піджанру.
 */
export function GenreMarquee() {
  const { allSubgenres } = useAtlas();
  const [ref, live] = useInView<HTMLDivElement>("0px");
  const row = (hidden: boolean) => (
    <div className="marquee-track items-center" aria-hidden={hidden || undefined}>
      {allSubgenres.map((s) => (
        <Link
          key={`${s.family.slug}-${s.slug}`}
          href={`/atlas/${s.family.slug}#${s.slug}`}
          tabIndex={hidden ? -1 : undefined}
          className="atlas-hue group inline-flex items-center gap-3 whitespace-nowrap"
          style={{ "--h": s.family.hue } as CSSProperties}
        >
          <span className="size-2 rounded-full bg-[var(--c)]" aria-hidden />
          <span className="serif-title text-[22px] text-fg transition-colors group-hover:text-[var(--c)] sm:text-[28px]">
            {s.name}
          </span>
        </Link>
      ))}
    </div>
  );
  return (
    <div
      ref={ref}
      className="marquee border-y border-line/60 bg-surface-1/60 py-4"
      data-live={live}
      style={{ "--dur": "170s" } as CSSProperties}
    >
      {row(false)}
      {row(true)}
    </div>
  );
}
